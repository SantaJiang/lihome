import type { View3DAPI, Selection } from './core/types'
import type { DesktopAPI } from '../shared/types'

declare global {
  interface Window {
    View3D?: View3DAPI
    desktop?: DesktopAPI
    select?: (sel: Selection) => void
    closeDrawers?: () => void
    __floorcraft?: {
      state: unknown
      ui: unknown
      view: unknown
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