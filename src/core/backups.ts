import type { Roster, CallTree, TreeNode, Result } from './model.js'
import { ok, err } from './model.js'
import { collectBfs, subtreeIds } from './tree.js'

/**
 * Assigns a backup caller to every interior node (caller) in the tree.
 *
 * A valid backup B for caller C must:
 *   - have canCall = true
 *   - not be C
 *   - not be a descendant of C (otherwise B is also cut off when C fails)
 *
 * With `preferOtherZone`, a valid backup outside the caller's zone is chosen
 * whenever one exists; otherwise the usual backup is kept (see sameZoneBackups).
 *
 * Returns a new CallTree with backup fields populated; inputs are not mutated.
 */
export function assignBackups(
  tree: CallTree,
  roster: Roster,
  options: { preferOtherZone?: boolean } = {},
): Result<CallTree> {
  // Work on a deep copy so we don't mutate the input tree
  const rootCopy = deepCopyNode(tree.root)
  const newIndex = new Map<string, TreeNode>()
  buildIndex(rootCopy, newIndex)

  // Candidates sorted by id for determinism
  const candidates = roster.filter(m => m.canCall).sort((a, b) => a.id < b.id ? -1 : 1)
  const zoneOf = new Map(roster.map(m => [m.id, m.zone]))

  for (const node of collectBfs(rootCopy)) {
    if (node.children.length === 0) continue // leaf - no backup needed
    if (node.memberId === rootCopy.memberId) continue // root failure is unrecoverable - skip

    const sub = subtreeIds(node)
    const valid = candidates.filter(m => m.id !== node.memberId && !sub.has(m.id))
    const zone = zoneOf.get(node.memberId)
    const backup = (options.preferOtherZone && zone !== undefined
      ? valid.find(m => m.zone !== zone)
      : undefined) ?? valid[0]

    if (!backup) {
      return err({ kind: 'NoBackupAvailableError', callerId: node.memberId })
    }

    node.backup = backup.id
  }

  return ok({ root: rootCopy, index: newIndex })
}

/** Ids of callers whose backup is in the same zone as they are. */
export function sameZoneBackups(tree: CallTree, roster: Roster): string[] {
  const zoneOf = new Map(roster.map(m => [m.id, m.zone]))
  return collectBfs(tree.root)
    .filter(n => n.backup !== undefined && zoneOf.get(n.memberId) !== undefined && zoneOf.get(n.memberId) === zoneOf.get(n.backup))
    .map(n => n.memberId)
}

function deepCopyNode(node: TreeNode): TreeNode {
  return {
    memberId: node.memberId,
    children: node.children.map(deepCopyNode),
    backup: node.backup,
  }
}

function buildIndex(node: TreeNode, index: Map<string, TreeNode>): void {
  index.set(node.memberId, node)
  for (const child of node.children) buildIndex(child, index)
}
