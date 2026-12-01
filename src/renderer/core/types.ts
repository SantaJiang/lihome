import type {
  Furniture,
  MeasurePoint,
  Rect,
  WallKind
} from '../../shared/project'

export type {
  Furniture,
  Measure,
  MeasurePoint,
  PlanState,
  Point,
  Rect,
  RoomDef,
  RoomState,
  WallKind
} from '../../shared/project'

export type Wall = [number, number, number, number, WallKind]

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

export type Tool = 'select' | 'measure' | 'demolish' | 'wall' | 'opening' | 'hole' | 'room'
export type LayerKey = 'dims' | 'labels' | 'furn' | 'grid' | 'bearing' | 'wallSnap'

export interface Layers {
  dims: boolean
  labels: boolean
  furn: boolean
  grid: boolean
  bearing: boolean
  wallSnap: boolean
}

export type Selection =
  | { kind: 'furn' | 'room' | 'wall' | 'opening' | 'measure'; id: string }
  | null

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
  releaseScene(): void
  relang(): void
  sync(force?: boolean): void
  shot(): void
  groundAt(x: number, y: number): GroundPoint | null
  placementAt(f: Furniture, x: number, y: number, mode: 'wall' | 'surface' | 'ceiling' | 'recess'): {
    furniture: Furniture | null
    error?: 'target' | 'fit' | 'arc'
  }
  showPlacementPreview(f: Furniture | null): void
  flyToRoom(id: string): void
  walking(): boolean
  setAllFloors(v: boolean): void
  allFloors(): boolean
}

export type MenuAction =
  | 'file.open'
  | 'file.exportFloor'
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