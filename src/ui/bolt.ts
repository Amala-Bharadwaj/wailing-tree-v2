interface Point {
  x: number
  y: number
}

function noise(key: string, i: number): number {
  let h = 2166136261 ^ i
  for (let c = 0; c < key.length; c++) h = Math.imul(h ^ key.charCodeAt(c), 16777619)
  return ((h >>> 0) % 1000) / 1000
}

/** A jagged path along the usual parent-to-child curve, seeded by key so it never changes between renders. */
export function bolt(a: Point, b: Point, key: string, amplitude = 22): string {
  const mid = (a.y + b.y) / 2
  const steps = 10
  const points: string[] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const u = 1 - t
    let x = u * u * u * a.x + 3 * u * u * t * a.x + 3 * u * t * t * b.x + t * t * t * b.x
    let y = u * u * u * a.y + 3 * u * u * t * mid + 3 * u * t * t * mid + t * t * t * b.y
    if (i > 0 && i < steps) {
      const amp = amplitude * Math.sin(Math.PI * t)
      x += (noise(key, i) - 0.5) * amp
      y += (noise(key, i + 50) - 0.5) * amp * 0.6
    }
    points.push(`${x.toFixed(1)} ${y.toFixed(1)}`)
  }
  return `M${points.join('L')}`
}
