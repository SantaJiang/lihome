import type { Furniture, Point } from '../../shared/project'

interface WallDistance {
  from: Point
  to: Point
  distance: number
  axis: 0 | 1
}

export function furnitureWallDistances(f: Furniture, walls: Point[][]): WallDistance[] {
  const center: Point = [f.cx, f.cy]
  const angle = f.rot * Math.PI / 180
  const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle))
  // Intersect each plan axis with the rotated footprint, then with the first wall face.
  const reach = [Math.min(f.w / 2 / c, f.d / 2 / s), Math.min(f.w / 2 / s, f.d / 2 / c)]
  const result: WallDistance[] = []
  for (const axis of [0, 1] as const){
    const across = 1 - axis
    const hits: number[] = []
    for (const polygon of walls){
      for (let i = 0; i < polygon.length; i++){
        const a = polygon[i], b = polygon[(i + 1) % polygon.length]
        if ((a[across] > center[across]) === (b[across] > center[across])) continue
        const t = (center[across] - a[across]) / (b[across] - a[across])
        hits.push(a[axis] + t * (b[axis] - a[axis]) - center[axis])
      }
    }
    for (const sign of [-1, 1]){
      let nearest = Infinity
      for (const hit of hits) if (hit * sign >= 0) nearest = Math.min(nearest, hit * sign)
      if (!Number.isFinite(nearest) || nearest < reach[axis] - .5) continue
      const from: Point = [...center], to: Point = [...center]
      from[axis] += sign * reach[axis]
      to[axis] += sign * nearest
      result.push({ from, to, distance: Math.max(0, Math.round(nearest - reach[axis])), axis })
    }
  }
  return result
}

export function wallDistancesSVG(f: Furniture, walls: Point[][], k: number): string {
  const tick = 4 * k
  return furnitureWallDistances(f, walls).map(({from: [x1,y1], to: [x2,y2], distance, axis}) => {
    const dx = axis ? tick : 0, dy = axis ? 0 : tick
    return `<g class="wall-distance" pointer-events="none">
      <path d="M${x1} ${y1}L${x2} ${y2} M${x1-dx} ${y1-dy}l${2*dx} ${2*dy} M${x2-dx} ${y2-dy}l${2*dx} ${2*dy}"
        fill="none" stroke="#27636b" stroke-width="1.25" vector-effect="non-scaling-stroke"/>
      <text x="${(x1+x2)/2 + (axis ? 8*k : 0)}" y="${(y1+y2)/2 + (axis ? 4*k : -7*k)}"
        text-anchor="${axis ? 'start' : 'middle'}" font-size="${12*k}" font-weight="600" fill="#27636b"
        stroke="#fff" stroke-width="${3*k}" paint-order="stroke">${distance} mm</text>
    </g>`
  }).join('')
}
