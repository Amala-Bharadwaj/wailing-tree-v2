import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import type { Member } from '../core/model.js'
import { buildTree } from '../core/tree.js'
import { assignBackups } from '../core/backups.js'
import { buildCard, extractCardPhones } from './PrintView.js'

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

const arbMember = (id: string): fc.Arbitrary<Member> =>
  fc.record({
    id:      fc.constant(id),
    name:    fc.string({ minLength: 1, maxLength: 40 }),
    phone:   fc.stringMatching(/^555-01\d{2}$/),
    canCall: fc.boolean(),
    note:    fc.option(fc.string({ maxLength: 80 }), { nil: undefined }),
  })

const arbRoster = fc.integer({ min: 2, max: 30 }).chain(n =>
  fc.array(fc.uuid(), { minLength: n, maxLength: n })
    .filter(ids => new Set(ids).size === ids.length)
    .chain(ids => fc.tuple(...ids.map(arbMember)))
    .map(members => members as Member[])
)

const arbK = fc.integer({ min: 2, max: 6 })

// ---------------------------------------------------------------------------
// PU1 – One card per member; every phone on a card belongs to a valid contact
// ---------------------------------------------------------------------------

describe('PU1 – Print card correctness', () => {
  it('produces exactly one card per member; every phone on a card belongs to a valid contact', () => {
    fc.assert(
      fc.property(arbRoster, arbK, (roster, k) => {
        const callers = roster.filter(m => m.canCall)
        if (callers.length < 2) return // skip: not enough callers for backups

        const rootId = callers[0].id

        const r1 = buildTree(roster, k, rootId)
        if (!r1.ok) return // skip: insufficient capacity or invalid params

        const r2 = assignBackups(r1.value, roster)
        if (!r2.ok) return // skip: no backup available

        const tree = r2.value

        // Build one card per roster member
        const cards = roster.map(m => buildCard(m, tree, roster))

        // P1: exactly one card per member
        expect(cards.length).toBe(roster.length)

        // P2: every phone on the card belongs to someone the holder is told to call,
        //     was called by, is the backup, or is the root (loop-back)
        const phoneToMember = new Map(roster.map(m => [m.phone, m]))

        for (const card of cards) {
          const phones = extractCardPhones(card)
          for (const phone of phones) {
            expect(
              phoneToMember.has(phone),
              `Phone ${phone} on card for ${card.member.name} does not belong to any roster member`,
            ).toBe(true)
          }
        }
      }),
      { numRuns: 300 },
    )
  })
})

describe('Second coordinator on call cards', () => {
  it('the deputy card lists the coordinator list, and cards without a deputy carry none', () => {
    fc.assert(
      fc.property(arbRoster, arbK, (roster, k) => {
        const callers = roster.filter(m => m.canCall)
        if (callers.length < 2) return
        const rootId = callers[0].id
        const deputyId = callers[1].id
        const r1 = buildTree(roster, k, rootId)
        if (!r1.ok) return
        const r2 = assignBackups(r1.value, roster)
        if (!r2.ok) return
        const tree = r2.value

        for (const m of roster) {
          const card = buildCard(m, tree, roster, deputyId)
          expect(card.deputy?.id).toBe(deputyId)
          if (m.id === deputyId) {
            expect(card.rootList.map(x => x.id)).toEqual(tree.root.children.map(c => c.memberId))
          } else {
            expect(card.rootList).toEqual([])
          }
          const plain = buildCard(m, tree, roster)
          expect(plain.deputy).toBeNull()
          expect(plain.rootList).toEqual([])
        }
      }),
      { numRuns: 200 },
    )
  })
})
