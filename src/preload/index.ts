import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { DesktopAPI, Lang, MenuAction, SaveKind } from '../shared/types'

const api: DesktopAPI = {
  isDesktop: true,
  saveFile(name: string, bytes: Uint8Array, kind: SaveKind) {
    return ipcRenderer.invoke(IPC.saveFile, { name, bytes, kind })
  },
  openPlanFile() {
    return ipcRenderer.invoke(IPC.openPlan)
  },
  onMenuAction(cb: (action: MenuAction) => void) {
    const handler = (_event: Electron.IpcRendererEvent, action: MenuAction) => cb(action)
    ipcRenderer.on(IPC.menuAction, handler)
    return () => ipcRenderer.off(IPC.menuAction, handler)
  },
  setLanguage(lang: Lang) {
    ipcRenderer.send(IPC.setLanguage, lang)
  },
  reportError(info: unknown) {
    ipcRenderer.send(IPC.rendererError, info)
  },
  getAppInfo() {
    return ipcRenderer.invoke(IPC.appInfo)
  }
}

contextBridge.exposeInMainWorld('desktop', api)