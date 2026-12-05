import { useEffect, useMemo, useRef, useState } from 'react'
import type { TreeNode } from '../core/model.js'
import { runDrill, treeDepth } from '../core/drill.js'
import { mulberry32 } from '../core/prng.js'
import { demoRoster, demoTree } from './demo.js'
import Counter from './bits/Counter.js'

const W = 1000
const H = 820
const FIRST_SEED = 42
const WAVE_MS = 1100
const HOLD_MS = 4200
const PARAMS = { callDuration: 5, noAnswerProbability: 0.2, backupWait: 5 }

interface Spot {
  id: string
  parent: string | null
  x: number
  y: number
  layer: number
}

type Status = 'reached' | 'backup' | 'missed'

function layout(root: TreeNode, depth: number): Spot[] {
  const spots: Spot[] = []
  const rise = (H - 330) / depth
  const leaves = (n: TreeNode): number => (n.children.length ? n.children.reduce((s, c) => s + leaves(c), 0) : 1)
  const walk = (n: TreeNode, parent: string | null, layer: number, x0: number, x1: number) => {
    spots.push({ id: n.memberId, parent, x: (x0 + x1) / 2, y: H - 70 - layer * rise, layer })
    const total = leaves(n)
    let cursor = x0
    for (const c of n.children) {
      const w = ((x1 - x0) * leaves(c)) / total
      walk(c, n.memberId, layer + 1, cursor, cursor + w)
      cursor += w
    }
  }
  walk(root, null, 0, 30, W - 30)
  return spots
}

function noise(key: string, i: number): number {
  let h = 2166136261 ^ i
  for (let c = 0; c < key.length; c++) h = Math.imul(h ^ key.charCodeAt(c), 16777619)
  return ((h >>> 0) % 1000) / 1000
}

function bolt(a: Spot, b: Spot): string {
  const mid = (a.y + b.y) / 2
  const steps = 10
  const points: string[] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const u = 1 - t
    let x = u * u * u * a.x + 3 * u * u * t * a.x + 3 * u * t * t * b.x + t * t * t * b.x
    let y = u * u * u * a.y + 3 * u * u * t * mid + 3 * u * t * t * mid + t * t * t * b.y
    if (i > 0 && i < steps) {
      const amp = 22 * Math.sin(Math.PI * t)
      x += (noise(b.id, i) - 0.5) * amp
      y += (noise(b.id, i + 50) - 0.5) * amp * 0.6
    }
    points.push(`${x.toFixed(1)} ${y.toFixed(1)}`)
  }
  return `M${points.join('L')}`
}

function arc(from: Spot, to: Spot): string {
  const lift = Math.min(from.y, to.y) - 90
  return `M${from.x} ${from.y} Q${(from.x + to.x) / 2} ${lift} ${to.x} ${to.y}`
}

const firstName = (id: string) => demoRoster.find(m => m.id === id)?.name.split(' ')[0] ?? id

export default function HeroTree() {
  const reduced = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const tree = useMemo(() => demoTree(false), [])
  const depth = tree ? treeDepth(tree.root) : 0
  const spots = useMemo(() => (tree ? layout(tree.root, depth) : []), [tree, depth])
  const byId = useMemo(() => new Map(spots.map(s => [s.id, s])), [spots])
  const [seed, setSeed] = useState(FIRST_SEED)
  const [wave, setWave] = useState(reduced ? depth : 0)
  const [onScreen, setOnScreen] = useState(true)
  const box = useRef<HTMLDivElement>(null)

  const result = useMemo(() => {
    if (!tree) return null
    const r = runDrill(tree, demoRoster, PARAMS, mulberry32(seed))
    return r.ok ? r.value : null
  }, [tree, seed])

  useEffect(() => {
    const el = box.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (reduced || !onScreen) return
    const id = window.setTimeout(() => {
      if (wave < depth) setWave(wave + 1)
      else {
        setSeed(s => s + 1)
        setWave(0)
      }
    }, wave < depth ? WAVE_MS : HOLD_MS)
    return () => window.clearTimeout(id)
  }, [wave, depth, reduced, onScreen, seed])

  if (!tree || !result) return null

  const status = new Map<string, Status>(result.members.map(m => [m.memberId, !m.reached ? 'missed' : m.reachedViaBackup ? 'backup' : 'reached']))
  const shown = spots.filter(s => s.layer <= wave)
  const reachedSoFar = shown.filter(s => status.get(s.id) !== 'missed').length

  const log = Array.from({ length: Math.min(wave, depth) }, (_, i) => i + 1).map(layer => {
    const inLayer = spots.filter(s => s.layer === layer).map(s => status.get(s.id))
    const direct = inLayer.filter(s => s === 'reached').length
    const via = inLayer.filter(s => s === 'backup').length
    const missed = inLayer.filter(s => s === 'missed').length
    return `Wave ${layer}. ${direct} answered${via ? `, ${via} reached through a backup` : ''}${missed ? `, ${missed} missed` : ''}.`
  })

  const backupOf = (id: string) => {
    const parent = byId.get(id)?.parent
    return parent ? tree.index.get(parent)?.backup : undefined
  }

  return (
    <div className="hero-tree" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} className="hero-svg" aria-hidden="true">
        <defs>
          <filter id="hero-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <path className="hero-trunk" d={`M${spots[0].x} ${H} L${spots[0].x} ${spots[0].y}`} />
        {spots.map(s => {
          const p = s.parent ? byId.get(s.parent) : null
          if (!p) return null
          const cut = s.layer <= wave && status.get(s.id) === 'missed'
          return <path key={`base-${s.id}`} className={`hero-branch${cut ? ' cut' : ''}`} d={bolt(p, s)} />
        })}
        <g filter="url(#hero-glow)" key={seed}>
          {shown.map(s => {
            const p = s.parent ? byId.get(s.parent) : null
            if (!p || status.get(s.id) !== 'reached') return null
            return <path key={`lit-${s.id}`} className="hero-lit" pathLength={1} d={bolt(p, s)} />
          })}
          {shown.map(s => {
            if (status.get(s.id) !== 'backup') return null
            const from = byId.get(backupOf(s.id) ?? '')
            return from ? <path key={`arc-${s.id}`} className="hero-arc" pathLength={1} d={arc(from, s)} /> : null
          })}
        </g>
        {spots.map(s => {
          const st = s.layer <= wave ? status.get(s.id) : 'pending'
          return (
            <g key={`n-${s.id}`} className={`hero-node ${st}`}>
              <circle cx={s.x} cy={s.y} r={s.layer === 0 ? 11 : 7} />
              {(st === 'missed' || st === 'backup' || s.layer === 0) && (
                <text x={s.x} y={s.y - 16} textAnchor={s.layer === depth ? 'start' : 'middle'} transform={s.layer === depth ? `rotate(-50 ${s.x} ${s.y - 16})` : undefined}>
                  {s.layer === 0 ? `${firstName(s.id)} starts` : st === 'missed' ? `${firstName(s.id)} missed` : firstName(s.id)}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      <div className="hero-readout">
        <p className="readout-label">Live drill on the demo roster, seed {seed}</p>
        <p className="readout-count">
          <Counter value={reachedSoFar} fontSize="inherit" fontWeight={900} textColor="currentColor" motionBlur={false} />
          <span> of {demoRoster.length} reached</span>
        </p>
        <ol className="readout-log">
          {log.map(line => <li key={`${seed}-${line}`}>{line}</li>)}
          {wave === 0 && <li>{firstName(tree.root.memberId)} starts the call-out.</li>}
        </ol>
      </div>
    </div>
  )
}
