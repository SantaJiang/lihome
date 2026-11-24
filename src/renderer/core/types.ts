export type WallKind = 'b' | 'e' | 'n' | 'low'
export type Wall = [number, number, number, number, WallKind]
export type Rect = [number, number, number, number]
export type Point = [number, number]

export interface Door {
  name: string
  rect: Rect
  h: [number, number]
  c: [number, number]
  o: [number, number]
  len: number
  entry?: boolean
}

export interface Slide {
  rect: Rect
  v: boolean
}

export interface RoomDef {
  id: string
  name: string
  poly: [number, number][]
  mat: string
  at?: [number, number]
  counted?: boolean
}

export interface MatDef {
  name: string
  price: number
  sw: string
}

export type LibItem = [string, string, number, number, string]

export interface LibCategory {
  cat: string
  items: LibItem[]
}

export interface RoomState {
  name: string
  mat: string
}

export interface Furniture {
  id: string
  type: string
  name: string
  cx: number
  cy: number
  w: number
  d: number
  rot: number
  color: string
}

export interface MeasurePoint {
  x: number
  y: number
}

export interface Measure {
  a: MeasurePoint
  b: MeasurePoint
}

export interface PlanState {
  furniture: Furniture[]
  rooms: Record<string, RoomState>
  demolished: string[]
  measures: Measure[]
}

export type Tool = 'select' | 'measure' | 'demolish'
export type LayerKey = 'dims' | 'labels' | 'furn' | 'grid' | 'bearing' | 'wallSnap'

export interface Layers {
  dims: boolean
  labels: boolean
  furn: boolean
  grid: boolean
  bearing: boolean
  wallSnap: boolean
}

export type Selection = { kind: 'furn' | 'room'; id: string } | null

export interface UIState {
  tool: Tool
  sel: Selection
  mA: MeasurePoint | null
  mCur: MeasurePoint | null
  layers: Layers
}

export interface ViewState {
  x0: number
  y0: number
  s: number
}

export interface GroundPoint {
  x: number
  y: number
  s: number
}

export interface View3DAPI {
  enter(): Promise<void>
  exit(): Promise<void>
  relang(): void
  sync(force?: boolean): void
  shot(): void
  groundAt(x: number, y: number): GroundPoint | null
  flyToRoom(id: string): void
  walking(): boolean
}

export type MenuAction =
  | 'file.open'
  | 'file.save'
  | 'file.exportPng'
  | 'file.reset'
  | 'edit.undo'
  | 'edit.redo'
  | 'edit.duplicate'
  | 'edit.delete'
  | 'view.toggle2d3d'
  | 'view.iso'
  | 'view.top'
  | 'view.fit'
  | 'view.zoomIn'
  | 'view.zoomOut'
  | 'view.ratio60'
  | 'view.ratio100'
  | 'view.toggleLib'
  | 'view.togglePanel'
  | 'view.fullscreen'
  | 'tool.select'
  | 'tool.measure'
  | 'tool.demolish'
  | 'mode.orbit'
  | 'mode.walk'
  | 'lang.zh'
  | 'lang.zht'
  | 'lang.en'

export type SaveKind = 'json' | 'png'