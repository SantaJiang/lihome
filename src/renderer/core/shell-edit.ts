import { DEFAULT_STOREY_HEIGHT } from '../../shared/project'
import type {
  Opening,
  OpeningKind,
  Point,
  ShellDoc,
  WallEnd,
  WallKind,
  WallSeg
} from '../../shared/project'
import { dist, isWallEndDetached, openingRange, openingsByWall, pointAt, projectToWall, wallEnds, wallJointEnds, wallLength } from './wall-geometry'

const MIN_WALL = 100
const MIN_OPENING = 300
const PIER = 50

export interface AddWallOptions {
  arcSagitta?: number
  thickness?: number
  height?: number
  kind?: WallKind
}

function nextId(shell: ShellDoc, prefix: string): string {
  const n = shell.nextId++
  return `${prefix}-${n.toString(36)}`
}

export function addWall(shell: ShellDoc, a: Point, b: Point, opts: AddWallOptions = {}): WallSeg | null {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (len < MIN_WALL) return null
  const wall: WallSeg = {
    id: nextId(shell, 'w'),
    a: [Math.round(a[0]), Math.round(a[1])],
    b: [Math.round(b[0]), Math.round(b[1])],
    arcSagitta: Math.abs(opts.arcSagitta ?? 0) < 5 ? undefined : (opts.arcSagitta as number),
    thickness: Math.max(10, opts.thickness ?? 120),
    height: Math.max(200, opts.height ?? DEFAULT_STOREY_HEIGHT),
    kind: opts.kind ?? 'n'
  }
  shell.walls.push(wall)
  shell.edited = true
  return wall
}

export function removeWall(shell: ShellDoc, id: string): boolean {
  const i = shell.walls.findIndex((w) => w.id === id)
  if (i < 0) return false
  shell.walls.splice(i, 1)
  shell.openings = shell.openings.filter((o) => o.wallId !== id)
  shell.edited = true
  return true
}

function openingOverlaps(shell: ShellDoc, wall: WallSeg, t0: number, t1: number, ignore?: string): boolean {
  return shell.openings.some(o => {
    if (o.wallId !== wall.id || o.id === ignore) return false
    const [start, end] = openingRange(wall, o)
    return t1 > start + 0.0005 && t0 < end - 0.0005
  })
}

/** Anchor both ends of a dragged opening to the original wall. */
export function openingFromDrag(shell: ShellDoc, wall: WallSeg, start: number, end: number) {
  const len = wallLength(wall)
  if (len < MIN_OPENING + PIER * 2) return { error:'wall-too-short' } as const
  const clamp = (t: number) => Math.max(PIER, Math.min(len-PIER, t*len)) / len
  const t0 = clamp(Math.min(start,end)), t1 = clamp(Math.max(start,end))
  const width = (t1-t0)*len
  const error = width < MIN_OPENING - .001 ? 'drag-too-short'
    : openingOverlaps(shell,wall,t0,t1) ? 'overlap' : undefined
  return { t0, t1, t:(t0+t1)/2, width, error }
}

export function placeOpening(shell: ShellDoc, wallId: string, kind: OpeningKind, t: number, width: number, opts: { entry?: boolean; leaf?: boolean; sill?: number; head?: number; fullHeight?: boolean } = {}): { opening?: Opening; error?: string } {
  const wall = shell.walls.find((x) => x.id === wallId)
  if (!wall) return { error: 'no-wall' }
  const len = wallLength(wall)
  if (len < MIN_OPENING + PIER * 2) return { error: 'wall-too-short' }
  const w = Math.max(MIN_OPENING, Math.min(width, len - PIER * 2))
  const half = w / 2 / len
  const tt = Math.max(half + PIER / len, Math.min(1 - half - PIER / len, t))
  if (!Number.isFinite(tt)) return { error: 'bad-position' }
  if (openingOverlaps(shell,wall,tt-half,tt+half)) return { error:'overlap' }
  const defaults = defaultsFor(kind)
  const fullHeight = kind === 'passage' && opts.fullHeight === true
  const head = fullHeight ? wall.height : Math.min(opts.head ?? defaults.head, wall.height - 20)
  let sill = opts.sill ?? defaults.sill
  if (sill !== undefined) sill = Math.max(0, Math.min(sill, head - 100))
  const opening: Opening = {
    id: nextId(shell, 'o'),
    wallId,
    t: tt,
    width: w,
    kind,
    ...(fullHeight ? { fullHeight:true } : sill !== undefined ? { sill } : {}),
    head,
    ...(opts.entry ? { entry: true } : {}),
    ...(kind === 'door' && opts.leaf === false ? { leaf: false } : {}),
    ...(kind === 'door' ? { hinge: 'start' as const, swing: 1 as const } : {})
  }
  if (opening.entry){
    for (const o of shell.openings) o.entry = false
  }
  shell.openings.push(opening)
  shell.edited = true
  return { opening }
}

function defaultsFor(kind: OpeningKind){
  switch (kind){
    case 'window': return { sill: 900, head: 2400 }
    case 'slide': return { sill: undefined, head: 2400 }
    case 'passage': return { sill: undefined, head: 2100 }
    default: return { sill: undefined, head: 2100 }
  }
}

/** Slide an opening along its host wall, keeping piers and avoiding other openings. */
export function moveOpeningTo(shell: ShellDoc, id: string, t: number): boolean {
  const o = shell.openings.find((x) => x.id === id)
  if (!o) return false
  const w = shell.walls.find((x) => x.id === o.wallId)
  if (!w) return false
  const len = wallLength(w)
  const half = o.width / 2 / len
  const tt = Math.max(half + PIER / len, Math.min(1 - half - PIER / len, t))
  const n0 = tt - half, n1 = tt + half
  for (const other of shell.openings){
    if (other.id === id || other.wallId !== o.wallId) continue
    const [a, b] = openingRange(w, other)
    if (n1 > a + 0.0005 && n0 < b - 0.0005) return false
  }
  o.t = tt
  shell.edited = true
  return true
}

export function setOpeningEndDistance(shell: ShellDoc, id: string, end: WallEnd, distance: number): boolean {
  const opening = shell.openings.find(o => o.id === id)
  const wall = opening && shell.walls.find(w => w.id === opening.wallId)
  if (!opening || !wall || !Number.isFinite(distance)) return false
  const length = wallLength(wall)
  if (distance < PIER || distance > length - opening.width - PIER) return false
  const offset = (distance + opening.width / 2) / length
  return moveOpeningTo(shell,id,end === 'a' ? offset : 1 - offset)
}

export function removeOpening(shell: ShellDoc, id: string): boolean {
  const n = shell.openings.length
  shell.openings = shell.openings.filter((o) => o.id !== id)
  shell.edited = true
  return shell.openings.length !== n
}

export function setOpeningWidth(shell: ShellDoc, id: string, width: number): boolean {
  const o = shell.openings.find((x) => x.id === id)
  if (!o) return false
  const wall = shell.walls.find((w) => w.id === o.wallId)
  if (!wall) return false
  const len = wallLength(wall)
  o.width = Math.max(MIN_OPENING, Math.min(Math.round(width), len - PIER * 2))
  const half = o.width / 2 / len
  o.t = Math.max(half + PIER / len, Math.min(1 - half - PIER / len, o.t))
  return true
}

export function setOpeningProps(shell: ShellDoc, id: string, patch: Partial<Opening>): boolean {
  const o = shell.openings.find((x) => x.id === id)
  if (!o) return false
  const wall = shell.walls.find((w) => w.id === o.wallId)
  if (!wall) return false
  Object.assign(o, patch)
  const maxHead = Math.max(300, wall.height - 20)
  if (o.kind === 'passage' && o.fullHeight){
    o.head = wall.height
    delete o.sill
    delete o.leaf
    delete o.hinge
    delete o.swing
    delete o.entry
  } else if (o.head !== undefined) o.head = Math.max(300, Math.min(o.head, maxHead))
  if (o.sill !== undefined){
    o.sill = Math.max(0, Math.min(o.sill, (o.head ?? maxHead) - 100))
  }
  if (o.entry){
    for (const x of shell.openings) if (x !== o) x.entry = false
  }
  return true
}

export function setWallHeight(shell: ShellDoc, id: string, height: number): boolean {
  const w = shell.walls.find((x) => x.id === id)
  if (!w) return false
  w.height = Math.max(200, Math.min(Math.round(height), 6000))
  for (const o of shell.openings.filter((x) => x.wallId === id)){
    o.head = o.kind === 'passage' && o.fullHeight ? w.height : Math.min(o.head ?? w.height, w.height - 20)
    if (o.sill !== undefined) o.sill = Math.min(o.sill, (o.head ?? w.height) - 100)
  }
  return true
}

export function setWallKind(shell: ShellDoc, id: string, kind: WallKind): boolean {
  const w = shell.walls.find((x) => x.id === id)
  if (!w) return false
  w.kind = kind
  return true
}

export function setWallProps(shell: ShellDoc, id: string, patch: Partial<WallSeg>): boolean {
  const w = shell.walls.find((x) => x.id === id)
  if (!w) return false
  if (patch.kind) w.kind = patch.kind
  if (patch.thickness) w.thickness = Math.max(10, patch.thickness)
  if (patch.height) setWallHeight(shell, id, patch.height)
  if (patch.arcSagitta !== undefined){
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1])
    const max = len * 1.5
    w.arcSagitta = Math.abs(patch.arcSagitta) < 5 ? undefined : Math.max(-max, Math.min(max, patch.arcSagitta))
  }
  return true
}

function translateEnds(ends: ReturnType<typeof wallJointEnds>, dx: number, dy: number) {
  for (const {wall,end} of ends){
    const [x,y] = wall[end]
    wall[end] = [Math.round(x + dx), Math.round(y + dy)]
  }
}

export function moveJoint(shell: ShellDoc, id: string, end: WallEnd, dx: number, dy: number): number {
  const wall = shell.walls.find(w => w.id === id)
  if (!wall) return 0
  const ends = wallJointEnds(shell.walls,wall,end)
  translateEnds(ends,dx,dy)
  return ends.length
}

export function detachWallEnd(shell: ShellDoc, id: string, end: WallEnd): boolean {
  const wall = shell.walls.find(w => w.id === id)
  if (!wall || wallJointEnds(shell.walls,wall,end).length < 2) return false
  wall.detachedEnds = wallEnds.filter(key => key === end || isWallEndDetached(wall,key))
  return true
}

export function wallEndpointsFit(shell: ShellDoc, wall: WallSeg): boolean {
  if (dist(wall.a,wall.b) < MIN_WALL) return false
  const len = wallLength(wall)
  const ranges = shell.openings.filter(o => o.wallId === wall.id)
    .map(o => [o.t * len - o.width / 2, o.t * len + o.width / 2])
    .sort((a,b) => a[0]-b[0])
  return !ranges.some(([start,finish],i) => start < -.001 || finish > len + .001 || (i > 0 && start < ranges[i-1][1] - .001))
}

export function bindWallEnds(shell: ShellDoc, id: string, end: WallEnd, targetId: string, targetEnd: WallEnd): boolean {
  const wall = shell.walls.find(w => w.id === id), target = shell.walls.find(w => w.id === targetId)
  if (!wall || !target || wall === target || wallJointEnds(shell.walls,wall,end).length > 1) return false
  const next = { ...wall, [end]:target[targetEnd] }
  if (!wallEndpointsFit(shell,next)) return false
  wall[end] = [...target[targetEnd]]
  for (const [segment,key] of [[wall,end],[target,targetEnd]] as const){
    const remaining = wallEnds.filter(other => other !== key && isWallEndDetached(segment,other))
    if (remaining.length) segment.detachedEnds = remaining
    else delete segment.detachedEnds
  }
  return true
}

/** Change a wall's chord length by moving its end joint (adjacent walls follow). */
export function setWallLength(shell: ShellDoc, id: string, length: number): boolean {
  const w = shell.walls.find((x) => x.id === id)
  if (!w) return false
  const next = Math.max(100, Math.round(length))
  const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1]
  const cur = Math.hypot(dx, dy)
  if (cur < 1) return false
  const oldB: Point = [...w.b]
  const nx = w.a[0] + dx / cur * next
  const ny = w.a[1] + dy / cur * next
  moveJoint(shell, id, 'b', nx - oldB[0], ny - oldB[1])
  clampOpenings(shell)
  return true
}

export function moveWall(shell: ShellDoc, id: string, dx: number, dy: number): boolean {
  const w = shell.walls.find((x) => x.id === id)
  if (!w) return false
  const ends = wallEnds.flatMap(end => wallJointEnds(shell.walls,w,end))
  translateEnds(ends,dx,dy)
  return true
}

export function wallsAt(shell: ShellDoc, at: Point, tol = 2): WallSeg[] {
  return shell.walls.filter((w) =>
    Math.hypot(w.a[0] - at[0], w.a[1] - at[1]) <= tol || Math.hypot(w.b[0] - at[0], w.b[1] - at[1]) <= tol)
}

export function openingAtPoint(shell: ShellDoc, p: Point, tol = 80): Opening | null {
  let best: { o: Opening; d: number } | null = null
  for (const o of shell.openings){
    const w = shell.walls.find((x) => x.id === o.wallId)
    if (!w) continue
    const [t0, t1] = openingRange(w, o)
    const tm = (t0 + t1) / 2
    const c = pointAt(w, tm)
    const d = Math.hypot(c[0] - p[0], c[1] - p[1])
    if (d < tol + o.width / 2 && (!best || d < best.d)) best = { o, d }
  }
  return best?.o ?? null
}

export function wallAtPoint(shell: ShellDoc, p: Point, tol = 220): { wall: WallSeg; t: number; dist: number } | null {
  let best: { wall: WallSeg; t: number; dist: number } | null = null
  for (const w of shell.walls){
    const hit = projectToWall(w, p)
    if (!best || hit.dist < best.dist) best = { wall: w, t: hit.t, dist: hit.dist }
  }
  if (!best) return null
  return best.dist <= tol + best.wall.thickness / 2 ? best : null
}

export function addFloorHole(shell: ShellDoc, rect: [number, number, number, number]){
  shell.floorHoles.push({ id: nextId(shell, 'h'), rect })
  shell.edited = true
}

export function removeFloorHole(shell: ShellDoc, id: string){
  shell.floorHoles = shell.floorHoles.filter((h) => h.id !== id)
}

export function clampOpenings(shell: ShellDoc){
  const openings = openingsByWall(shell.openings)
  for (const w of shell.walls){
    const hosted = openings.get(w.id)
    if (!hosted) continue
    const len = wallLength(w)
    for (const o of hosted){
      o.width = Math.max(MIN_OPENING, Math.min(o.width, Math.max(MIN_OPENING, len - PIER * 2)))
      const half = o.width / 2 / len
      o.t = Math.max(half, Math.min(1 - half, o.t))
      o.head = Math.min(o.head ?? w.height, Math.max(300, w.height - 20))
    }
  }
}
