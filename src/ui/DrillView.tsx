import { useState, useMemo, useRef, useEffect, lazy, Suspense } from 'react'
import type { Roster } from '../core/model.js'
import { buildTree } from '../core/tree.js'
import { assignBackups } from '../core/backups.js'
import { runDrill, treeDepth } from '../core/drill.js'
import type { DrillResult } from '../core/drill.js'
import { mulberry32 } from '../core/prng.js'
import TreeDiagram from './TreeDiagram.js'
import type { NodeStatus } from './TreeDiagram.js'

const DrillChart = lazy(() => import('./DrillChart.js'))

interface Props {
  roster: Roster
  k: number
  rootId: string
  autoRun?: boolean
  onAutoRun?: () => void
}

export default function DrillView({ roster, k, rootId, autoRun = false, onAutoRun }: Props) {
  const [seed, setSeed] = useState(42)
  const [noAnswerPct, setNoAnswerPct] = useState(20)
  const [callDuration, setCallDuration] = useState(5)
  const [drillResult, setDrillResult] = useState<DrillResult | null>(null)
  const [visibleWave, setVisibleWave] = useState<number>(-1)
  const [isComplete, setIsComplete] = useState(false)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const timer = useRef<number>()
  const stage = useRef<HTMLDivElement>(null)

  const reducedMotion = useMemo(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const { tree, treeError } = useMemo(() => {
    if (!rootId || roster.length === 0) {
      return { treeError: 'Add members on the Roster tab, including at least one who can make calls, before running a drill.', tree: null }
    }
    const r1 = buildTree(roster, k, rootId)
    if (!r1.ok) return { treeError: errorMessage(r1.error), tree: null }
    const r2 = assignBackups(r1.value, roster)
    if (!r2.ok) return { treeError: errorMessage(r2.error), tree: null }
    return { tree: r2.value, treeError: null }
  }, [roster, k, rootId])

  useEffect(() => {
    window.clearTimeout(timer.current)
    setDrillResult(null)
    setIsComplete(false)
    setVisibleWave(-1)
  }, [tree])

  useEffect(() => {
    if (!autoRun || !tree) return
    runDrillAction()
    stage.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' })
    onAutoRun?.()
  }, [autoRun, tree])

  const maxDepth = tree ? treeDepth(tree.root) : 0
  const byMember = useMemo(() => new Map(drillResult?.members.map(m => [m.memberId, m]) ?? []), [drillResult])
  const layerOf = useMemo(() => {
    const layers = new Map<string, number>()
    if (!tree) return layers
    const walk = (node: typeof tree.root, layer: number) => {
      layers.set(node.memberId, layer)
      node.children.forEach(c => walk(c, layer + 1))
    }
    walk(tree.root, 0)
    return layers
  }, [tree])

  function runDrillAction() {
    if (!tree) return
    const prng = mulberry32(seed)
    const result = runDrill(tree, roster, {
      callDuration,
      noAnswerProbability: noAnswerPct / 100,
      backupWait: callDuration,
    }, prng)
    if (!result.ok) return
    window.clearTimeout(timer.current)
    setDrillResult(result.value)
    setIsComplete(false)
    setVisibleWave(-1)
    if (!reducedMotion) {
      animateWaves(maxDepth)
    }
  }

  function animateWaves(totalDepth: number) {
    let wave = -1
    function step() {
      wave++
      setVisibleWave(wave)
      if (wave < totalDepth) {
        timer.current = window.setTimeout(step, 500)
      } else {
        setIsComplete(true)
      }
    }
    timer.current = window.setTimeout(step, 150)
  }

  function handleNextWave() {
    const next = visibleWave + 1
    setVisibleWave(next)
    if (next >= maxDepth) setIsComplete(true)
  }

  function statusOf(nodeId: string, layer: number): NodeStatus {
    if (!drillResult) return 'idle'
    const mr = byMember.get(nodeId)
    if (!mr || visibleWave < layer) return 'pending'
    if (!mr.reached) return 'missed'
    return mr.reachedViaBackup ? 'reached-backup' : 'reached'
  }

  const reachedCount = drillResult ? drillResult.members.filter(m => m.reached).length : 0
  const backupCount = drillResult ? drillResult.members.filter(m => m.reached && m.reachedViaBackup).length : 0
  const missedCount = drillResult?.missed.length ?? 0
  const reachedSoFar = drillResult
    ? drillResult.members.filter(m => m.reached && (layerOf.get(m.memberId) ?? 0) <= visibleWave).length
    : 0
  const rootName = roster.find(m => m.id === rootId)?.name
  const headline = missedCount === 0
    ? `Everyone was reached in ${drillResult?.totalTime} minutes.`
    : `${missedCount} of ${roster.length} members were never reached.`

  return (
    <section>
      <div className="section-head">
        <h2>Drill</h2>
        <p className="lede">
          A drill is a pretend call-out. Some calls go unanswered at random, backups step in, and you see who the message never reaches.
        </p>
      </div>

      <div className="panel drill-controls">
        <div className="control-group">
          <label htmlFor="drill-noanswer">Chance a call goes unanswered <output>{noAnswerPct}%</output></label>
          <input id="drill-noanswer" type="range" min={0} max={100} step={1} value={noAnswerPct} onChange={e => setNoAnswerPct(Number(e.target.value))} />
        </div>
        <div className="control-group">
          <label htmlFor="drill-duration">Length of each call <output>{callDuration} min</output></label>
          <input id="drill-duration" type="range" min={1} max={30} step={1} value={callDuration} onChange={e => setCallDuration(Number(e.target.value))} />
        </div>
        <div className="control-group seed">
          <label htmlFor="drill-seed">Random seed</label>
          <input id="drill-seed" type="number" value={seed} onChange={e => setSeed(Number(e.target.value))} aria-describedby="seed-help" />
          <small id="seed-help">The same seed replays the same drill.</small>
        </div>
        <div className="drill-actions">
          <button className="primary" onClick={runDrillAction} disabled={!tree}>
            {drillResult ? 'Run the drill again' : 'Run the drill'}
          </button>
          {reducedMotion && drillResult && !isComplete && (
            <button onClick={handleNextWave}>Show the next wave of calls</button>
          )}
        </div>
      </div>

      {treeError || !tree ? (
        <div className="warning" role="alert">{treeError}</div>
      ) : (
        <>
          <div ref={stage} className={`stage${drillResult && isComplete ? (missedCount ? ' has-missed' : ' all-reached') : ''}`}>
            <div className="stage-head">
              <p className="stage-status" aria-live="polite">
                {!drillResult && <>Run the drill to start the call-out from {rootName}.</>}
                {drillResult && !isComplete && (
                  visibleWave < 1
                    ? <>{rootName} starts the call-out.</>
                    : <>Wave {visibleWave} of {maxDepth}. <span className="num">{reachedSoFar}</span> of {roster.length} members reached so far.</>
                )}
                {drillResult && isComplete && <strong>{headline}</strong>}
              </p>
              <div className="legend">
                <span><i className="dot reached" />Reached</span>
                <span><i className="dot reached-backup" />Reached by a backup</span>
                <span><i className="dot missed" />Missed</span>
                {drillResult && !isComplete && <span><i className="dot pending" />Not called yet</span>}
              </div>
            </div>
            <TreeDiagram
              tree={tree}
              roster={roster}
              statusOf={statusOf}
              wave={visibleWave}
              animateWave={!reducedMotion && !!drillResult}
              highlightId={highlightId}
              label={drillResult && isComplete ? `Drill result: ${reachedCount} of ${roster.length} members reached.` : `Call tree for ${roster.length} members.`}
            />
          </div>
          <p className="scroll-hint">Scroll sideways to see the whole tree.</p>

          {drillResult && isComplete && (
            <div className="results">
              <div className="results-summary">
                <h3>How the call-out went</h3>
                <p>
                  The message reached {reachedCount} members in {drillResult.totalTime} minutes.
                  {backupCount > 0 && ` Backups stepped in for ${backupCount} of them after a caller did not answer.`}
                </p>
                <Suspense fallback={<div className="chart-canvas" />}>
                  <DrillChart members={drillResult.members} total={roster.length} reducedMotion={reducedMotion} />
                </Suspense>
              </div>
              {missedCount > 0 && (
                <div className="missed-list">
                  <h3>Call these people directly</h3>
                  <p>In a real call-out, the coordinator should phone them once the tree has finished.</p>
                  <ul onMouseLeave={() => setHighlightId(null)}>
                    {drillResult.missed.map(id => {
                      const m = roster.find(r => r.id === id)
                      return (
                        <li key={id} onMouseEnter={() => setHighlightId(id)} className={highlightId === id ? 'active' : ''}>
                          <span>{m?.name ?? id}</span><span className="num">{m?.phone}</span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}

function errorMessage(error: { kind: string; [k: string]: unknown }): string {
  switch (error.kind) {
    case 'InvalidFanoutError': return 'Each caller must make between 2 and 6 calls.'
    case 'InvalidRootError': return 'The chosen starting person cannot make calls. Pick someone else.'
    case 'InsufficientCapacityError': return 'There are not enough callers to reach everyone. Allow more calls per caller or mark more members as able to call.'
    case 'NoBackupAvailableError': return 'At least one caller has nobody suitable to act as their backup. Mark more members as able to call.'
    default: return `Something went wrong building the tree (${error.kind}).`
  }
}
