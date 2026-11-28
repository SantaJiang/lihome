import type {
  ExtraLintel,
  Level,
  Opening,
  ProjectDoc,
  RoomDef,
  ShellDoc,
  WallKind,
  WallSeg
} from '../../shared/project'
import {
  DEMO_DOOR_DEFS,
  DEMO_ROOM_DEFS,
  DEMO_SLIDE_DEFS,
  DEMO_WALL_RECTS,
  DEMO_WINDOW_RECTS,
  resetDataViewsToDemo,
  setDataViews,
  type DataViews,
  type WinMeta
} from './data'
import { defaultState } from './defaults'
import { DEMO_BOUNDS, DEMO_ORIGIN, setBounds, setWorldOrigin } from './env'
import { openingGeometry, wallOutline } from './wall-geometry'

/** Legacy bay-window lintels, kept exclusively for the untouched demo shell. */
const DEMO_EXTRA_LINTELS: ExtraLintel[] = [
  { rect: [10270, 800, 10510, 2600], head: 2.4 },
  { rect: [10270, 4260, 10510, 5740], head: 2.4 }
]

export const DEMO_SHELL: ShellDoc = {
  template: 'demo',
  edited: false,
  walls: [],
  openings: [],
  rooms: DEMO_ROOM_DEFS,
  bounds: { ...DEMO_BOUNDS },
  floorHoles: [],
  extraLintels: DEMO_EXTRA_LINTELS,
  nextId: DEMO_WALL_RECTS.length
}

export const DEMO_PROJECT: ProjectDoc = {
  format: 'floorcraft-project',
  version: 3,
  meta: {
    id: 'demo-project',
    name: '示例户型',
    createdAt: 0,
    updatedAt: 0,
    levels: 1,
    area: 87.18,
    furnitureCount: 46
  },
  levels: [
    {
      id: 'L-demo',
      name: '1F',
      elevation: 0,
      storeyHeight: 2800,
      shell: DEMO_SHELL,
      plan: defaultState()
    }
  ],
  activeLevelId: 'L-demo',
  worldOrigin: [...DEMO_ORIGIN]
}

let currentProject: ProjectDoc = DEMO_PROJECT
let currentLevel: Level = DEMO_PROJECT.levels[0]

/**
 * Phase-3 placeholder: the editable renderers read ShellDoc directly for
 * angled/curved walls, windows and doors. Legacy adapters only need the demo
 * path today, so custom views expose walls + rooms and leave openings to the
 * shell-aware renderer.
 */
function bboxOf(poly: [number, number][]): [number, number, number, number] {
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

function deriveViews(shell: ShellDoc): DataViews {
  // Legacy adapters are only used by snapping/push-out for custom shells.
  // The custom 2D/3D renderers read ShellDoc directly.
  const walls = shell.walls.map((w) => [...bboxOf(wallOutline(w)), w.kind] as [number, number, number, number, WallKind])
  const winRects: [number, number, number, number][] = []
  const winIds: string[] = []
  const winMeta: WinMeta[] = []
  for (const o of shell.openings){
    if (o.kind !== 'window' && o.kind !== 'slide') continue
    const w = shell.walls.find((x) => x.id === o.wallId)
    if (!w) continue
    const g = openingGeometry(w, o)
    winRects.push(bboxOf([g.p0, g.p1]))
    winIds.push(o.id)
    winMeta.push({ id: o.id, sill: (o.sill ?? (o.kind === 'window' ? 900 : 0)) / 1000, head: (o.head ?? 2400) / 1000 })
  }
  return {
    walls,
    wallIds: shell.walls.map((w) => w.id),
    wins: winRects,
    winIds,
    winMeta,
    doors: [],
    slides: [],
    rooms: shell.rooms
  }
}

export function setProjectDoc(doc: ProjectDoc){
  currentProject = doc
  setWorldOrigin(doc.worldOrigin[0], doc.worldOrigin[1])
  const level = doc.levels.find((l) => l.id === doc.activeLevelId) ?? doc.levels[0]
  applyLevel(level)
}

export function applyLevel(level: Level){
  currentLevel = level
  if (level.shell.template === 'demo' && !level.shell.edited){
    resetDataViewsToDemo()
  } else {
    setDataViews(deriveViews(level.shell))
  }
  const b = level.shell.bounds
  setBounds(b && b.w > 0 && b.h > 0 ? b : DEMO_BOUNDS)
}

export function getProject(): ProjectDoc { return currentProject }
export function getLevels(): Level[] { return currentProject.levels }
export function getLevel(): Level { return currentLevel }

/** Kept for tests and the demo boot path. */
export function getDemoDataViews() {
  return {
    walls: DEMO_WALL_RECTS,
    doors: DEMO_DOOR_DEFS,
    slides: DEMO_SLIDE_DEFS,
    rooms: DEMO_ROOM_DEFS,
    wins: DEMO_WINDOW_RECTS
  }
}

/**
 * Convert the legacy axis-aligned demo rectangles into editable centreline
 * walls. Wall fragments separated by a legacy opening are merged into one
 * continuous wall and the gap becomes an Opening. A transform also keeps
 * isolated opening panels by creating a host wall for each.
 */
export function convertLegacyShell(storeyHeight = DEMO_PROJECT.levels[0].storeyHeight, options: {
  demolished?: readonly string[]
  preserveOpenings?: boolean
} = {}): ShellDoc {
  const walls: WallSeg[] = DEMO_WALL_RECTS.map((r, i) => {
    const [x0, y0, x1, y1, kind] = r
    const width = x1 - x0, height = y1 - y0
    return width >= height
      ? { id: 'w' + i, a: [x0, (y0 + y1) / 2] as [number, number], b: [x1, (y0 + y1) / 2] as [number, number], thickness: height, height: kind === 'low' ? 1000 : storeyHeight, kind }
      : { id: 'w' + i, a: [(x0 + x1) / 2, y0] as [number, number], b: [(x0 + x1) / 2, y1] as [number, number], thickness: width, height: kind === 'low' ? 1000 : storeyHeight, kind }
  }).filter(w => !options.demolished?.includes(w.id))
  const openings: Opening[] = []
  let next = 2000
  const oid = (prefix: string) => `${prefix}-${next++}`

  const addOpening = (rect: [number, number, number, number], kind: Opening['kind'], sill: number | undefined, head: number, legacy?: (typeof DEMO_DOOR_DEFS)[number]) => {
    const [x0, y0, x1, y1] = rect
    const horizontal = (x1 - x0) >= (y1 - y0)
    const center = horizontal ? (y0 + y1) / 2 : (x0 + x1) / 2
    const opStart = horizontal ? x0 : y0
    const opEnd = horizontal ? x1 : y1
    const thickness = horizontal ? (y1 - y0) : (x1 - x0)
    const door: Pick<Opening, 'hinge' | 'swing' | 'entry'> = legacy ? {
      hinge: (horizontal ? legacy.h[0] : legacy.h[1]) < (opStart+opEnd)/2 ? 'start' : 'end',
      swing: (horizontal ? legacy.o[1] : -legacy.o[0]) < 0 ? -1 : 1,
      ...(legacy.entry ? {entry:true} : {})
    } : {}
    const matches = (w: WallSeg) => {
      const h = Math.abs(w.a[1] - w.b[1]) < 1
      if (h !== horizontal) return false
      const wc = horizontal ? (w.a[1] + w.b[1]) / 2 : (w.a[0] + w.b[0]) / 2
      return Math.abs(wc - center) < 25 && Math.abs(w.thickness - thickness) < 25
    }
    const coords = (w: WallSeg) => horizontal ? [w.a[0], w.b[0]] : [w.a[1], w.b[1]]
    // Already covered by a merged wall?
    for (const w of walls){
      if (!matches(w)) continue
      const [c0, c1] = coords(w), lo = Math.min(c0, c1), hi = Math.max(c0, c1)
      if (opStart >= lo - 1 && opEnd <= hi + 1){
        const len = hi - lo || 1
        openings.push({
          id: oid('o'), wallId: w.id, kind, t: ((opStart + opEnd) / 2 - lo) / len, width: opEnd - opStart,
          ...(sill !== undefined ? { sill } : {}), head, ...door
        })
        return
      }
    }
    const chain = (at: number, dir: number) => {
      const out: WallSeg[] = []
      let cur = at
      for (let guard = 0; guard < 24; guard++){
        const found = walls.find((w) => {
          if (!matches(w) || out.includes(w)) return false
          const [c0, c1] = coords(w), lo = Math.min(c0, c1), hi = Math.max(c0, c1)
          return dir < 0 ? Math.abs(hi - cur) < 2 : Math.abs(lo - cur) < 2
        })
        if (!found) break
        out.push(found)
        const [c0, c1] = coords(found)
        cur = dir < 0 ? Math.min(c0, c1) : Math.max(c0, c1)
      }
      return { walls: out, end: cur }
    }
    const left = chain(opStart, -1), right = chain(opEnd, 1)
    if ((!left.walls.length || !right.walls.length) && !options.preserveOpenings) return
    const joined = new Map([...left.walls, ...right.walls].map(w => [w.id,w]))
    const lo = Math.min(left.end, opStart), hi = Math.max(right.end, opEnd)
    const seed = left.walls[0] ?? right.walls[0]
    const height = Math.max(seed?.height ?? storeyHeight, head + 100)
    const wallKind = seed?.kind ?? (kind === 'window' ? 'e' : 'n')
    const merged: WallSeg = horizontal
      ? { id: oid('w'), a: [lo, center], b: [hi, center], thickness, height, kind:wallKind }
      : { id: oid('w'), a: [center, lo], b: [center, hi], thickness, height, kind:wallKind }
    for (const opening of openings){
      const old = joined.get(opening.wallId)
      if (!old) continue
      const [start,end] = coords(old)
      opening.t = (start + (end-start)*opening.t - lo) / (hi-lo)
      opening.wallId = merged.id
    }
    for (let i = walls.length - 1; i >= 0; i--) if (joined.has(walls[i].id)) walls.splice(i, 1)
    walls.push(merged)
    openings.push({
      id: oid('o'), wallId: merged.id, kind, t: ((opStart + opEnd) / 2 - lo) / (hi - lo || 1), width: opEnd - opStart,
      ...(sill !== undefined ? { sill } : {}), head, ...door
    })
  }

  DEMO_WINDOW_RECTS.forEach((r, i) => addOpening(r, 'window', i === 0 ? 1400 : i >= 6 ? 450 : 900, 2400))
  DEMO_DOOR_DEFS.forEach((d) => addOpening(d.rect, 'door', undefined, 2100, d))
  DEMO_SLIDE_DEFS.forEach((s) => addOpening(s.rect, 'slide', undefined, 2400))

  return {
    template: 'custom',
    edited: true,
    walls,
    openings,
    rooms: DEMO_ROOM_DEFS,
    bounds: { ...DEMO_BOUNDS },
    floorHoles: [],
    nextId: next
  }
}

export function cloneShell(shell: ShellDoc): ShellDoc {
  return structuredClone(shell)
}

export function findRoomDef(shell: ShellDoc, id: string): RoomDef | undefined {
  return shell.rooms.find((r) => r.id === id)
}

export function openingById(shell: ShellDoc, id: string): Opening | undefined {
  return shell.openings.find((o) => o.id === id)
}

export function wallById(shell: ShellDoc, id: string): WallSeg | undefined {
  return shell.walls.find((w) => w.id === id)
}

export { DEMO_BOUNDS }
