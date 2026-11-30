/**
 * Core document types shared by the Electron main process and the renderer.
 * This module must stay free of DOM / Electron / renderer imports so that both
 * sides can validate the same project files.
 */

import { ASSET_REF } from './assets'

export type WallKind = 'b' | 'e' | 'n' | 'low'
export type WallEnd = 'a' | 'b'
export type Rect = [number, number, number, number]
export type Point = [number, number]

export interface RoomDef {
  id: string
  name: string
  poly: [number, number][]
  mat: string
  at?: [number, number]
  counted?: boolean
  /** true when produced by the automatic room detector (custom shells). */
  auto?: boolean
}

export interface RoomState {
  name: string
  mat: string
}

export type FurniturePlacement =
  | { kind: 'pending' }
  | { kind: 'surface'; hostId: string; x: number; y: number; rot: number }
  | { kind: 'wall'; wallId: string; side: 1 | -1; t: number; bottom: number }
  | { kind: 'ceiling' }
  | { kind: 'recess'; wallId: string; side: 1 | -1; t: number; bottom: number }

export interface Furniture {
  id: string
  type: string
  /** Immutable revision from an externally installed asset pack. */
  assetRef?: string
  name: string
  cx: number
  cy: number
  w: number
  d: number
  /**
   * Optional vertical size in mm. Worktops store the surface height;
   * every other item stores its model height. Omitted means the catalog size.
   */
  height?: number
  /** Optional vertical offset in mm from the item's normal support. Appliances only. */
  floorClearance?: number
  /** Reflect the furniture model across its local left–right axis. */
  mirrored?: boolean
  rot: number
  color: string
  placement?: FurniturePlacement
}

export interface MeasurePoint {
  x: number
  y: number
}

export interface Measure {
  a: MeasurePoint
  b: MeasurePoint
}

/** The per-floor design state. Shape intentionally unchanged from v1. */
export interface PlanState {
  furniture: Furniture[]
  rooms: Record<string, RoomState>
  demolished: string[]
  measures: Measure[]
}

export interface Bounds {
  x: number
  y: number
  w: number
  h: number
}

/** A structural wall centreline. Straight (including diagonal) when arcSagitta is 0/absent. */
export interface WallSeg {
  id: string
  a: Point
  b: Point
  /** Endpoints that move independently even when their coordinates coincide. */
  detachedEnds?: WallEnd[]
  /** Signed circular-arc sagitta in mm; 0/absent = straight. */
  arcSagitta?: number
  /** mm */
  thickness: number
  /** mm; typically the floor storey height. */
  height: number
  kind: WallKind
}

export type OpeningKind = 'door' | 'window' | 'slide' | 'passage'

export interface Opening {
  id: string
  wallId: string
  /** Centre position along the host wall, 0..1. */
  t: number
  /** Width in mm along the wall. */
  width: number
  kind: OpeningKind
  /** Window sill height in mm. */
  sill?: number
  /** Opening head height in mm. */
  head?: number
  entry?: boolean
  /** Passage extends to the top of its host wall. */
  fullHeight?: boolean
  /** Door leaf. false = door-sized opening without a leaf (doorway). */
  leaf?: boolean
  hinge?: 'start' | 'end'
  swing?: 1 | -1
}

export interface FloorHole {
  id: string
  rect: Rect
}

export interface ExtraLintel {
  rect: Rect
  head: number
}

export interface ShellDoc {
  template: 'demo' | 'custom'
  /** true once a demo shell has been converted to the editable model. */
  edited: boolean
  walls: WallSeg[]
  openings: Opening[]
  rooms: RoomDef[]
  /** Geometry version of saved automatically detected room outlines. */
  roomGeometryVersion?: number
  bounds: Bounds
  floorHoles: FloorHole[]
  /** Demo bay-window lintels only. */
  extraLintels?: ExtraLintel[]
  nextId: number
}

export interface Level {
  id: string
  name: string
  /** Floor-top elevation in mm. */
  elevation: number
  /** Storey height in mm. */
  storeyHeight: number
  shell: ShellDoc
  plan: PlanState
}

export interface ProjectMeta {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  levels: number
  area: number
  furnitureCount: number
  thumbUpdatedAt?: number
}

export interface ProjectDoc {
  format: 'floorcraft-project'
  version: 3
  meta: ProjectMeta
  levels: Level[]
  activeLevelId: string
  /** Shared 3D world origin (mm) so all floors align. */
  worldOrigin: [number, number]
}

/** On-disk project payload (meta lives in a separate meta.json). */
export interface ProjectPayload {
  format: 'floorcraft-project'
  version: 3
  levels: Level[]
  activeLevelId: string
  worldOrigin: [number, number]
}

/** Portable export format. Top-level plan fields mirror the active level. */
export type ProjectFile = PlanState & {
  format: 'floorcraft-project'
  version: 3
  name: string
  levels: Level[]
  activeLevelId: string
  worldOrigin: [number, number]
}

export const PROJECT_FORMAT = 'floorcraft-project'
export const PROJECT_VERSION = 3
export const DEFAULT_STOREY_HEIGHT = 3000
export const PROJECT_ID_RE = /^[A-Za-z0-9_-]{8,64}$/
export const MAX_LEVELS = 50
export const MAX_WALLS = 4000
export const MAX_OPENINGS = 4000
export const MAX_ROOMS = 1000
export const MAX_FURNITURE = 10000

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isPoint = (v: unknown): v is Point =>
  Array.isArray(v) && v.length === 2 && isFiniteNumber(v[0]) && isFiniteNumber(v[1])
const isRect = (v: unknown): v is Rect =>
  Array.isArray(v) && v.length === 4 && v.every(isFiniteNumber)

export function emptyPlan(): PlanState {
  return { furniture: [], rooms: {}, demolished: [], measures: [] }
}

export function emptyShell(bounds: Bounds = { x: -4000, y: -3000, w: 8000, h: 6000 }): ShellDoc {
  return {
    template: 'custom',
    edited: true,
    walls: [],
    openings: [],
    rooms: [],
    bounds,
    floorHoles: [],
    nextId: 1
  }
}

/** Minimal structural validation used by the storage layer and import path. */
export function validateProjectPayload(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return 'Project payload is not an object'
  const p = raw as Partial<ProjectPayload>
  if (p.format !== PROJECT_FORMAT) return 'Unknown project format'
  if (p.version !== PROJECT_VERSION) return `Unsupported project version: ${String(p.version)}`
  if (!Array.isArray(p.levels) || p.levels.length < 1) return 'Project has no levels'
  if (p.levels.length > MAX_LEVELS) return 'Too many levels'
  if (typeof p.activeLevelId !== 'string') return 'Missing active level id'
  if (!p.levels.some((l) => l?.id === p.activeLevelId)) return 'Active level not found'
  if (!isPoint(p.worldOrigin)) return 'Invalid world origin'
  for (const l of p.levels) {
    if (!l || typeof l !== 'object') return 'Invalid level'
    if (typeof l.id !== 'string' || !l.id) return 'Invalid level id'
    if (!isFiniteNumber(l.elevation) || !isFiniteNumber(l.storeyHeight)) return 'Invalid level height'
    if (!l.shell || typeof l.shell !== 'object') return 'Missing level shell'
    if (!l.plan || typeof l.plan !== 'object' || !Array.isArray(l.plan.furniture)) {
      return 'Invalid level plan'
    }
    if (!Array.isArray(l.shell.walls) || l.shell.walls.length > MAX_WALLS) return 'Invalid walls'
    if (!Array.isArray(l.shell.openings) || l.shell.openings.length > MAX_OPENINGS) {
      return 'Invalid openings'
    }
    if (!Array.isArray(l.shell.rooms) || l.shell.rooms.length > MAX_ROOMS) return 'Invalid rooms'
    if (l.plan.furniture.length > MAX_FURNITURE) return 'Too much furniture'
    if (l.plan.furniture.some(item => item?.assetRef !== undefined &&
      (typeof item.assetRef !== 'string' || !ASSET_REF.test(item.assetRef)))) return 'Invalid asset reference'
    const b = l.shell.bounds
    if (!b || !isRect([b.x, b.y, b.w, b.h])) return 'Invalid shell bounds'
  }
  return null
}

/** Validate a project id used as a directory name. */
export function validProjectId(id: unknown): id is string {
  return typeof id === 'string' && PROJECT_ID_RE.test(id)
}

export function polygonAreaM2(poly: [number, number][]): number {
  if (!Array.isArray(poly) || poly.length < 3) return 0
  let sum = 0
  for (let i = 0; i < poly.length; i++){
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    if (!isPoint(p) || !isPoint(q)) return 0
    sum += p[0] * q[1] - q[0] * p[1]
  }
  return Math.abs(sum) / 2 / 1e6
}

export function projectStats(levels: Level[]){
  let area = 0
  let furnitureCount = 0
  for (const l of levels){
    furnitureCount += l.plan.furniture.length
    for (const r of l.shell.rooms){
      if (r.counted === false) continue
      area += polygonAreaM2(r.poly)
    }
  }
  return { levels: levels.length, area: Math.round(area * 100) / 100, furnitureCount }
}
