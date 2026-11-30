import type { AssetsAPI } from './assets'
import type { ProjectDoc, ProjectMeta, ProjectPayload } from './project'

export type {
  Bounds,
  Furniture,
  Level,
  Opening,
  OpeningKind,
  PlanState,
  ProjectDoc,
  ProjectFile,
  ProjectMeta,
  ProjectPayload,
  RoomDef,
  ShellDoc,
  WallSeg
} from './project'

export type Lang = 'zh' | 'zht' | 'en'
export type ToolUse = 'once' | 'repeat'
export type GamepadAxis = 'invertY' | 'invertZ'
export type GamepadSettings = Record<GamepadAxis, boolean>
export interface WalkGamepadState {
  id: string
  nintendo: boolean
  axes: readonly [number, number, number, number]
  interact: boolean
  exit: boolean
  fullscreen: boolean
  run: boolean
  dpadX: number
  dpadY: number
}
export type SaveKind = 'json' | 'png' | 'lihome-assets' | 'lihome-project'

export interface ProjectStartup {
  projects: ProjectMeta[]
  lastProjectId: string | null
  language: Lang
  toolUse: ToolUse
  gamepad: GamepadSettings
  migratedLocalStorage: boolean
}

export interface ProjectCreateInput {
  name: string
  payload: ProjectPayload
  thumb?: Uint8Array
}

export interface ProjectsAPI {
  list(): Promise<ProjectMeta[]>
  read(id: string): Promise<ProjectDoc | null>
  create(input: ProjectCreateInput): Promise<ProjectMeta>
  save(id: string, payload: ProjectPayload, thumb?: Uint8Array): Promise<ProjectMeta | null>
  rename(id: string, name: string): Promise<ProjectMeta | null>
  duplicate(id: string, name?: string): Promise<ProjectMeta | null>
  remove(id: string): Promise<boolean>
  thumbnail(id: string): Promise<Uint8Array | null>
  setThumbnail(id: string, png: Uint8Array): Promise<boolean>
  startup(): Promise<ProjectStartup>
  setLast(id: string | null): Promise<void>
  reveal(id: string): Promise<void>
  setMigrated(v: boolean): Promise<void>
}

export type MenuAction =
  | 'file.open'
  | 'file.exportFloor'
  | 'file.exportPng'
  | 'file.reset'
  | 'file.newProject'
  | 'file.gallery'
  | 'file.closeProject'
  | 'file.saveNow'
  | 'file.importProject'
  | 'file.exportProject'
  | 'tool.wall'
  | 'tool.opening'
  | 'tool.hole'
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
  | 'settings.toolUse.once'
  | 'settings.toolUse.repeat'
  | `settings.gamepad.${GamepadAxis}.${'on' | 'off'}`
  | 'mode.orbit'
  | 'mode.walk'
  | 'lang.zh'
  | 'lang.zht'
  | 'lang.en'

export interface SaveResult {
  saved: boolean
  path?: string
  error?: string
}

export interface OpenResult {
  canceled: boolean
  path?: string
  text?: string
  error?: string
}

export interface AppInfo {
  version: string
  platform: string
  language: Lang
}

export interface DesktopAPI {
  readonly isDesktop: true
  saveFile(name: string, bytes: Uint8Array, kind: SaveKind, title?: string): Promise<SaveResult>
  openPlanFile(title?: string): Promise<OpenResult>
  onMenuAction(cb: (action: MenuAction) => void): () => void
  setLanguage(lang: Lang): void
  reportError(info: unknown): void
  getAppInfo(): Promise<AppInfo>
  onNativeGamepads(cb: (gamepads: WalkGamepadState[]) => void): () => void
  assets: AssetsAPI
  projects: ProjectsAPI
  closeWindow(): void
  notifyProjectState(open: boolean): void
  onBeforeClose(cb: () => void): () => void
  closeHandled(stayOpen?: boolean): void
}
