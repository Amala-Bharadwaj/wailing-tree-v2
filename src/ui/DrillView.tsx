import { useState, useMemo, useRef, useEffect, lazy, Suspense } from 'react'
import type { Roster, TreeNode } from '../core/model.js'
import { buildTree } from '../core/tree.js'
import { assignBackups } from '../core/backups.js'
import { runDrill, memberReachRates, treeDepth } from '../core/drill.js'
import type { DrillParams, DrillResult } from '../core/drill.js'
import { mulberry32 } from '../core/prng.js'
import TreeDiagram, { riskColor } from './TreeDiagram.js'
import type { NodeStatus } from './TreeDiagram.js'
import ClickSpark from './bits/ClickSpark.js'
import Counter from './bits/Counter.js'
import ElectricBorder from './bits/ElectricBorder.js'
import Lightning from './bits/Lightning.js'

const DrillChart = lazy(() => import('./DrillChart.js'))

const RISK_DRILLS = 2000

interface Props {
  roster: Roster
  k: number
  rootId: string
  deputyId?: string
  zoneAware: boolean
  autoRun?: boolean
  onAutoRun?: () => void
}

export default function DrillView({ roster, k, rootId, deputyId, zoneAware, autoRun = false, onAutoRun }: Props) {
  const [seed, setSeed] = useState(42)
  const [noAnswerPct, setNoAnswerPct] = useState(20)
  const [callDuration, setCallDuration] = useState(5)
  const [outageZone, setOutageZone] = useState('')
  const [coordinatorDown, setCoordinatorDown] = useState(false)
  const [showRisk, setShowRisk] = useState(false)
  const [drillResult, setDrillResult] = useState<DrillResult | null>(null)
  const [visibleWave, setVisibleWave] = useState<number>(-1)
  const [isComplete, setIsComplete] = useState(false)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const timer = useRef<number>()
  const stage = useRef<HTMLDivElement>(null)

  const reducedMotion = useMemo(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const zones = useMemo(() => [...new Set(roster.map(m => m.zone).filter((z): z is string => !!z))].sort(), [roster])
  const zone = zones.includes(outageZone) ? outageZone : undefined
  const byId = useMemo(() => new Map(roster.map(m => [m.id, m])), [roster])
  const nameOf = (id: string) => byId.get(id)?.name ?? id

  const { tree, treeError } = useMemo(() => {
    if (!rootId || roster.length === 0) {
      return { treeError: 'Add members on the Roster tab, including at least one who can make calls, before running a drill.', tree: null }
    }
    const r1 = buildTree(roster, k, rootId)
    if (!r1.ok) return { treeError: errorMessage(r1.error), tree: null }
    const r2 = assignBackups(r1.value, roster, { preferOtherZone: zoneAware })
    if (!r2.ok) return { treeError: errorMessage(r2.error), tree: null }
    return { tree: r2.value, treeError: null }
  }, [roster, k, rootId, zoneAware])

  const params: DrillParams = useMemo(() => ({
    callDuration,
    noAnswerProbability: noAnswerPct / 100,
    backupWait: callDuration,
    outageZone: zone,
    coordinatorUnreachable: coordinatorDown,
    deputyId,
  }), [callDuration, noAnswerPct, zone, coordinatorDown, deputyId])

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
    const walk = (node: TreeNode, layer: number) => {
      layers.set(node.memberId, layer)
      node.children.forEach(c => walk(c, layer + 1))
    }
    walk(tree.root, 0)
    return layers
  }, [tree])

  const rates = useMemo(() => {
    if (!showRisk || !tree) return null
    const r = memberReachRates(RISK_DRILLS, seed, tree, roster, params, mulberry32)
    return r.ok ? r.value : null
  }, [showRisk, tree, roster, params, seed])

  const atRisk = useMemo(() => rates
    ? [...rates].sort((a, b) => a[1] - b[1] || nameOf(a[0]).localeCompare(nameOf(b[0]))).slice(0, 5)
    : [], [rates])

  function runDrillAction() {
    if (!tree) return
    const result = runDrill(tree, roster, params, mulberry32(seed))
    if (!result.ok) return
    window.clearTimeout(timer.current)
    setShowRisk(false)
    setHighlightId(null)
    setDrillResult(result.value)
    setIsComplete(false)
    setVisibleWave(-1)
    if (!reducedMotion) {
      animateWaves(maxDepth)
    }
  }

  function toggleRisk() {
    window.clearTimeout(timer.current)
    setHighlightId(null)
    setShowRisk(!showRisk)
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
    if (showRisk || !drillResult) return 'idle'
    const mr = byMember.get(nodeId)
    if (!mr || visibleWave < layer) return 'pending'
    if (!mr.reached) return 'missed'
    return mr.reachedViaBackup ? 'reached-backup' : 'reached'
  }

  function tagOf(nodeId: string): string | undefined {
    if (showRisk) {
      const rate = rates?.get(nodeId)
      return rate !== undefined && atRisk.some(([id]) => id === nodeId) ? percent(rate) : undefined
    }
    if (statusOf(nodeId, layerOf.get(nodeId) ?? 0) !== 'missed') return undefined
    return zone && byId.get(nodeId)?.zone === zone ? 'outage' : 'missed'
  }

  const showDrill = !showRisk && drillResult
  const reachedCount = drillResult ? drillResult.members.filter(m => m.reached).length : 0
  const backupCount = drillResult ? drillResult.members.filter(m => m.reached && m.reachedViaBackup).length : 0
  const missedCount = drillResult?.missed.length ?? 0
  const missedOutside = zone && drillResult ? drillResult.missed.filter(id => byId.get(id)?.zone !== zone).length : 0
  const reachedSoFar = drillResult
    ? drillResult.members.filter(m => m.reached && (layerOf.get(m.memberId) ?? 0) <= visibleWave).length
    : 0
  const root = byId.get(rootId)
  const headline = missedCount === 0
    ? `Everyone was reached in ${drillResult?.totalTime} minutes.`
    : `${missedCount} of ${roster.length} members were never reached.`
  const picked = highlightId && rates?.has(highlightId) ? highlightId : null
  const averageRate = rates ? [...rates.values()].reduce((a, b) => a + b, 0) / rates.size : 0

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
          <ClickSpark sparkColor={['#c8f53a', '#0c1410']} sparkSize={14} sparkRadius={36} sparkCount={10} disabled={!tree}>
            <button className="primary" onClick={runDrillAction} disabled={!tree}>
              {drillResult ? 'Run the drill again' : 'Run the drill'}
            </button>
          </ClickSpark>
          {reducedMotion && showDrill && !isComplete && (
            <button onClick={handleNextWave}>Show the next wave of calls</button>
          )}
          <button onClick={toggleRisk} disabled={!tree} aria-pressed={showRisk}>
            {showRisk ? 'Hide the risk map' : 'Show the risk map'}
          </button>
        </div>
        <div className="scenario">
          {zones.length > 0 && (
            <div className="control-group">
              <label htmlFor="drill-outage">Outage</label>
              <select id="drill-outage" value={zone ?? ''} onChange={e => setOutageZone(e.target.value)}>
                <option value="">No outage</option>
                {zones.map(z => <option key={z} value={z}>Everyone in {z} loses power or phone service</option>)}
              </select>
            </div>
          )}
          <label className="check">
            <input type="checkbox" checked={coordinatorDown} onChange={e => setCoordinatorDown(e.target.checked)} />
            {root?.name ?? 'The coordinator'} cannot be reached
          </label>
        </div>
      </div>

      {treeError || !tree ? (
        <div className="warning" role="alert">{treeError}</div>
      ) : (
        <>
          <div ref={stage} className={`stage${showDrill && isComplete ? (missedCount ? ' has-missed' : ' all-reached') : ''}`}>
            <div className="stage-sky" aria-hidden="true">
              <Lightning color={zone ? '#ff7a52' : '#8fe9ff'} bolts={zone ? 2 : 1} xOffset={0.95} angle={-6} intensity={0.55} speed={0.7} fade={0.5} opacity={0.4} paused={!(showDrill && !isComplete)} intro={false} clickStrike={false} mouseInteraction={false} dpr={1} />
            </div>
            <div className="stage-head">
              <p className="stage-status" aria-live="polite">
                {showRisk && rates && (picked
                  ? <><strong>{nameOf(picked)}</strong> is reached in <span className="num">{percent(rates.get(picked)!)}</span> of {RISK_DRILLS.toLocaleString('en-US')} drills.</>
                  : <>Each member is coloured by how often {RISK_DRILLS.toLocaleString('en-US')} drills reached them. Point at or tap anyone to see their number.</>)}
                {!showRisk && !drillResult && <>Run the drill to start the call-out from {root?.name}.</>}
                {showDrill && !isComplete && (
                  visibleWave < 1
                    ? <>{root?.name} starts the call-out.</>
                    : <>Wave {visibleWave} of {maxDepth}. <Counter value={reachedSoFar} fontSize="inherit" fontWeight="inherit" textColor="currentColor" motionBlur={false} className="num" /> of {roster.length} members reached so far.</>
                )}
                {showDrill && isComplete && <strong className="headline">{headline}</strong>}
              </p>
              {showRisk ? (
                <div className="legend risk-legend" aria-hidden="true">
                  <span>50% or less</span>
                  <i className="risk-scale" style={{ background: `linear-gradient(to right, ${riskColor(0.5)}, ${riskColor(0.75)}, ${riskColor(1)})` }} />
                  <span>Always reached</span>
                </div>
              ) : (
                <div className="legend">
                  <span><i className="dot reached" />Reached</span>
                  <span><i className="dot reached-backup" />Reached by a backup</span>
                  <span><i className="dot missed" />Missed</span>
                  {drillResult && !isComplete && <span><i className="dot pending" />Not called yet</span>}
                </div>
              )}
            </div>
            <TreeDiagram
              tree={tree}
              roster={roster}
              statusOf={statusOf}
              wave={visibleWave}
              animateWave={!reducedMotion && !!showDrill}
              highlightId={highlightId}
              tagOf={tagOf}
              riskOf={rates ? id => rates.get(id) : undefined}
              onPick={setHighlightId}
              label={showRisk
                ? `Risk map: on average ${percent(averageRate)} of members are reached.`
                : drillResult && isComplete ? `Drill result: ${reachedCount} of ${roster.length} members reached.` : `Call tree for ${roster.length} members.`}
            />
          </div>
          <p className="scroll-hint">Scroll sideways to see the whole tree.</p>

          {showRisk && rates && (
            <div className="results">
              <div className="results-summary">
                <h3>Least likely to hear the message</h3>
                <p>
                  Across {RISK_DRILLS.toLocaleString('en-US')} drills with these settings, the average drill reached {percent(averageRate)} of members.
                  These five were reached least often.
                </p>
                <ul className="risk-list" onMouseLeave={() => setHighlightId(null)}>
                  {atRisk.map(([id, rate]) => (
                    <li key={id} onMouseEnter={() => setHighlightId(id)} className={highlightId === id ? 'active' : ''}>
                      <span><i className="dot" style={{ background: riskColor(rate), borderColor: riskColor(rate) }} />{nameOf(id)}</span>
                      <span className="num">{percent(rate)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {zone && <StormCompare roster={roster} k={k} rootId={rootId} params={params} seed={seed} zone={zone} zoneAware={zoneAware} />}
            </div>
          )}

          {showDrill && isComplete && (
            <div className="results">
              <div className="results-summary">
                <h3>How the call-out went</h3>
                <p>
                  The message reached {reachedCount} members in {drillResult.totalTime} minutes.
                  {backupCount > 0 && ` Backups stepped in for ${backupCount} of them after a caller did not answer.`}
                  {zone && missedCount > 0 && ` ${missedOutside} of the people missed live outside ${zone}.`}
                </p>
                <Suspense fallback={<div className="chart-canvas" />}>
                  <DrillChart members={drillResult.members} total={roster.length} reducedMotion={reducedMotion} />
                </Suspense>
              </div>
              <div className="side">
                {zone && <StormCompare roster={roster} k={k} rootId={rootId} params={params} seed={seed} zone={zone} zoneAware={zoneAware} />}
                {missedCount > 0 && (
                  <div className="missed-list">
                    <h3>Call these people directly</h3>
                    <p>In a real call-out, the coordinator should phone them once the tree has finished.</p>
                    <ul onMouseLeave={() => setHighlightId(null)}>
                      {drillResult.missed.map(id => (
                        <li key={id} onMouseEnter={() => setHighlightId(id)} className={highlightId === id ? 'active' : ''}>
                          <span>{nameOf(id)}</span><span className="num">{byId.get(id)?.phone}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}

interface StormProps {
  roster: Roster
  k: number
  rootId: string
  params: DrillParams
  seed: number
  zone: string
  zoneAware: boolean
}

function StormCompare({ roster, k, rootId, params, seed, zone, zoneAware }: StormProps) {
  const result = useMemo(() => {
    const built = buildTree(roster, k, rootId)
    if (!built.ok) return null
    const missedOutside = (preferOtherZone: boolean) => {
      const tree = assignBackups(built.value, roster, { preferOtherZone })
      if (!tree.ok) return null
      const rates = memberReachRates(RISK_DRILLS, seed, tree.value, roster, params, mulberry32)
      if (!rates.ok) return null
      return roster.filter(m => m.zone !== zone).reduce((sum, m) => sum + 1 - (rates.value.get(m.id) ?? 0), 0)
    }
    const usual = missedOutside(false)
    const zoned = missedOutside(true)
    return usual === null || zoned === null ? null : { usual, zoned }
  }, [roster, k, rootId, params, seed, zone])

  if (!result) return null
  const outside = roster.filter(m => m.zone !== zone).length
  const rootInZone = roster.find(m => m.id === rootId)?.zone === zone

  return (
    <ElectricBorder color="#8fe9ff" glowColor="#8fe9ff" borderRadius={14} speed={0.6} chaos={0.6} intensity={0.8} className="storm-wrap">
      <div className="storm">
        <h3>When {zone} goes dark</h3>
        {rootInZone && !params.deputyId ? (
          <p>
            {roster.find(m => m.id === rootId)?.name} is in {zone}, so without a second coordinator nobody hears the message.
            Choose one in the plan at the top of the page to see what the backups can save.
          </p>
        ) : (
          <>
            <p>Average number of the {outside} people outside {zone} who are never reached, over {RISK_DRILLS.toLocaleString('en-US')} drills:</p>
            <dl className="storm-compare">
              <div className={zoneAware ? '' : 'current'}>
                <dt>Backups chosen the usual way</dt>
                <dd className="num">{oneDecimal(result.usual)}</dd>
              </div>
              <div className={zoneAware ? 'current' : ''}>
                <dt>Backups from a different zone</dt>
                <dd className="num">{oneDecimal(result.zoned)}</dd>
              </div>
            </dl>
            <p className="hint">
              {zoneAware ? 'Your plan uses backups from a different zone.' : 'Your plan uses the usual backups. Tick the zone option above to switch.'}
            </p>
          </>
        )}
      </div>
    </ElectricBorder>
  )
}

function percent(rate: number): string {
  return `${Math.round(rate * 100)}%`
}

function oneDecimal(n: number): string {
  return n.toFixed(1)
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
