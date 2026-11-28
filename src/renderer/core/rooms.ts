import type { Bounds, Point, ProjectDoc, RoomDef, RoomState, ShellDoc, WallSeg } from '../../shared/project'
import {
  pointInPolygon,
  polygonArea,
  polygonCentroid,
  sampleWallPoints,
  wallCornerJoins,
  wallSegmentOutline,
  wallLength
} from './wall-geometry'
import type { Opening } from '../../shared/project'

export interface RoomGenOptions {
  /** Force a raster resolution in mm (tests). */
  cell?: number
}

export interface RoomGenResult {
  rooms: RoomDef[]
  states: Record<string, RoomState>
}

const MIN_ROOM_MM2 = 500_000 // 0.5 m²
const MAX_CELLS = 6_000_000
const ROOM_GEOMETRY_VERSION = 2

function solidIntervals(w: WallSeg, ops: Opening[]): [number, number][] {
  const len = Math.max(1, wallLength(w))
  const ranges = ops.map((o) => {
    const half = o.width / 2 / len
    return [Math.max(0, o.t - half), Math.min(1, o.t + half)] as [number, number]
  }).sort((a, b) => a[0] - b[0])
  const out: [number, number][] = []
  let cur = 0
  for (const [a, b] of ranges){
    if (a > cur + 1e-5) out.push([cur, a])
    cur = Math.max(cur, b)
  }
  if (cur < 1 - 1e-5) out.push([cur, 1])
  return out
}

export function generateRooms(shell: ShellDoc, prevRooms: RoomDef[] = [], prevStates: Record<string, RoomState> = {}, opts: RoomGenOptions = {}): RoomGenResult {
  if (!shell.walls.length){
    // Keep manually authored rooms (demo template) but drop stale auto rooms.
    const manual = prevRooms.filter((r) => r.auto !== true)
    const states: Record<string, RoomState> = {}
    for (const r of manual) states[r.id] = prevStates[r.id] ?? { name: r.name, mat: r.mat }
    return { rooms: manual, states }
  }

  const pts: [number, number][] = []
  for (const w of shell.walls) for (const p of sampleWallPoints(w, 50)) pts.push(p)
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  const minX = Math.min(...xs) - 1000, maxX = Math.max(...xs) + 1000
  const minY = Math.min(...ys) - 1000, maxY = Math.max(...ys) + 1000
  const width = Math.max(2000, maxX - minX)
  const height = Math.max(2000, maxY - minY)
  const areaM2 = width * height / 1e6
  let cell = opts.cell ?? (areaM2 <= 200 ? 10 : 25)
  while ((width / cell) * (height / cell) > MAX_CELLS) cell *= 2

  const gw = Math.ceil(width / cell), gh = Math.ceil(height / cell)
  const blocked = new Uint8Array(gw * gh)
  const mark = (outline: Point[]) => {
    const ys = outline.map(p => p[1])
    const r0 = Math.max(0, Math.ceil((Math.min(...ys) - minY) / cell - .5))
    const r1 = Math.min(gh - 1, Math.floor((Math.max(...ys) - minY) / cell - .5))
    for (let row = r0; row <= r1; row++){
      const y = minY + (row + .5) * cell
      const xs: number[] = []
      for (let i = 0; i < outline.length; i++){
        const a = outline[i], b = outline[(i + 1) % outline.length]
        if ((a[1] > y) === (b[1] > y)) continue
        xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]))
      }
      xs.sort((a,b) => a - b)
      for (let i = 0; i + 1 < xs.length; i += 2){
        const left = Math.max(0, Math.ceil((xs[i] - minX) / cell - .5))
        const right = Math.min(gw - 1, Math.floor((xs[i + 1] - minX) / cell - .5))
        if (left <= right) blocked.fill(1, row * gw + left, row * gw + right + 1)
      }
    }
  }
  // Use the same flat-ended wall footprints as the renderers. The minimum
  // thickness keeps a very thin partition connected on a coarse raster.
  const rasterWalls = shell.walls.map(w => w.thickness >= cell * 1.5 ? w : { ...w, thickness:cell * 1.5 })
  const passages = new Map<string, Opening[]>()
  for (const opening of shell.openings){
    if (opening.kind !== 'passage') continue
    const list = passages.get(opening.wallId) ?? []
    list.push(opening)
    passages.set(opening.wallId, list)
  }
  // Doors, windows and sliders separate rooms. Passages leave the floor continuous.
  for (const w of rasterWalls){
    for (const [t0,t1] of solidIntervals(w, passages.get(w.id) ?? [])) mark(wallSegmentOutline(w,t0,t1))
  }
  for (const { outline } of wallCornerJoins(rasterWalls)) mark(outline)

  const seen = new Uint8Array(gw * gh)
  const queue: number[] = []
  const push = (i: number) => { if (!seen[i] && !blocked[i]){ seen[i] = 1; queue.push(i) } }
  for (let x = 0; x < gw; x++){ push(x); push((gh - 1) * gw + x) }
  for (let y = 0; y < gh; y++){ push(y * gw); push(y * gw + gw - 1) }
  for (let qi = 0; qi < queue.length; qi++){
    const i = queue[qi], x = i % gw, y = (i - x) / gw
    if (x > 0) push(i - 1)
    if (x < gw - 1) push(i + 1)
    if (y > 0) push(i - gw)
    if (y < gh - 1) push(i + gw)
  }

  const generated: RoomDef[] = []
  const visited = new Uint8Array(gw * gh)
  for (let i = 0; i < gw * gh; i++){
    if (seen[i] || blocked[i] || visited[i]) continue
    const comp: number[] = []
    const compSet = new Set<number>()
    const q = [i]
    visited[i] = 1
    for (let qi = 0; qi < q.length; qi++){
      const c = q[qi]; comp.push(c); compSet.add(c)
      const x = c % gw, y = (c - x) / gw
      const nb = [x > 0 ? c - 1 : -1, x < gw - 1 ? c + 1 : -1, y > 0 ? c - gw : -1, y < gh - 1 ? c + gw : -1]
      for (const n of nb){
        if (n < 0 || seen[n] || blocked[n] || visited[n]) continue
        visited[n] = 1; q.push(n)
      }
    }
    const areaMm2 = comp.length * cell * cell
    if (areaMm2 < MIN_ROOM_MM2) continue
    const poly = traceComponent(compSet, gw, gh, minX, minY, cell)
    if (!poly || poly.length < 3) continue
    const area = polygonArea(poly)
    if (area < MIN_ROOM_MM2) continue
    const label = labelPoint(compSet, gw, gh, minX, minY, cell, poly)
    generated.push({
      id: '',
      name: '',
      poly,
      mat: 'wood',
      at: [Math.round(label[0]), Math.round(label[1])],
      counted: true,
      auto: true
    })
  }

  const reconciled = reconcile(prevRooms, prevStates, generated)
  // Preserve manually authored rooms that the detector did not produce.
  const known = new Set(reconciled.rooms.map((r) => r.id))
  for (const r of prevRooms){
    if (r.auto === true || known.has(r.id)) continue
    reconciled.rooms.push(r)
    reconciled.states[r.id] = prevStates[r.id] ?? { name: r.name, mat: r.mat }
  }
  return reconciled
}

export function rebuildRoomOutlines(shell: ShellDoc, states: Record<string,RoomState>): RoomGenResult {
  const result = generateRooms(shell,shell.rooms,states)
  shell.rooms = result.rooms
  shell.roomGeometryVersion = ROOM_GEOMETRY_VERSION
  return result
}

export function refreshSavedRoomOutlines(project: ProjectDoc){
  for (const level of project.levels){
    if ((level.shell.roomGeometryVersion ?? 0) >= ROOM_GEOMETRY_VERSION || !level.shell.rooms.some(r => r.auto)) continue
    level.plan.rooms = rebuildRoomOutlines(level.shell,level.plan.rooms).states
  }
}

interface Edge { x1: number; y1: number; x2: number; y2: number; used: boolean }

function traceComponent(comp: Set<number>, gw: number, gh: number, minX: number, minY: number, cell: number): [number, number][] | null {
  const edges: Edge[] = []
  const byStart = new Map<string, Edge[]>()
  const key = (x: number, y: number) => x + ',' + y
  const add = (x1: number, y1: number, x2: number, y2: number) => {
    const e: Edge = { x1, y1, x2, y2, used: false }
    edges.push(e)
    const k = key(x1, y1)
    const list = byStart.get(k) ?? []
    list.push(e)
    byStart.set(k, list)
  }
  for (const i of comp){
    const x = i % gw, y = (i - x) / gw
    const n = (xx: number, yy: number) => xx >= 0 && yy >= 0 && xx < gw && yy < gh && comp.has(yy * gw + xx)
    if (!n(x, y - 1)) add(x, y, x + 1, y)
    if (!n(x + 1, y)) add(x + 1, y, x + 1, y + 1)
    if (!n(x, y + 1)) add(x + 1, y + 1, x, y + 1)
    if (!n(x - 1, y)) add(x, y + 1, x, y)
  }
  let best: [number, number][] | null = null
  let bestArea = 0
  for (const first of edges){
    if (first.used) continue
    const loop: [number, number][] = []
    let cur: Edge | undefined = first
    let guard = 0
    while (cur && !cur.used && guard++ < edges.length + 4){
      cur.used = true
      loop.push([cur.x1, cur.y1])
      if (cur.x2 === first.x1 && cur.y2 === first.y1) break
      const list: Edge[] = byStart.get(key(cur.x2, cur.y2)) ?? []
      cur = list.find((e: Edge) => !e.used)
    }
    if (loop.length < 4) continue
    const mm = simplifyRing(loop.map(([x, y]) => [minX + x * cell, minY + y * cell] as [number, number]), cell * 1.4)
    const a = polygonArea(mm)
    if (a > bestArea){ bestArea = a; best = mm }
  }
  return best
}

function simplifyRing(points: [number, number][], eps: number): [number, number][] {
  const dedup: [number, number][] = []
  for (const p of points){
    const last = dedup[dedup.length - 1]
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-6) dedup.push(p)
  }
  if (dedup.length > 1 && Math.hypot(dedup[0][0] - dedup[dedup.length - 1][0], dedup[0][1] - dedup[dedup.length - 1][1]) < 1e-6) dedup.pop()
  if (dedup.length < 4) return dedup
  // rotate the ring to its farthest point so RDP can operate on two open chains
  let far = 0, fd = -1
  for (let i = 1; i < dedup.length; i++){
    const d = Math.hypot(dedup[i][0] - dedup[0][0], dedup[i][1] - dedup[0][1])
    if (d > fd){ fd = d; far = i }
  }
  const a = rdp(dedup.slice(0, far + 1), eps)
  const b = rdp([...dedup.slice(far), dedup[0]], eps)
  const out = a.concat(b.slice(1, -1))
  return out.length >= 3 ? out : dedup
}

function rdp(points: [number, number][], eps: number): [number, number][] {
  if (points.length <= 2) return points
  const [a, b] = [points[0], points[points.length - 1]]
  let maxD = -1, idx = 0
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1
  for (let i = 1; i < points.length - 1; i++){
    const d = Math.abs(dy * (points[i][0] - a[0]) - dx * (points[i][1] - a[1])) / len
    if (d > maxD){ maxD = d; idx = i }
  }
  if (maxD <= eps) return [a, b]
  return rdp(points.slice(0, idx + 1), eps).slice(0, -1).concat(rdp(points.slice(idx), eps))
}

function labelPoint(comp: Set<number>, gw: number, gh: number, minX: number, minY: number, cell: number, poly: [number, number][]): [number, number] {
  const centroid = polygonCentroid(poly)
  if (pointInPolygon(centroid, poly)) return centroid
  // Distance transform inside the component; pick the cell farthest from the boundary.
  const dist = new Map<number, number>()
  const q: number[] = []
  const inside = (i: number) => comp.has(i)
  for (const i of comp){
    const x = i % gw, y = (i - x) / gw
    const boundary = !inside(i - 1) || !inside(i + 1) || !inside(i - gw) || !inside(i + gw) ||
      x === 0 || y === 0 || x === gw - 1 || y === gh - 1
    if (boundary){ dist.set(i, 0); q.push(i) }
  }
  for (let qi = 0; qi < q.length; qi++){
    const i = q[qi], d = dist.get(i) ?? 0
    for (const n of [i - 1, i + 1, i - gw, i + gw]){
      if (!inside(n) || dist.has(n)) continue
      dist.set(n, d + 1)
      q.push(n)
    }
  }
  let best: [number, number] = centroid, bestD = -1
  for (const [i, d] of dist){
    if (d <= bestD) continue
    const x = i % gw, y = (i - x) / gw
    const p: [number, number] = [minX + (x + .5) * cell, minY + (y + .5) * cell]
    if (pointInPolygon(p, poly)){ bestD = d; best = p }
  }
  return best
}

function reconcile(prevRooms: RoomDef[], prevStates: Record<string, RoomState>, generated: RoomDef[]): RoomGenResult {
  const used = new Set<string>()
  const pairs: { gi: number; pi: number; iou: number }[] = []
  generated.forEach((g, gi) => {
    prevRooms.forEach((p, pi) => {
      const iou = iouPoly(g.poly, p.poly)
      if (iou > 0.2) pairs.push({ gi, pi, iou })
    })
  })
  pairs.sort((a, b) => b.iou - a.iou)
  const match = new Map<number, RoomDef>()
  for (const p of pairs){
    if (match.has(p.gi) || used.has(prevRooms[p.pi].id)) continue
    if (p.iou >= 0.5 || p.iou >= 0.3){ match.set(p.gi, prevRooms[p.pi]); used.add(prevRooms[p.pi].id) }
  }
  const states: Record<string, RoomState> = {}
  const ids = new Set(prevRooms.map((r) => r.id))
  let n = 1
  generated.forEach((g, gi) => {
    const old = match.get(gi)
    if (old){
      g.id = old.id
      g.name = prevStates[old.id]?.name ?? old.name
      g.mat = prevStates[old.id]?.mat ?? old.mat
    } else {
      while (ids.has('r-' + n)) n++
      g.id = 'r-' + n++
      g.name = `房间 ${gi + 1}`
      g.mat = 'wood'
    }
    ids.add(g.id)
    states[g.id] = { name: g.name, mat: g.mat }
  })
  return { rooms: generated, states }
}

function iouPoly(a: [number, number][], b: [number, number][]): number {
  const ax0 = Math.min(...a.map((p) => p[0])), ax1 = Math.max(...a.map((p) => p[0]))
  const ay0 = Math.min(...a.map((p) => p[1])), ay1 = Math.max(...a.map((p) => p[1]))
  const bx0 = Math.min(...b.map((p) => p[0])), bx1 = Math.max(...b.map((p) => p[0]))
  const by0 = Math.min(...b.map((p) => p[1])), by1 = Math.max(...b.map((p) => p[1]))
  const x0 = Math.max(ax0, bx0), x1 = Math.min(ax1, bx1), y0 = Math.max(ay0, by0), y1 = Math.min(ay1, by1)
  if (x1 <= x0 || y1 <= y0) return 0
  const steps = 24
  let inter = 0, uni = 0
  for (let i = 0; i < steps; i++) for (let j = 0; j < steps; j++){
    const p: [number, number] = [x0 + (x1 - x0) * (i + .5) / steps, y0 + (y1 - y0) * (j + .5) / steps]
    const ia = pointInPolygon(p, a), ib = pointInPolygon(p, b)
    if (ia && ib) inter++
    if (ia || ib) uni++
  }
  return uni ? inter / uni : 0
}

export function roomBounds(shell: ShellDoc): Bounds {
  const pts: [number, number][] = []
  for (const w of shell.walls) for (const p of sampleWallPoints(w, 50)) pts.push(p)
  if (!pts.length) return { ...shell.bounds }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  const x = Math.min(...xs) - 1500, y = Math.min(...ys) - 1500
  return { x, y, w: Math.max(...xs) + 1500 - x, h: Math.max(...ys) + 1500 - y }
}

export { MIN_ROOM_MM2 }

export function isRoomName(s: string){ return /^房间 \d+$/.test(s) }
