import { useEffect, useMemo, useRef } from 'react'
import { animate, stagger, svg } from 'animejs'
import type { Roster, TreeNode, CallTree } from '../core/model.js'
import { treeDepth } from '../core/drill.js'

export type NodeStatus = 'idle' | 'pending' | 'reached' | 'reached-backup' | 'missed'

interface LayoutNode {
  id: string
  parentId: string | null
  x: number
  y: number
  name: string
  layer: number
  isCaller: boolean
}

interface Props {
  tree: CallTree
  roster: Roster
  statusOf?: (id: string, layer: number) => NodeStatus
  wave?: number
  animateWave?: boolean
  highlightId?: string | null
  tagOf?: (id: string) => string | undefined
  riskOf?: (id: string) => number | undefined
  onPick?: (id: string) => void
  label: string
}

const WIDTH = 1200
const LAYER = 140

export default function TreeDiagram({ tree, roster, statusOf, wave = -1, animateWave = false, highlightId = null, tagOf, riskOf, onPick, label }: Props) {
  const ref = useRef<SVGSVGElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const depth = treeDepth(tree.root)
  const height = depth * LAYER + 110
  const layout = useMemo(() => computeLayout(tree, roster, height), [tree, roster, height])
  const byId = useMemo(() => new Map(layout.map(n => [n.id, n])), [layout])

  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
  }, [])

  useEffect(() => {
    if (!animateWave || wave < 0 || !ref.current) return
    const branches = ref.current.querySelectorAll<SVGPathElement>(`.branch[data-layer="${wave}"]`)
    const nodes = ref.current.querySelectorAll<SVGCircleElement>(`.node[data-layer="${wave}"] circle:not(.ring):not(.hit)`)
    const clear = () => branches.forEach(el => {
      el.removeAttribute('pathLength')
      el.removeAttribute('stroke-dasharray')
      el.removeAttribute('stroke-dashoffset')
      el.style.removeProperty('stroke-linecap')
    })
    const draw = branches.length
      ? animate(svg.createDrawable(branches), { draw: ['0 0', '0 1'], duration: 420, ease: 'outExpo', delay: stagger(30), onComplete: clear })
      : null
    const pop = animate(nodes, { r: [3, 9], duration: 520, ease: 'outBack(2)', delay: stagger(30, { start: 140 }) })
    const rings = ref.current.querySelectorAll<SVGCircleElement>(`.node[data-layer="${wave}"] .ring`)
    const ring = animate(rings, { r: [9, 30], opacity: [0.9, 0], duration: 900, ease: 'outExpo', delay: stagger(30, { start: 160 }) })
    return () => {
      draw?.cancel()
      clear()
      pop.revert()
      ring.revert()
    }
  }, [wave, animateWave])

  return (
    <div className="diagram-scroll" ref={scroller}>
      <svg ref={ref} className="diagram" viewBox={`0 0 ${WIDTH} ${height}`} role="img" aria-label={label}>
        <line className="ground" x1={0} x2={WIDTH} y1={height - 30} y2={height - 30} />
        {layout.map(node => {
          const parent = node.parentId ? byId.get(node.parentId) : null
          if (!parent) return null
          const status = statusOf?.(node.id, node.layer) ?? 'idle'
          const mid = (parent.y + node.y) / 2
          return (
            <path
              key={`b-${node.id}`}
              className={`branch ${status}`}
              data-layer={node.layer}
              d={`M${parent.x} ${parent.y} C${parent.x} ${mid} ${node.x} ${mid} ${node.x} ${node.y}`}
              strokeWidth={Math.max(2, 7 - node.layer * 1.6)}
            />
          )
        })}
        <path className="trunk" d={`M${layout[0].x} ${height - 30} L${layout[0].x} ${layout[0].y}`} />
        {layout.map(node => {
          const status = statusOf?.(node.id, node.layer) ?? 'idle'
          const tag = tagOf?.(node.id)
          const risk = riskOf?.(node.id)
          const fill = risk === undefined ? undefined : riskColor(risk)
          const pickable = onPick && risk !== undefined
          return (
            <g
              key={node.id}
              className={`node ${status} ${node.isCaller ? 'caller' : 'leaf'}${highlightId === node.id ? ' highlight' : ''}${pickable ? ' pickable' : ''}`}
              data-layer={node.layer}
              {...(pickable && {
                tabIndex: 0,
                role: 'button',
                'aria-label': `${node.name}, reached in ${Math.round(risk * 100)}% of drills`,
                onClick: () => onPick(node.id),
                onMouseEnter: () => onPick(node.id),
                onFocus: () => onPick(node.id),
              })}
            >
              <circle className="ring" cx={node.x} cy={node.y} r={9} />
              <circle cx={node.x} cy={node.y} r={9} style={fill ? { fill, stroke: fill } : undefined} />
              {pickable && <circle className="hit" cx={node.x} cy={node.y} r={22} />}
              {node.isCaller || node.layer === 0
                ? <text x={node.x + 15} y={node.y + 5}>{node.name}</text>
                : <text x={node.x} y={node.y - 18} textAnchor="middle">{node.name}</text>}
              {tag && (
                node.isCaller || node.layer === 0
                  ? <text className="tag" x={node.x + 15} y={node.y + 22}>{tag}</text>
                  : <text className="tag" x={node.x} y={node.y + 28} textAnchor="middle">{tag}</text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export function riskColor(rate: number): string {
  const t = Math.min(1, Math.max(0, (rate - 0.5) / 0.5))
  return `color-mix(in oklab, var(--accent) ${Math.round(t * 100)}%, var(--risk-low))`
}

function computeLayout(tree: CallTree, roster: Roster, height: number): LayoutNode[] {
  const nodes: LayoutNode[] = []
  const names = new Map(roster.map(m => [m.id, m.name]))

  function traverse(node: TreeNode, parentId: string | null, layer: number, xMin: number, xMax: number) {
    const name = names.get(node.memberId) ?? node.memberId
    const isCaller = node.children.length > 0
    nodes.push({
      id: node.memberId,
      parentId,
      x: (xMin + xMax) / 2,
      y: height - 60 - layer * LAYER,
      name: layer === 0 ? name : shortName(name, isCaller),
      layer,
      isCaller,
    })
    const total = leafCount(node)
    let cursor = xMin
    for (const child of node.children) {
      const width = ((xMax - xMin) * leafCount(child)) / total
      traverse(child, node.memberId, layer + 1, cursor, cursor + width)
      cursor += width
    }
  }

  traverse(tree.root, null, 0, 40, WIDTH - 40)
  return nodes
}

function shortName(name: string, withInitial: boolean): string {
  const [first, ...rest] = name.split(' ')
  return withInitial && rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first
}

function leafCount(node: TreeNode): number {
  return node.children.length === 0 ? 1 : node.children.reduce((n, c) => n + leafCount(c), 0)
}
