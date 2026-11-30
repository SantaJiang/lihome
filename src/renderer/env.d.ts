import type { PlanState, View3DAPI, Selection, Tool, UIState, ViewState } from './core/types'
import type { ShellDoc } from '../shared/project'
import type { DesktopAPI } from '../shared/types'

declare global {
  interface Window {
    View3D?: View3DAPI
    desktop?: DesktopAPI
    select?: (sel: Selection, extend?: boolean) => void
    closeDrawers?: () => void
    __floorcraft?: {
      state: PlanState
      ui: UIState
      view: ViewState
      getShell(): ShellDoc
      toScreen(x: number, y: number): { x: number; y: number }
      setTool(tool: Tool): void
      renderAll(): void
    }
  }
  interface Navigator {
    standalone?: boolean
  }
  interface Document {
    webkitFullscreenElement?: Element | null
    webkitExitFullscreen?: () => Promise<void>
  }
  interface Element {
    webkitRequestFullscreen?: () => Promise<void>
  }
}

export {}