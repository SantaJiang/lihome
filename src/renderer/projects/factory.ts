import {
  DEFAULT_STOREY_HEIGHT,
  PROJECT_FORMAT,
  PROJECT_VERSION,
  emptyShell,
  validateProjectPayload,
  type Level,
  type ProjectDoc,
  type ProjectFile,
  type ProjectMeta,
  type ProjectPayload
} from '../../shared/project'
import { DEMO_ROOM_DEFS } from '../core/data'
import { defaultState, emptyState, fixState } from '../core/defaults'
import { effectiveFloorHoles } from '../core/levels'
import { DEMO_PROJECT, DEMO_SHELL } from '../core/shell'

function levelId(): string {
  const c = globalThis.crypto as Crypto | undefined
  const r = c?.randomUUID ? c.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)
  return 'L-' + r
}

function placeholderMeta(name: string): ProjectMeta {
  const now = Date.now()
  return { id: 'new-project', name, createdAt: now, updatedAt: now, levels: 1, area: 0, furnitureCount: 0 }
}

export function makeBlankProject(name: string): ProjectDoc {
  const id = levelId()
  const shell = emptyShell({ x: -4000, y: -3000, w: 8000, h: 6000 })
  const level: Level = {
    id,
    name: '1F',
    elevation: 0,
    storeyHeight: DEFAULT_STOREY_HEIGHT,
    shell,
    plan: emptyState([])
  }
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    meta: placeholderMeta(name),
    levels: [level],
    activeLevelId: id,
    worldOrigin: [0, 0]
  }
}

export function makeSampleProject(name: string): ProjectDoc {
  const level: Level = {
    id: levelId(),
    name: '1F',
    elevation: 0,
    storeyHeight: DEFAULT_STOREY_HEIGHT,
    shell: structuredClone(DEMO_SHELL),
    plan: defaultState()
  }
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    meta: placeholderMeta(name),
    levels: [level],
    activeLevelId: level.id,
    worldOrigin: [...DEMO_PROJECT.worldOrigin]
  }
}

export function payloadOf(doc: ProjectDoc): ProjectPayload {
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    levels: structuredClone(doc.levels),
    activeLevelId: doc.activeLevelId,
    worldOrigin: [...doc.worldOrigin]
  }
}

export function projectFileOf(doc: ProjectDoc, scope: 'all' | 'floor' = 'all'): ProjectFile {
  const level = doc.levels.find((l) => l.id === doc.activeLevelId) ?? doc.levels[0]
  const flat = structuredClone(level.plan)
  const levels = scope === 'floor' ? [structuredClone(level)] : structuredClone(doc.levels)
  if (scope === 'floor'){
    levels[0].elevation = 0
    // Keep the slab openings made by stairs on the omitted floor below.
    levels[0].shell.floorHoles = structuredClone(effectiveFloorHoles(doc,level.id))
  }
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    name: scope === 'floor' ? `${doc.meta.name} - ${level.name}` : doc.meta.name,
    levels,
    activeLevelId: level.id,
    worldOrigin: [...doc.worldOrigin],
    ...flat
  }
}

export function withMeta(doc: ProjectDoc, meta: ProjectMeta): ProjectDoc {
  return { ...doc, meta }
}

function legacyDoc(name: string, plan: any): ProjectDoc {
  const level: Level = {
    id: levelId(),
    name: '1F',
    elevation: 0,
    storeyHeight: 2800,
    shell: structuredClone(DEMO_SHELL),
    plan: fixState(plan, DEMO_ROOM_DEFS)
  }
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    meta: placeholderMeta(name),
    levels: [level],
    activeLevelId: level.id,
    worldOrigin: [...DEMO_PROJECT.worldOrigin]
  }
}

function preferredName(raw: { name?: unknown }, fallback: string): string {
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 80) : ''
  return name || fallback
}

/**
 * Import All keeps every floor. Import Floor Plan keeps the file's active floor.
 * A multi-floor file imported as one floor is named after that floor; a file that
 * is already a single floor keeps its stored name.
 */
export function importedProject(doc: ProjectDoc, scope: 'all' | 'floor'): ProjectDoc {
  if (scope !== 'floor') return doc
  const multiple = doc.levels.length > 1
  const floor = projectFileOf(doc, 'floor')
  return {
    ...doc,
    meta: multiple ? { ...doc.meta, name: floor.name } : doc.meta,
    levels: floor.levels,
    activeLevelId: floor.activeLevelId
  }
}

/** Accept v3 project files, v2 single-level files and legacy raw PlanState JSON. */
export function docFromImport(text: string, name: string): { doc?: ProjectDoc; error?: string } {
  let raw: any
  try { raw = JSON.parse(text) } catch { return { error: 'Invalid JSON' } }
  if (!raw || typeof raw !== 'object') return { error: 'Invalid project' }
  const projectName = preferredName(raw, name)

  if (raw.format === PROJECT_FORMAT && Array.isArray(raw.levels)) {
    const payload: ProjectPayload = {
      format: PROJECT_FORMAT,
      version: PROJECT_VERSION,
      levels: raw.levels,
      activeLevelId: raw.activeLevelId,
      worldOrigin: raw.worldOrigin
    }
    const err = validateProjectPayload(payload)
    if (err) return { error: err }
    if (!payload.levels.some((l) => l.id === payload.activeLevelId)) {
      payload.activeLevelId = payload.levels[0].id
    }
    return {
      doc: {
        format: PROJECT_FORMAT,
        version: PROJECT_VERSION,
        meta: placeholderMeta(projectName),
        levels: payload.levels,
        activeLevelId: payload.activeLevelId,
        worldOrigin: payload.worldOrigin
      }
    }
  }

  // v2 project file: { plan, shell } or flat legacy PlanState.
  if (raw.plan && raw.shell && Array.isArray(raw.levels) === false) {
    const level: Level = {
      id: levelId(),
      name: '1F',
      elevation: 0,
      storeyHeight: 2800,
      shell: raw.shell,
      plan: fixState(raw.plan, raw.shell.rooms)
    }
    return {
      doc: {
        format: PROJECT_FORMAT,
        version: PROJECT_VERSION,
        meta: placeholderMeta(projectName),
        levels: [level],
        activeLevelId: level.id,
        worldOrigin: [6000, 5300]
      }
    }
  }

  if (Array.isArray(raw.furniture)) return { doc: legacyDoc(projectName, raw) }
  return { error: 'Unsupported file format' }
}