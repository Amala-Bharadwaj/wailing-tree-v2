import type { CallTree, Roster, Result } from './model.js'
import { ok, err } from './model.js'
import { treeDepth } from './tree.js'

/** Outcome for one member after a drill. */
export interface MemberResult {
  memberId: string
  reached: boolean
  /** Minutes from call-out start. Undefined if not reached. */
  reachedAt?: number
  reachedViaBackup: boolean
}

/** Outcome of a single drill. */
export interface DrillResult {
  members: MemberResult[]
  /** Maximum reachedAt across reached members (0 if only root). */
  totalTime: number
  /** Ids of members not reached. */
  missed: string[]
}

/** Aggregate outcome across n drills. */
export interface BatchResult {
  /** Mean fraction of members reached, in [0, 1]. */
  shareReached: number
  /**
   * Minute by which 95 % of members were reached (p95 across all drills),
   * or null if fewer than 95 % of members were reached on average.
   */
  p95Time: number | null
}

/** Parameters shared by both drill functions. */
export interface DrillParams {
  /** Minutes per successful call. Must be > 0. */
  callDuration: number
  /** Probability that a called member does not answer. Must be in [0, 1]. */
  noAnswerProbability: number
  /** Extra minutes before the backup caller acts. Must be >= 0. */
  backupWait: number
  /** Every member in this zone is unreachable and cannot act as a backup. */
  outageZone?: string
  /** The coordinator cannot be reached, even outside any outage. */
  coordinatorUnreachable?: boolean
  /** Starts the call-out by calling the coordinator's list if the coordinator cannot be reached. */
  deputyId?: string
}

/** A seeded PRNG: returns a number in [0, 1) each invocation. */
export type Prng = () => number

/** Factory: given a seed (integer), returns a Prng. */
export type PrngFactory = (seed: number) => Prng

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

function validateParams(params: DrillParams): ReturnType<typeof err> | null {
  if (params.callDuration <= 0) {
    return err({ kind: 'InvalidParamsError', field: 'callDuration', message: 'must be > 0' })
  }
  if (params.noAnswerProbability < 0 || params.noAnswerProbability > 1) {
    return err({
      kind: 'InvalidParamsError',
      field: 'noAnswerProbability',
      message: 'must be in [0, 1]',
    })
  }
  if (params.backupWait < 0) {
    return err({ kind: 'InvalidParamsError', field: 'backupWait', message: 'must be >= 0' })
  }
  return null
}

function validateDeputy(tree: CallTree, roster: Roster, deputyId: string | undefined): ReturnType<typeof err> | null {
  if (deputyId === undefined) return null
  const deputy = roster.find(m => m.id === deputyId)
  if (!deputy || !deputy.canCall || !tree.index.has(deputyId) || deputyId === tree.root.memberId) {
    return err({ kind: 'InvalidParamsError', field: 'deputyId', message: 'must be a caller other than the coordinator' })
  }
  return null
}

// ---------------------------------------------------------------------------
// runDrill
// ---------------------------------------------------------------------------

/**
 * An event represents a call being placed: caller C (or the backup of some
 * failed caller) calls target T at time `scheduledAt`. The draw for whether
 * T answers is performed when this event is processed.
 */
type CallEvent = {
  targetId: string
  scheduledAt: number
  viaBackup: boolean
}

/**
 * Simulates one call-out drill on the given call tree.
 *
 * The root is always reached at minute 0 and always makes its calls.
 * For every subsequent call: a draw from `prng` determines whether the
 * target answers. If the target answers, they are marked reached and their
 * own children are called. If the target does not answer, they are missed
 * and their backup (if any) calls their children list after `backupWait`
 * additional minutes.
 *
 * Members in `outageZone` never answer and never act as backups. If the
 * coordinator cannot be reached, the deputy (if any, and not in the outage)
 * is reached after `backupWait` minutes and calls the coordinator's list.
 */
export function runDrill(
  tree: CallTree,
  roster: Roster,
  params: DrillParams,
  prng: Prng,
): Result<DrillResult> {
  const invalid = validateParams(params) ?? validateDeputy(tree, roster, params.deputyId)
  if (invalid) return invalid as Result<DrillResult>

  const { callDuration, noAnswerProbability, backupWait, outageZone, deputyId } = params
  const zoneOf = new Map(roster.map(m => [m.id, m.zone]))
  const isOut = (id: string) => outageZone !== undefined && zoneOf.get(id) === outageZone

  // reached: memberId → { reachedAt, viaBackup }
  const reached = new Map<string, { reachedAt: number; viaBackup: boolean }>()

  // Priority queue implemented as a sorted array (roster ≤ 80, so this is fine)
  // Seed the queue with the root - root is always reached at time 0.
  const rootNode = tree.index.get(tree.root.memberId)!
  const rootDown = params.coordinatorUnreachable === true || isOut(rootNode.memberId)
  const queue: CallEvent[] = []
  const processed = new Set<string>([tree.root.memberId])

  if (!rootDown) {
    reached.set(tree.root.memberId, { reachedAt: 0, viaBackup: false })
    for (const child of rootNode.children) {
      queue.push({ targetId: child.memberId, scheduledAt: callDuration, viaBackup: false })
    }
  } else if (deputyId !== undefined && !isOut(deputyId)) {
    const deputy = tree.index.get(deputyId)!
    reached.set(deputyId, { reachedAt: backupWait, viaBackup: true })
    processed.add(deputyId)
    for (const child of rootNode.children) {
      queue.push({ targetId: child.memberId, scheduledAt: backupWait + callDuration, viaBackup: true })
    }
    for (const child of deputy.children) {
      queue.push({ targetId: child.memberId, scheduledAt: backupWait + callDuration, viaBackup: false })
    }
  }

  // Enqueue children of non-answering callers (backup activation)
  const activateBackup = (
    node: typeof rootNode,
    callerScheduledAt: number,
    _viaBackupParam: boolean,
  ) => {
    if (!node.backup || isOut(node.backup)) return
    for (const child of node.children) {
      queue.push({
        targetId: child.memberId,
        scheduledAt: callerScheduledAt + backupWait,
        viaBackup: true,
      })
    }
  }

  while (queue.length > 0) {
    // Pop the event with the smallest scheduledAt
    queue.sort((a, b) => a.scheduledAt - b.scheduledAt)
    const event = queue.shift()!
    const { targetId, scheduledAt, viaBackup } = event

    // Skip if this target was already processed (reached or backup already fired)
    if (processed.has(targetId)) continue
    processed.add(targetId)

    const node = tree.index.get(targetId)
    if (!node) continue

    // Draw to determine if this member answers the call
    const r = prng()
    const answers = r >= noAnswerProbability && !isOut(targetId)

    if (answers) {
      // Mark reached; this member will now call their own children
      reached.set(targetId, { reachedAt: scheduledAt, viaBackup })
      for (const child of node.children) {
        queue.push({
          targetId: child.memberId,
          scheduledAt: scheduledAt + callDuration,
          viaBackup: false,
        })
      }
    } else {
      // Does not answer - activate backup if available
      activateBackup(node, scheduledAt, viaBackup)
    }
  }

  // Build results
  const allIds = [...tree.index.keys()]
  let totalTime = 0
  const missed: string[] = []
  const members: MemberResult[] = allIds.map(memberId => {
    const r = reached.get(memberId)
    if (!r) {
      missed.push(memberId)
      return { memberId, reached: false, reachedViaBackup: false }
    }
    if (r.reachedAt > totalTime) totalTime = r.reachedAt
    return { memberId, reached: true, reachedAt: r.reachedAt, reachedViaBackup: r.viaBackup }
  })

  return ok({ members, totalTime, missed })
}

// ---------------------------------------------------------------------------
// runDrills
// ---------------------------------------------------------------------------

/**
 * Runs `n` independent drills with seeds `baseSeed + 0`, `baseSeed + 1`, ...
 * and returns aggregate statistics.
 */
export function runDrills(
  n: number,
  baseSeed: number,
  tree: CallTree,
  roster: Roster,
  params: DrillParams,
  prngFactory: PrngFactory,
): Result<BatchResult> {
  const invalid = validateParams(params)
  if (invalid) return invalid as Result<BatchResult>

  const totalMembers = tree.index.size
  if (totalMembers === 0) {
    return ok({ shareReached: 0, p95Time: null })
  }

  let sumReached = 0
  const allReachTimes: number[] = []

  for (let i = 0; i < n; i++) {
    const prng = prngFactory(baseSeed + i)
    const result = runDrill(tree, roster, params, prng)
    if (!result.ok) return result as Result<BatchResult>

    const { members } = result.value
    let reachedCount = 0
    for (const m of members) {
      if (m.reached && m.reachedAt !== undefined) {
        reachedCount++
        allReachTimes.push(m.reachedAt)
      }
    }
    sumReached += reachedCount / totalMembers
  }

  const shareReached = sumReached / n

  let p95Time: number | null = null
  if (shareReached >= 0.95 && allReachTimes.length > 0) {
    allReachTimes.sort((a, b) => a - b)
    const idx = Math.ceil(allReachTimes.length * 0.95) - 1
    p95Time = allReachTimes[Math.max(0, idx)]
  }

  return ok({ shareReached, p95Time })
}

/**
 * Runs the same `n` seeded drills as runDrills and returns, for each member,
 * the share of drills in which that member was reached.
 */
export function memberReachRates(
  n: number,
  baseSeed: number,
  tree: CallTree,
  roster: Roster,
  params: DrillParams,
  prngFactory: PrngFactory,
): Result<Map<string, number>> {
  const counts = new Map<string, number>([...tree.index.keys()].map(id => [id, 0]))
  for (let i = 0; i < n; i++) {
    const result = runDrill(tree, roster, params, prngFactory(baseSeed + i))
    if (!result.ok) return result as Result<Map<string, number>>
    for (const m of result.value.members) {
      if (m.reached) counts.set(m.memberId, counts.get(m.memberId)! + 1)
    }
  }
  return ok(new Map([...counts].map(([id, c]) => [id, n > 0 ? c / n : 0])))
}

// ---------------------------------------------------------------------------
// Re-export treeDepth so callers can verify PD1
// ---------------------------------------------------------------------------
export { treeDepth }
