import type { Level, ProjectDoc } from '../../shared/project'

/**
 * Stored on globalThis, not a module binding, so it survives any code-splitting
 * duplication between the start/gallery and editor chunks.
 */
const KEY = '__floorcraftBootProject'

interface BootState { project: ProjectDoc; level: Level }

/** Must run before `core/state` (and therefore `plan/app`) is imported. */
export function setBootProject(project: ProjectDoc, level?: Level){
  const lv = level ?? project.levels.find((l) => l.id === project.activeLevelId) ?? project.levels[0]
  ;(globalThis as any)[KEY] = { project, level: lv } satisfies BootState
}

export function takeBootProject(): BootState | null {
  const g = globalThis as any
  const v = g[KEY] as BootState | undefined
  delete g[KEY]
  return v ?? null
}

export function peekBootProject(): BootState | null {
  return ((globalThis as any)[KEY] as BootState | undefined) ?? null
}