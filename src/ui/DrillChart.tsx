import { useEffect, useRef } from 'react'
import { init, use } from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, MarkLineComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import type { MemberResult } from '../core/drill.js'

use([LineChart, GridComponent, TooltipComponent, MarkLineComponent, SVGRenderer])

interface Props {
  members: MemberResult[]
  total: number
  reducedMotion: boolean
}

export default function DrillChart({ members, total, reducedMotion }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ref.current) return
    const css = getComputedStyle(document.documentElement)
    const color = (name: string) => css.getPropertyValue(name).trim()

    const times = [...new Set(members.filter(m => m.reached).map(m => m.reachedAt ?? 0))].sort((a, b) => a - b)
    const countBy = (t: number, viaBackup: boolean) =>
      members.filter(m => m.reached && (m.reachedAt ?? 0) <= t && (!viaBackup || m.reachedViaBackup)).length

    const chart = init(ref.current, undefined, { renderer: 'svg' })
    const onResize = () => chart.resize()
    chart.setOption({
      animation: !reducedMotion,
      animationDuration: 700,
      textStyle: { fontFamily: 'inherit', color: color('--muted') },
      grid: { left: 36, right: 16, top: 20, bottom: 36 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: color('--surface-2'),
        borderColor: color('--border'),
        textStyle: { color: color('--fg') },
        valueFormatter: (v: number) => `${v} members`,
      },
      xAxis: {
        type: 'value',
        min: 0,
        name: 'minutes',
        nameLocation: 'end',
        nameGap: 6,
        nameTextStyle: { align: 'right', verticalAlign: 'top', padding: [14, 0, 0, 0] },
        axisLine: { lineStyle: { color: color('--border') } },
        splitLine: { show: false },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: total,
        minInterval: 1,
        splitLine: { lineStyle: { color: color('--border'), type: 'dashed' } },
      },
      series: [
        {
          name: 'Reached',
          type: 'line',
          step: 'end',
          symbol: 'none',
          lineStyle: { width: 2.5, color: color('--accent') },
          areaStyle: { color: color('--accent'), opacity: 0.12 },
          data: times.map(t => [t, countBy(t, false)]),
          markLine: {
            silent: true,
            symbol: 'none',
            label: { formatter: 'Whole roster', color: color('--muted'), position: 'insideEndTop' },
            lineStyle: { color: color('--muted'), type: 'dashed' },
            data: [{ yAxis: total }],
          },
        },
        {
          name: 'Reached by a backup',
          type: 'line',
          step: 'end',
          symbol: 'none',
          lineStyle: { width: 2, color: color('--accent-cold') },
          data: times.map(t => [t, countBy(t, true)]),
        },
      ],
    })
    window.addEventListener('resize', onResize)

    return () => {
      window.removeEventListener('resize', onResize)
      chart.dispose()
    }
  }, [members, total, reducedMotion])

  return (
    <figure className="chart">
      <div ref={ref} className="chart-canvas" role="img" aria-label="Members reached over the course of the drill, in minutes." />
      <figcaption>
        <span><i className="swatch reached" />Members reached so far</span>
        <span><i className="swatch reached-backup" />Of those, reached by a backup</span>
      </figcaption>
    </figure>
  )
}
