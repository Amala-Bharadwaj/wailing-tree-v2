import { describe, it, expect } from 'vitest'
import demo from '../../public/demo-rosters/scout-troop.json'
import { parseJson } from './roster.js'
import { buildTree } from './tree.js'
import { assignBackups, sameZoneBackups } from './backups.js'
import { runDrill } from './drill.js'
import { mulberry32 } from './prng.js'

const parsed = parseJson(JSON.stringify(demo))
if (!parsed.ok) throw new Error('demo roster did not parse')
const roster = parsed.value
const zoneOf = new Map(roster.map(m => [m.id, m.zone]))

function stormDrill(preferOtherZone: boolean, deputyId?: string) {
  const built = buildTree(roster, 3, 'm01')
  if (!built.ok) throw new Error(built.error.kind)
  const tree = assignBackups(built.value, roster, { preferOtherZone })
  if (!tree.ok) throw new Error(tree.error.kind)
  const result = runDrill(tree.value, roster, {
    callDuration: 5, noAnswerProbability: 0, backupWait: 5, outageZone: 'Maple Street', deputyId,
  }, mulberry32(42))
  if (!result.ok) throw new Error(result.error.kind)
  return { tree: tree.value, missed: result.value.missed }
}

describe('Maple Street storm on the demo roster', () => {
  it('reaches nobody when the coordinator lives on Maple Street and there is no deputy', () => {
    expect(stormDrill(false).missed).toHaveLength(roster.length)
  })

  it('misses nine people outside Maple Street with the usual backups', () => {
    const outside = stormDrill(false, 'm03').missed.filter(id => zoneOf.get(id) !== 'Maple Street')
    expect(outside).toHaveLength(9)
  })

  it('misses only Maple Street residents with zone-aware backups', () => {
    const { tree, missed } = stormDrill(true, 'm03')
    expect(sameZoneBackups(tree, roster)).toEqual([])
    expect(missed.every(id => zoneOf.get(id) === 'Maple Street')).toBe(true)
    expect(missed).toHaveLength(roster.filter(m => m.zone === 'Maple Street').length)
  })
})
