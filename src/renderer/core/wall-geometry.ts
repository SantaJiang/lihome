import type { Opening, Point, WallEnd, WallSeg } from '../../shared/project'

export interface ArcInfo {
  cx: number
  cy: number
  r: number
  a0: number
  a1: number
  delta: number       // signed sweep (radians)
  length: number
  sagitta: number
}

const EPS = 1e-6
const TAU = Math.PI * 2

export function dist(a: Point, b: Point): number { return Math.hypot(b[0] - a[0], b[1] - a[1]) }

export const wallEnds = ['a', 'b'] as const
export const isWallEndDetached = (wall: WallSeg, end: WallEnd) =>
  Array.isArray(wall.detachedEnds) && wall.detachedEnds.includes(end)

export function wallJointEnds(walls: readonly WallSeg[], wall: WallSeg, end: WallEnd) {
  const joint = [{ wall, end }]
  if (isWallEndDetached(wall,end)) return joint
  for (const other of walls){
    if (other === wall) continue
    for (const otherEnd of wallEnds){
      if (!isWallEndDetached(other,otherEnd) && dist(wall[end],other[otherEnd]) < 1.5){
        joint.push({ wall:other, end:otherEnd })
      }
    }
  }
  return joint
}

export function arcInfo(w: WallSeg): ArcInfo | null {
  const s = w.arcSagitta ?? 0
  const c = dist(w.a, w.b)
  if (Math.abs(s) < 0.5 || c < 0.5) return null
  const mx = (w.a[0] + w.b[0]) / 2
  const my = (w.a[1] + w.b[1]) / 2
  const nx = -(w.b[1] - w.a[1]) / c
  const ny = (w.b[0] - w.a[0]) / c
  const as = Math.abs(s)
  const r = (c * c / 4 + as * as) / (2 * as)
  const q = r - as
  const sign = Math.sign(s)
  const cx = mx - nx * sign * q
  const cy = my - ny * sign * q
  const a0 = Math.atan2(w.a[1] - cy, w.a[0] - cx)
  const a1 = Math.atan2(w.b[1] - cy, w.b[0] - cx)
  let delta = normalizeDelta(a1 - a0)
  // Pick the sweep whose midpoint lands on the requested sagitta point.
  const px = mx + nx * s
  const py = my + ny * s
  const midFor = (d: number): Point => [cx + r * Math.cos(a0 + d / 2), cy + r * Math.sin(a0 + d / 2)]
  if (dist(midFor(delta), [px, py]) > dist(midFor(delta + (delta > 0 ? -TAU : TAU)), [px, py])){
    delta += delta > 0 ? -TAU : TAU
  }
  return { cx, cy, r, a0, a1, delta, length: r * Math.abs(delta), sagitta: s }
}

function normalizeDelta(d: number): number {
  let x = d
  while (x <= -Math.PI) x += TAU
  while (x > Math.PI) x -= TAU
  return x
}

export function wallLength(w: WallSeg): number {
  const a = arcInfo(w)
  return a ? a.length : dist(w.a, w.b)
}

export function pointAt(w: WallSeg, t: number): Point {
  const k = clamp01(t)
  const a = arcInfo(w)
  if (!a) return [w.a[0] + (w.b[0] - w.a[0]) * k, w.a[1] + (w.b[1] - w.a[1]) * k]
  const ang = a.a0 + a.delta * k
  return [a.cx + a.r * Math.cos(ang), a.cy + a.r * Math.sin(ang)]
}

export function tangentAt(w: WallSeg, t: number): Point {
  const a = arcInfo(w)
  if (!a){
    const d = dist(w.a, w.b) || 1
    return [(w.b[0] - w.a[0]) / d, (w.b[1] - w.a[1]) / d]
  }
  const ang = a.a0 + a.delta * clamp01(t)
  const s = Math.sign(a.delta) || 1
  return [-Math.sin(ang) * s, Math.cos(ang) * s]
}

export function normalAt(w: WallSeg, t: number): Point {
  const [tx, ty] = tangentAt(w, t)
  return [-ty, tx]
}

export function sampleWallPoints(w: WallSeg, step = 25): Point[] {
  const a = arcInfo(w)
  if (!a){
    const len = dist(w.a, w.b)
    const n = Math.max(1, Math.ceil(len / Math.max(5, step)))
    const out: Point[] = []
    for (let i = 0; i <= n; i++) out.push(pointAt(w, i / n))
    out[0] = w.a
    out[out.length - 1] = w.b
    return out
  }
  const n = Math.max(2, Math.ceil(a.length / Math.max(5, step)))
  const out: Point[] = []
  for (let i = 0; i <= n; i++){
    const ang = a.a0 + a.delta * (i / n)
    out.push([a.cx + a.r * Math.cos(ang), a.cy + a.r * Math.sin(ang)])
  }
  out[0] = w.a
  out[out.length - 1] = w.b
  return out
}

/** Closed outline (mm) for the full wall. */
export function wallOutline(w: WallSeg): Point[] {
  return wallSegmentOutline(w, 0, 1)
}

export function wallSegmentOutline(w: WallSeg, t0: number, t1: number): Point[] {
  const h = Math.max(1, w.thickness) / 2
  const a = arcInfo(w)
  if (!a){
    const p0 = pointAt(w, t0), p1 = pointAt(w, t1)
    const n = normalAt(w, (t0 + t1) / 2)
    return [
      [p0[0] + n[0] * h, p0[1] + n[1] * h],
      [p1[0] + n[0] * h, p1[1] + n[1] * h],
      [p1[0] - n[0] * h, p1[1] - n[1] * h],
      [p0[0] - n[0] * h, p0[1] - n[1] * h]
    ]
  }
  const steps = Math.max(2, Math.ceil(a.length * Math.abs(t1 - t0) / 60))
  const outer: Point[] = [], inner: Point[] = []
  for (let i = 0; i <= steps; i++){
    const t = t0 + (t1 - t0) * (i / steps)
    const ang = a.a0 + a.delta * t
    // The wall centreline bulges one way; offset outward/inward by h.
    const rx = Math.cos(ang), ry = Math.sin(ang)
    outer.push([a.cx + rx * (a.r + h), a.cy + ry * (a.r + h)])
    inner.push([a.cx + rx * (a.r - h), a.cy + ry * (a.r - h)])
  }
  // `outer`/`inner` above are radial offsets; the sign of the radial direction
  // already handles which side is out, so using r±h is sufficient.
  return outer.concat(inner.reverse())
}

export function projectToWall(w: WallSeg, p: Point): { t: number; dist: number; point: Point } {
  const a = arcInfo(w)
  if (!a){
    const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1]
    const len2 = dx * dx + dy * dy || 1
    let t = ((p[0] - w.a[0]) * dx + (p[1] - w.a[1]) * dy) / len2
    t = clamp01(t)
    const q: Point = [w.a[0] + dx * t, w.a[1] + dy * t]
    return { t, dist: dist(p, q), point: q }
  }
  const steps = Math.max(8, Math.ceil(a.length / 40))
  let best = { t: 0, dist: Infinity, point: w.a as Point }
  for (let i = 0; i <= steps; i++){
    const t = i / steps
    const q = pointAt(w, t)
    const d = dist(p, q)
    if (d < best.dist) best = { t, dist: d, point: q }
  }
  // refine around the best sample
  const dt = 1 / steps
  for (let k = -1; k <= 1; k++){
    const t = clamp01(best.t + k * dt * .25)
    const q = pointAt(w, t)
    const d = dist(p, q)
    if (d < best.dist) best = { t, dist: d, point: q }
  }
  return best
}

export function clamp01(v: number): number { return Math.max(0, Math.min(1, v)) }

export function pointInPolygon(p: Point, poly: Point[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++){
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    const hit = (yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi || EPS) + xi
    if (hit) inside = !inside
  }
  return inside
}

export function polygonArea(poly: Point[]): number {
  let s = 0
  for (let i = 0; i < poly.length; i++){
    const p = poly[i], q = poly[(i + 1) % poly.length]
    s += p[0] * q[1] - q[0] * p[1]
  }
  return Math.abs(s) / 2
}

export function polygonCentroid(poly: Point[]): Point {
  let a = 0, cx = 0, cy = 0
  for (let i = 0; i < poly.length; i++){
    const p = poly[i], q = poly[(i + 1) % poly.length]
    const cross = p[0] * q[1] - q[0] * p[1]
    a += cross
    cx += (p[0] + q[0]) * cross
    cy += (p[1] + q[1]) * cross
  }
  if (Math.abs(a) < EPS) return poly[0] ?? [0, 0]
  return [cx / (3 * a), cy / (3 * a)]
}

export function openingsByWall(openings: readonly Opening[]): Map<string, Opening[]> {
  const byWall = new Map<string, Opening[]>()
  for (const opening of openings) {
    const existing = byWall.get(opening.wallId)
    if (existing) existing.push(opening)
    else byWall.set(opening.wallId, [opening])
  }
  return byWall
}

/** Sections of a wall left after subtracting its openings, in centreline coordinates. */
export function solidWallIntervals(wall: WallSeg, openings: readonly Pick<Opening, 't' | 'width'>[] = []): [number, number][] {
  if (!openings.length) return [[0, 1]]
  const length = Math.max(1, wallLength(wall))
  const ranges = openings.map(({ t, width }): [number, number] => {
    const half = width / 2 / length
    return [Math.max(0, t - half), Math.min(1, t + half)]
  }).sort((a, b) => a[0] - b[0])
  const solid: [number, number][] = []
  let end = 0
  for (const [start, stop] of ranges) {
    if (start > end + 1e-5) solid.push([end, start])
    end = Math.max(end, stop)
  }
  if (end < 1 - 1e-5) solid.push([end, 1])
  return solid
}

/** Parameter range of an opening on its host wall. */
export function openingRange(w: WallSeg, o: Opening): [number, number] {
  const len = Math.max(1, wallLength(w))
  const half = Math.max(10, o.width) / 2 / len
  return [clamp01(o.t - half), clamp01(o.t + half)]
}

export function openingEndDistances(w: WallSeg, o: Opening): Record<WallEnd, number> {
  const length = wallLength(w)
  const [start,end] = openingRange(w,o)
  return { a:start * length, b:(1 - end) * length }
}

export function openingGeometry(w: WallSeg, o: Opening){
  const [t0, t1] = openingRange(w, o)
  const p0 = pointAt(w, t0), p1 = pointAt(w, t1)
  const mid = (t0 + t1) / 2
  const n = normalAt(w, mid)
  const tan = tangentAt(w, mid)
  return { t0, t1, p0, p1, mid, normal: n, tangent: tan }
}
/** Fill the outside corner between connected wall ends without changing their centrelines. */
export function wallCornerJoins(walls: WallSeg[]): { walls: [WallSeg, WallSeg]; outline: Point[] }[] {
  const joints = new Map<string, { point: Point; ends: { wall: WallSeg; direction: Point; angle: number }[] }>()
  for (const wall of walls){
    for (const end of wallEnds){
      if (isWallEndDetached(wall,end)) continue
      const point = wall[end]
      const key = point.join(',')
      const [x,y] = tangentAt(wall,end === 'a' ? 0 : 1)
      const direction: Point = end === 'a' ? [x,y] : [-x,-y]
      const joint = joints.get(key) ?? { point, ends:[] }
      joint.ends.push({ wall, direction, angle:Math.atan2(direction[1],direction[0]) })
      joints.set(key,joint)
    }
  }

  const joins: ReturnType<typeof wallCornerJoins> = []
  for (const { point, ends } of joints.values()){
    if (ends.length < 2) continue
    ends.sort((a,b) => a.angle-b.angle)
    for (let i=0;i<ends.length;i++){
      const a = ends[i], b = ends[(i+1)%ends.length]
      const gap = b.angle-a.angle+(i === ends.length-1 ? TAU : 0)
      if (gap <= Math.PI+EPS || gap >= TAU-EPS) continue
      const [ax,ay] = a.direction, [bx,by] = b.direction
      const ha = a.wall.thickness/2, hb = b.wall.thickness/2
      const p: Point = [-ay*ha, ax*ha], q: Point = [by*hb, -bx*hb]
      const cross = ax*by-ay*bx
      const along = ((q[0]-p[0])*by-(q[1]-p[1])*bx)/cross
      const miter: Point = [p[0]+along*ax,p[1]+along*ay]
      const offsets = Math.hypot(...miter) <= 3*Math.max(ha,hb) ? [p,miter,q] : [p,q]
      joins.push({ walls:[a.wall,b.wall], outline:[point,...offsets.map(([x,y]): Point => [point[0]+x,point[1]+y])] })
    }
  }
  return joins
}
