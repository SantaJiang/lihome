import { stairTypes } from './catalog'
import { emptyPlan, type Bounds, type Level, type ProjectDoc, type Rect, type ShellDoc } from '../../shared/project'
import { DEFAULT_STOREY_HEIGHT, emptyShell } from '../../shared/project'
import { DEMO_ORIGIN } from './env'
import { uid } from './data'

function id(): string {
  const c = globalThis.crypto as Crypto | undefined
  const r = c?.randomUUID ? c.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)
  return 'L-' + r
}

export function makeLevel(name: string, shell: ShellDoc, plan = emptyPlan(), elevation = 0, storeyHeight = DEFAULT_STOREY_HEIGHT): Level {
  return { id: id(), name, elevation, storeyHeight, shell, plan }
}

export function blankLevel(project: ProjectDoc): Level {
  const base = project.levels.find((l) => l.id === project.activeLevelId) ?? project.levels[0]
  const bounds: Bounds = base ? { ...base.shell.bounds } : { x: -4000, y: -3000, w: 8000, h: 6000 }
  return makeLevel('', emptyShell(bounds))
}

export function duplicateLevel(level: Level): Level {
  const shell = structuredClone(level.shell)
  const plan = structuredClone(level.plan)
  // Furniture ids must stay unique across levels for 3D picking.
  const ids = new Map(plan.furniture.map(f => [f.id, uid()]))
  for (const f of plan.furniture){
    f.id = ids.get(f.id)!
    if (f.placement?.kind === 'surface'){
      const hostId = ids.get(f.placement.hostId)
      f.placement = hostId ? { ...f.placement, hostId } : { kind:'pending' }
    }
  }
  return makeLevel(level.name + ' 副本', shell, plan, level.elevation, level.storeyHeight)
}

export function addLevel(project: ProjectDoc, mode: 'blank' | 'duplicate'): Level {
  const current = project.levels.find((l) => l.id === project.activeLevelId) ?? project.levels[0]
  const level = mode === 'duplicate' ? duplicateLevel(current) : blankLevel(project)
  const index = project.levels.findIndex((l) => l.id === current.id)
  project.levels.splice(index + 1, 0, level)
  // Name new floors by their position (2F, 3F…); users can rename later.
  level.name = `${index + 2}F`
  recomputeElevations(project)
  recomputeWorldOrigin(project)
  project.activeLevelId = level.id
  return level
}

export function removeLevel(project: ProjectDoc, levelId: string): boolean {
  if (project.levels.length <= 1) return false
  const i = project.levels.findIndex((l) => l.id === levelId)
  if (i < 0) return false
  project.levels.splice(i, 1)
  if (project.activeLevelId === levelId) {
    project.activeLevelId = project.levels[Math.max(0, i - 1)].id
  }
  recomputeElevations(project)
  recomputeWorldOrigin(project)
  return true
}

export function recomputeElevations(project: ProjectDoc){
  let y = 0
  for (const l of project.levels){
    l.elevation = y
    y += Math.max(1000, l.storeyHeight)
  }
}

export function levelBounds(level: Level): Bounds {
  return level.shell.bounds
}

export function unionBounds(levels: Level[]): Bounds {
  if (!levels.length) return { x: -4000, y: -3000, w: 8000, h: 6000 }
  const x0 = Math.min(...levels.map((l) => l.shell.bounds.x))
  const y0 = Math.min(...levels.map((l) => l.shell.bounds.y))
  const x1 = Math.max(...levels.map((l) => l.shell.bounds.x + l.shell.bounds.w))
  const y1 = Math.max(...levels.map((l) => l.shell.bounds.y + l.shell.bounds.h))
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/**
 * Effective floor openings for a level: its manually authored holes plus the
 * footprints of staircases on the floor immediately below.
 */
export function effectiveFloorHoles(project: ProjectDoc, levelId: string): { id: string; rect: Rect }[] {
  const idx = project.levels.findIndex((l) => l.id === levelId)
  if (idx < 0) return []
  const level = project.levels[idx]
  const holes = level.shell.floorHoles.map((h) => ({ id: h.id, rect: h.rect }))
  const belowLevel = idx > 0 ? project.levels[idx - 1] : null
  if (belowLevel){
    for (const f of belowLevel.plan.furniture){
      if (!stairTypes.has(f.type)) continue
      const a = f.rot * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a)
      const hw = f.w / 2, hd = f.d / 2
      const pts = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, y]) => [
        f.cx + x * cos - y * sin,
        f.cy + x * sin + y * cos
      ])
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
      holes.push({
        id: 'stair-' + f.id,
        rect: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
      })
    }
  }
  return holes
}

export function recomputeWorldOrigin(project: ProjectDoc){
  if (project.levels.length === 1 && project.levels[0].shell.template === 'demo'){
    project.worldOrigin = [...DEMO_ORIGIN]
    return
  }
  const b = unionBounds(project.levels)
  project.worldOrigin = [
    Math.round(b.x + b.w / 2),
    Math.round(b.y + b.h / 2)
  ]
}

