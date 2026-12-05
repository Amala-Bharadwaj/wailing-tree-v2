import demo from '../../public/demo-rosters/scout-troop.json'
import type { CallTree, Roster } from '../core/model.js'
import { parseJson } from '../core/roster.js'
import { buildTree } from '../core/tree.js'
import { assignBackups } from '../core/backups.js'

const parsed = parseJson(JSON.stringify(demo))

export const demoRoster: Roster = parsed.ok ? parsed.value : []

export function demoTree(preferOtherZone: boolean): CallTree | null {
  const built = buildTree(demoRoster, 3, 'm01')
  if (!built.ok) return null
  const tree = assignBackups(built.value, demoRoster, { preferOtherZone })
  return tree.ok ? tree.value : null
}
