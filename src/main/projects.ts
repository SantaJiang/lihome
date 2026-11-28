import { app, ipcMain, shell } from 'electron'
import { join } from 'node:path'
import { IPC } from '../shared/ipc'
import {
  getLastProjectId,
  getGamepadSettings,
  getLanguage,
  getMigratedLocalStorage,
  getToolUse,
  setLastProjectId,
  setMigratedLocalStorage
} from './settings'
import { ProjectStore, isPng } from './project-store'
import type { ProjectPayload } from '../shared/project'
import type { ProjectCreateInput } from '../shared/types'

let store: ProjectStore | null = null

export async function initProjectStore(){
  store = new ProjectStore(app.getPath('userData'))
  await store.init()
  return store
}

function getStore(): ProjectStore {
  if (!store) throw new Error('Project store not initialised')
  return store
}

function bytes(v: unknown): Uint8Array | undefined {
  if (v instanceof Uint8Array) return v
  if (v instanceof ArrayBuffer) return new Uint8Array(v)
  if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength)
  return undefined
}

export function installProjectIpc(trusted: (url: string) => boolean){
  const handle = <T>(channel: string, fn: (event: Electron.IpcMainInvokeEvent, ...args: any[]) => T | Promise<T>) => {
    ipcMain.handle(channel, async (event, ...args) => {
      if (!trusted(event.senderFrame?.url ?? event.sender.getURL())) return null
      try { return await fn(event, ...args) } catch { return null }
    })
  }

  handle(IPC.projectsStartup, async () => {
    const s = getStore()
    return {
      projects: await s.list(),
      lastProjectId: getLastProjectId(),
      language: getLanguage(),
      toolUse: getToolUse(),
      gamepad: getGamepadSettings(),
      migratedLocalStorage: getMigratedLocalStorage()
    }
  })

  handle(IPC.projectsList, () => getStore().list())
  handle(IPC.projectsRead, (_e, id: string) => getStore().read(id))

  handle(IPC.projectsCreate, async (_e, input: ProjectCreateInput) => {
    if (!input || typeof input.name !== 'string' || !input.payload) return null
    const thumb = bytes(input.thumb)
    if (thumb && (thumb.byteLength > 2 * 1024 * 1024 || !isPng(thumb))) return null
    return getStore().create(input.name, input.payload, thumb)
  })

  handle(IPC.projectsSave, async (_e, id: string, payload: ProjectPayload, thumbRaw?: unknown) => {
    if (typeof id !== 'string' || !payload) return null
    const thumb = bytes(thumbRaw)
    if (thumb && (thumb.byteLength > 2 * 1024 * 1024 || !isPng(thumb))) return null
    return getStore().save(id, payload, thumb)
  })

  handle(IPC.projectsRename, (_e, id: string, name: string) => {
    if (typeof id !== 'string' || typeof name !== 'string') return null
    return getStore().rename(id, name)
  })

  handle(IPC.projectsDuplicate, (_e, id: string, name?: string) => {
    if (typeof id !== 'string') return null
    return getStore().duplicate(id, typeof name === 'string' ? name : undefined)
  })

  handle(IPC.projectsRemove, async (_e, id: string) => {
    if (typeof id !== 'string') return false
    const ok = await getStore().remove(id)
    if (ok && getLastProjectId() === id) setLastProjectId(null)
    return ok
  })

  handle(IPC.projectsThumbnail, (_e, id: string) => {
    if (typeof id !== 'string') return null
    return getStore().thumbnail(id)
  })

  handle(IPC.projectsSetThumbnail, (_e, id: string, png: unknown) => {
    const b = bytes(png)
    if (typeof id !== 'string' || !b) return false
    return getStore().setThumbnail(id, b)
  })

  handle(IPC.projectsSetLast, async (_e, id: string | null) => {
    if (id !== null && typeof id !== 'string') return
    setLastProjectId(id)
  })

  handle(IPC.projectsSetMigrated, async (_e, v: boolean) => {
    setMigratedLocalStorage(!!v)
  })

  handle(IPC.projectsReveal, async (_e, id: string) => {
    if (typeof id !== 'string') return
    const dir = join(app.getPath('userData'), 'projects', id)
    try { await shell.showItemInFolder(join(dir, 'project.json')) } catch {}
  })
}
