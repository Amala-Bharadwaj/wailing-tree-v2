import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { buildTree, subtreeIds, collectBfs } from './tree.js'
import { assignBackups, sameZoneBackups } from './backups.js'
import { runDrill, runDrills, memberReachRates } from './drill.js'
import { parseCsv, serializeCsv, parseJson, serializeJson } from './roster.js'
import { mulberry32 } from './prng.js'
import type { CallTree, Member, Roster } from './model.js'

const ZONES = ['Maple Street', 'Harbor Road', 'Hillcrest']

const arbMember = (id: string): fc.Arbitrary<Member> =>
  fc.record({
    id: fc.constant(id),
    name: fc.string({ minLength: 1, maxLength: 20 }),
    phone: fc.stringMatching(/^555-01\d{2}$/),
    canCall: fc.boolean(),
    zone: fc.option(fc.constantFrom(...ZONES), { nil: undefined }),
  }).map(m => {
    if (m.zone === undefined) delete m.zone
    return m
  })

const arbRoster = fc.integer({ min: 3, max: 30 }).chain(n =>
  fc.uniqueArray(fc.uuid(), { minLength: n, maxLength: n })
    .chain(ids => fc.tuple(...ids.map(arbMember)))
    .map(members => {
      const ms = members as Member[]
      ms[0] = { ...ms[0], canCall: true }
      ms[1] = { ...ms[1], canCall: true }
      return ms
    }),
)

interface Plan {
  roster: Roster
  k: number
  rootId: string
  plain: CallTree
  zoned: CallTree
}

const arbPlan: fc.Arbitrary<Plan> = arbRoster.chain(roster =>
  fc.tuple(
    fc.integer({ min: 2, max: 4 }),
    fc.constantFrom(...roster.filter(m => m.canCall).map(m => m.id)),
  ).map(([k, rootId]) => ({ roster, k, rootId })),
).map(({ roster, k, rootId }) => {
  const built = buildTree(roster, k, rootId)
  if (!built.ok) return null
  const plain = assignBackups(built.value, roster)
  const zoned = assignBackups(built.value, roster, { preferOtherZone: true })
  if (!plain.ok || !zoned.ok) return null
  return { roster, k, rootId, plain: plain.value, zoned: zoned.value }
}).filter((p): p is Plan => p !== null)

const arbSeed = fc.integer({ min: 0, max: 2 ** 31 - 1 })
const arbP = fc.double({ min: 0, max: 1, noNaN: true })

const backupsOf = (tree: CallTree) => collectBfs(tree.root).map(n => [n.memberId, n.backup])
const stripZones = (roster: Roster): Roster => roster.map(({ zone: _zone, ...m }) => m)

describe('Storm mode off leaves planning and drills unchanged', () => {
  it('preferOtherZone has no effect on a roster without zones', () => {
    fc.assert(fc.property(arbPlan, ({ roster, k, rootId }) => {
      const bare = stripZones(roster)
      const built = buildTree(bare, k, rootId)
      if (!built.ok) return
      const a = assignBackups(built.value, bare)
      const b = assignBackups(built.value, bare, { preferOtherZone: true })
      expect(a.ok && b.ok).toBe(true)
      if (a.ok && b.ok) expect(backupsOf(b.value)).toEqual(backupsOf(a.value))
    }), { numRuns: 200 })
  })

  it('zones alone do not change backups unless preferOtherZone is set', () => {
    fc.assert(fc.property(arbPlan, ({ roster, k, rootId, plain }) => {
      const built = buildTree(stripZones(roster), k, rootId)
      if (!built.ok) return
      const bare = assignBackups(built.value, stripZones(roster))
      if (bare.ok) expect(backupsOf(plain)).toEqual(backupsOf(bare.value))
    }), { numRuns: 200 })
  })

  it('a drill with no outage, no deputy and a reachable coordinator gives identical results', () => {
    fc.assert(fc.property(arbPlan, arbSeed, arbP, ({ roster, plain }, seed, p) => {
      const base = { callDuration: 5, noAnswerProbability: p, backupWait: 5 }
      const a = runDrill(plain, stripZones(roster), base, mulberry32(seed))
      const b = runDrill(plain, roster, { ...base, outageZone: undefined, coordinatorUnreachable: false }, mulberry32(seed))
      expect(b).toEqual(a)
    }), { numRuns: 200 })
  })

  it('naming a deputy changes nothing while the coordinator is reachable', () => {
    fc.assert(fc.property(arbPlan, arbSeed, arbP, ({ roster, rootId, plain }, seed, p) => {
      const deputy = roster.find(m => m.canCall && m.id !== rootId)
      if (!deputy) return
      const base = { callDuration: 5, noAnswerProbability: p, backupWait: 5 }
      const a = runDrill(plain, roster, base, mulberry32(seed))
      const b = runDrill(plain, roster, { ...base, deputyId: deputy.id }, mulberry32(seed))
      expect(b).toEqual(a)
    }), { numRuns: 200 })
  })
})

describe('Zone-aware backups', () => {
  it('chooses a backup outside the caller zone whenever a valid one exists', () => {
    fc.assert(fc.property(arbPlan, ({ roster, zoned }) => {
      const byId = new Map(roster.map(m => [m.id, m]))
      for (const node of collectBfs(zoned.root)) {
        if (!node.backup) continue
        const zone = byId.get(node.memberId)!.zone
        if (zone === undefined) continue
        const sub = subtreeIds(node)
        const outsideExists = roster.some(m => m.canCall && m.id !== node.memberId && !sub.has(m.id) && m.zone !== zone)
        if (outsideExists) expect(byId.get(node.backup)!.zone).not.toBe(zone)
      }
    }), { numRuns: 300 })
  })

  it('still gives every caller a valid backup', () => {
    fc.assert(fc.property(arbPlan, ({ roster, zoned }) => {
      const byId = new Map(roster.map(m => [m.id, m]))
      for (const node of collectBfs(zoned.root)) {
        if (node.children.length === 0 || node === zoned.root) continue
        expect(node.backup).toBeDefined()
        expect(byId.get(node.backup!)!.canCall).toBe(true)
        expect(subtreeIds(node).has(node.backup!)).toBe(false)
      }
    }), { numRuns: 300 })
  })

  it('reports exactly the callers whose backup shares their zone', () => {
    fc.assert(fc.property(arbPlan, ({ roster, zoned }) => {
      const byId = new Map(roster.map(m => [m.id, m]))
      const expected = collectBfs(zoned.root)
        .filter(n => n.backup && byId.get(n.memberId)!.zone !== undefined && byId.get(n.memberId)!.zone === byId.get(n.backup)!.zone)
        .map(n => n.memberId)
      expect(sameZoneBackups(zoned, roster)).toEqual(expected)
    }), { numRuns: 200 })
  })
})

describe('Zone outages', () => {
  it('nobody in the outage zone is reached', () => {
    fc.assert(fc.property(arbPlan, arbSeed, arbP, fc.constantFrom(...ZONES), ({ roster, plain }, seed, p, zone) => {
      const r = runDrill(plain, roster, { callDuration: 5, noAnswerProbability: p, backupWait: 5, outageZone: zone }, mulberry32(seed))
      if (!r.ok) throw new Error(r.error.kind)
      const byId = new Map(roster.map(m => [m.id, m]))
      for (const m of r.value.members) {
        if (byId.get(m.memberId)!.zone === zone) expect(m.reached).toBe(false)
      }
    }), { numRuns: 200 })
  })

  it('with zone-aware backups and no other failures, everyone outside the outage zone is reached', () => {
    fc.assert(fc.property(arbPlan, arbSeed, fc.constantFrom(...ZONES), ({ roster, rootId, zoned }, seed, zone) => {
      const byId = new Map(roster.map(m => [m.id, m]))
      if (byId.get(rootId)!.zone === zone) return
      if (sameZoneBackups(zoned, roster).some(id => byId.get(id)!.zone === zone)) return
      const r = runDrill(zoned, roster, { callDuration: 5, noAnswerProbability: 0, backupWait: 5, outageZone: zone }, mulberry32(seed))
      if (!r.ok) throw new Error(r.error.kind)
      for (const m of r.value.members) {
        expect(m.reached).toBe(byId.get(m.memberId)!.zone !== zone)
      }
    }), { numRuns: 300 })
  })
})

describe('Second coordinator', () => {
  it('without a deputy, nobody is reached when the coordinator cannot be', () => {
    fc.assert(fc.property(arbPlan, arbSeed, ({ roster, plain }, seed) => {
      const r = runDrill(plain, roster, { callDuration: 5, noAnswerProbability: 0, backupWait: 5, coordinatorUnreachable: true }, mulberry32(seed))
      if (!r.ok) throw new Error(r.error.kind)
      expect(r.value.members.every(m => !m.reached)).toBe(true)
    }), { numRuns: 100 })
  })

  it('with a deputy and no other failures, everyone but the coordinator is reached', () => {
    fc.assert(fc.property(arbPlan, arbSeed, ({ roster, rootId, plain }, seed) => {
      const deputy = roster.find(m => m.canCall && m.id !== rootId)
      if (!deputy) return
      const r = runDrill(plain, roster, { callDuration: 5, noAnswerProbability: 0, backupWait: 5, coordinatorUnreachable: true, deputyId: deputy.id }, mulberry32(seed))
      if (!r.ok) throw new Error(r.error.kind)
      for (const m of r.value.members) expect(m.reached).toBe(m.memberId !== rootId)
    }), { numRuns: 200 })
  })

  it('rejects a deputy who cannot call or is the coordinator', () => {
    fc.assert(fc.property(arbPlan, ({ roster, rootId, plain }) => {
      const params = { callDuration: 5, noAnswerProbability: 0, backupWait: 5 }
      expect(runDrill(plain, roster, { ...params, deputyId: rootId }, mulberry32(1)).ok).toBe(false)
      const nonCaller = roster.find(m => !m.canCall)
      if (nonCaller) expect(runDrill(plain, roster, { ...params, deputyId: nonCaller.id }, mulberry32(1)).ok).toBe(false)
    }), { numRuns: 100 })
  })
})

describe('Risk map', () => {
  it('per-member reach rates average to the batch share reached', () => {
    fc.assert(fc.property(arbPlan, arbSeed, arbP, ({ roster, plain }, seed, p) => {
      const params = { callDuration: 5, noAnswerProbability: p, backupWait: 5 }
      const rates = memberReachRates(50, seed, plain, roster, params, mulberry32)
      const batch = runDrills(50, seed, plain, roster, params, mulberry32)
      if (!rates.ok || !batch.ok) throw new Error('drills failed')
      const mean = [...rates.value.values()].reduce((a, b) => a + b, 0) / rates.value.size
      expect(mean).toBeCloseTo(batch.value.shareReached, 9)
      for (const rate of rates.value.values()) {
        expect(rate).toBeGreaterThanOrEqual(0)
        expect(rate).toBeLessThanOrEqual(1)
      }
    }), { numRuns: 60 })
  })
})

describe('Zones survive import and export', () => {
  it('round-trips zones through CSV and JSON', () => {
    fc.assert(fc.property(arbRoster, roster => {
      const fromJson = parseJson(serializeJson(roster))
      const fromCsv = parseCsv(serializeCsv(roster))
      if (!fromJson.ok || !fromCsv.ok) throw new Error('parse failed')
      expect(fromJson.value.map(m => m.zone)).toEqual(roster.map(m => m.zone))
      expect(fromCsv.value.map(m => m.zone)).toEqual(roster.map(m => m.zone))
    }), { numRuns: 200 })
  })
})
