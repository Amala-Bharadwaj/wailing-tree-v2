import { useMemo } from 'react'
import type { Roster } from '../core/model.js'
import { buildTree } from '../core/tree.js'
import { assignBackups, sameZoneBackups } from '../core/backups.js'
import { treeDepth } from '../core/drill.js'
import TreeDiagram from './TreeDiagram.js'

interface Props {
  roster: Roster
  k: number
  rootId: string
  deputyId?: string
  zoneAware: boolean
}

export default function TreeView({ roster, k, rootId, deputyId, zoneAware }: Props) {
  const { tree, error } = useMemo(() => {
    if (roster.length === 0) {
      return { error: 'The roster is empty. Add members on the Roster tab to build a tree.', tree: null }
    }
    if (!roster.some(m => m.canCall)) {
      return { error: 'Nobody on the roster can make calls. Mark at least one member as able to call.', tree: null }
    }
    const treeResult = buildTree(roster, k, rootId)
    if (!treeResult.ok) return { error: errorMessage(treeResult.error), tree: null }
    const backupsResult = assignBackups(treeResult.value, roster, { preferOtherZone: zoneAware })
    if (!backupsResult.ok) return { error: errorMessage(backupsResult.error), tree: null }
    return { tree: backupsResult.value, error: null }
  }, [roster, k, rootId, zoneAware])

  if (error || !tree) {
    return (
      <section>
        <h2>Call tree</h2>
        <div className="warning" role="alert">{error}</div>
      </section>
    )
  }

  const byId = new Map(roster.map(m => [m.id, m]))
  const root = byId.get(rootId)
  const deputy = deputyId ? byId.get(deputyId) : undefined
  const sameZone = zoneAware ? sameZoneBackups(tree, roster).map(id => byId.get(id)!) : []
  const depth = treeDepth(tree.root)
  const callerCount = [...tree.index.values()].filter(n => n.children.length > 0).length

  return (
    <section>
      <div className="section-head">
        <h2>Call tree</h2>
        <p className="lede">
          The message travels up from {root?.name} in {depth} {depth === 1 ? 'wave' : 'waves'} of calls.
          Every caller after the first has a backup who calls their whole list if they do not answer.
          {deputy && ` If ${root?.name} cannot be reached, ${deputy.name} starts the call-out instead.`}
        </p>
      </div>

      {deputy && root?.zone && deputy.zone === root.zone && (
        <div className="warning">
          {root.name} and {deputy.name} are both in {root.zone}, so one outage there would stop the call-out before it starts.
          Consider a second coordinator from another zone.
        </div>
      )}
      {sameZone.length > 0 && (
        <div className="warning">
          Nobody outside their own zone was free to back up {listNames(sameZone.map(m => m.name))}, so {sameZone.length === 1 ? 'that backup lives' : 'those backups live'} in the same zone as the caller.
          An outage there would cut off {sameZone.length === 1 ? 'that list' : 'those lists'}.
        </div>
      )}

      <dl className="facts">
        <div><dt>Members</dt><dd>{roster.length}</dd></div>
        <div><dt>Callers</dt><dd>{callerCount}</dd></div>
        <div><dt>Call waves</dt><dd>{depth}</dd></div>
        <div><dt>Most calls for one person</dt><dd>{Math.max(...[...tree.index.values()].map(n => n.children.length))}</dd></div>
      </dl>

      <div className="legend" aria-hidden="true">
        <span><i className="dot caller" />Makes calls</span>
        <span><i className="dot leaf" />Only receives a call</span>
      </div>
      <TreeDiagram tree={tree} roster={roster} label={`Call tree for ${roster.length} members, ${depth} waves deep.`} />
      <p className="scroll-hint">Scroll sideways to see the whole tree.</p>
    </section>
  )
}

function listNames(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

function errorMessage(error: { kind: string; [k: string]: unknown }): string {
  switch (error.kind) {
    case 'InvalidFanoutError': return 'Each caller must make between 2 and 6 calls.'
    case 'InvalidRootError': return 'The chosen starting person cannot make calls. Pick someone else.'
    case 'InsufficientCapacityError': {
      const e = error as unknown as { needed: number; available: number }
      return `There are not enough callers to reach everyone. The tree needs room for ${e.needed} members but the callers can only cover about ${e.available}. Allow more calls per caller or mark more members as able to call.`
    }
    case 'NoBackupAvailableError': return 'At least one caller has nobody suitable to act as their backup. Mark more members as able to call.'
    default: return `Something went wrong building the tree (${error.kind}).`
  }
}
