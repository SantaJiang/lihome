export type Lang = 'zh' | 'zht' | 'en'
export type SaveKind = 'json' | 'png'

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
  saveFile(name: string, bytes: Uint8Array, kind: SaveKind): Promise<SaveResult>
  openPlanFile(): Promise<OpenResult>
  onMenuAction(cb: (action: MenuAction) => void): () => void
  setLanguage(lang: Lang): void
  reportError(info: unknown): void
  getAppInfo(): Promise<AppInfo>
}