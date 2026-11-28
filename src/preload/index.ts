import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type {
  DesktopAPI,
  Lang,
  MenuAction,
  ProjectCreateInput,
  SaveKind,
  WalkGamepadState
} from '../shared/types'
import type { ProjectPayload } from '../shared/project'

const projects: DesktopAPI['projects'] = {
  list() { return ipcRenderer.invoke(IPC.projectsList) },
  read(id: string) { return ipcRenderer.invoke(IPC.projectsRead, id) },
  create(input: ProjectCreateInput) { return ipcRenderer.invoke(IPC.projectsCreate, input) },
  save(id: string, payload: ProjectPayload, thumb?: Uint8Array) {
    return ipcRenderer.invoke(IPC.projectsSave, id, payload, thumb)
  },
  rename(id: string, name: string) { return ipcRenderer.invoke(IPC.projectsRename, id, name) },
  duplicate(id: string, name?: string) { return ipcRenderer.invoke(IPC.projectsDuplicate, id, name) },
  remove(id: string) { return ipcRenderer.invoke(IPC.projectsRemove, id) },
  thumbnail(id: string) { return ipcRenderer.invoke(IPC.projectsThumbnail, id) },
  setThumbnail(id: string, png: Uint8Array) { return ipcRenderer.invoke(IPC.projectsSetThumbnail, id, png) },
  startup() { return ipcRenderer.invoke(IPC.projectsStartup) },
  setLast(id: string | null) { return ipcRenderer.invoke(IPC.projectsSetLast, id) },
  reveal(id: string) { return ipcRenderer.invoke(IPC.projectsReveal, id) },
  setMigrated(v: boolean) { return ipcRenderer.invoke(IPC.projectsSetMigrated, v) }
}

let nativeGamepads: WalkGamepadState[] = []
const gamepadListeners = new Set<(gamepads: WalkGamepadState[]) => void>()
ipcRenderer.on(IPC.nativeGamepads, (_event, gamepads: WalkGamepadState[]) => {
  nativeGamepads = gamepads
  for (const listener of gamepadListeners) listener(gamepads)
})

const api: DesktopAPI = {
  isDesktop: true,
  saveFile(name: string, bytes: Uint8Array, kind: SaveKind, title?: string) {
    return ipcRenderer.invoke(IPC.saveFile, { name, bytes, kind, title })
  },
  openPlanFile(title?: string) {
    return ipcRenderer.invoke(IPC.openPlan, title)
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
  },
  onNativeGamepads(cb) {
    gamepadListeners.add(cb)
    cb(nativeGamepads)
    return () => { gamepadListeners.delete(cb) }
  },
  projects,
  closeWindow() {
    ipcRenderer.send(IPC.appCloseWindow)
  },
  notifyProjectState(open: boolean) {
    ipcRenderer.send(IPC.appProjectState, open)
  },
  onBeforeClose(cb: () => void) {
    const handler = () => cb()
    ipcRenderer.on(IPC.appBeforeClose, handler)
    return () => ipcRenderer.off(IPC.appBeforeClose, handler)
  },
  closeHandled(stayOpen?: boolean) {
    ipcRenderer.send(IPC.appCloseHandled, !!stayOpen)
  }
}

contextBridge.exposeInMainWorld('desktop', api)
