import type { DrillParams } from '../core/drill.js'
import { memberReachRates, runDrill, treeDepth } from '../core/drill.js'
import { mulberry32 } from '../core/prng.js'
import { demoRoster, demoTree } from '../ui/demo.js'

export const SEED = 42
export const DRILLS = 2000
export const ZONE = 'Maple Street'
export const DEPUTY = 'm03'

const base: DrillParams = { callDuration: 5, noAnswerProbability: 0.2, backupWait: 5 }
const nameOf = (id: string) => demoRoster.find(m => m.id === id)?.name ?? id
const zoneOf = (id: string) => demoRoster.find(m => m.id === id)?.zone

function missedOutsideOnce(preferOtherZone: boolean, deputyId?: string): number {
  const tree = demoTree(preferOtherZone)!
  const r = runDrill(tree, demoRoster, { ...base, noAnswerProbability: 0, outageZone: ZONE, deputyId }, mulberry32(SEED))
  return r.ok ? r.value.missed.filter(id => zoneOf(id) !== ZONE).length : NaN
}

function missedOutsideAverage(preferOtherZone: boolean): number {
  const tree = demoTree(preferOtherZone)!
  const rates = memberReachRates(DRILLS, SEED, tree, demoRoster, { ...base, outageZone: ZONE, deputyId: DEPUTY }, mulberry32)
  if (!rates.ok) return NaN
  return demoRoster.filter(m => m.zone !== ZONE).reduce((sum, m) => sum + 1 - (rates.value.get(m.id) ?? 0), 0)
}

function reachedWithCoordinatorDown(deputyId?: string): number {
  const tree = demoTree(false)!
  const r = runDrill(tree, demoRoster, { ...base, noAnswerProbability: 0, coordinatorUnreachable: true, deputyId }, mulberry32(SEED))
  return r.ok ? r.value.members.filter(m => m.reached).length : NaN
}

function riskMap() {
  const tree = demoTree(false)!
  const rates = memberReachRates(DRILLS, SEED, tree, demoRoster, base, mulberry32)
  if (!rates.ok) return null
  const sorted = [...rates.value].sort((a, b) => a[1] - b[1] || nameOf(a[0]).localeCompare(nameOf(b[0])))
  return {
    tree,
    rates: rates.value,
    average: [...rates.value.values()].reduce((a, b) => a + b, 0) / rates.value.size,
    lowest: sorted.slice(0, 5).map(([id, rate]) => ({ name: nameOf(id), rate })),
  }
}

export function computeDeck() {
  const tree = demoTree(false)!
  return {
    members: demoRoster.length,
    callers: demoRoster.filter(m => m.canCall).length,
    depth: treeDepth(tree.root),
    zoneSize: demoRoster.filter(m => m.zone === ZONE).length,
    outside: demoRoster.filter(m => m.zone !== ZONE).length,
    coordinator: nameOf('m01'),
    deputy: nameOf(DEPUTY),
    stormNoDeputy: missedOutsideOnce(false),
    stormUsual: missedOutsideOnce(false, DEPUTY),
    stormZoned: missedOutsideOnce(true, DEPUTY),
    stormUsualAverage: missedOutsideAverage(false),
    stormZonedAverage: missedOutsideAverage(true),
    downNoDeputy: reachedWithCoordinatorDown(),
    downWithDeputy: reachedWithCoordinatorDown(DEPUTY),
    risk: riskMap(),
  }
}

export type DeckData = ReturnType<typeof computeDeck>
