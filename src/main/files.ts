import { BrowserWindow, dialog } from 'electron'
import { readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { PROJECT_EXTENSION, MAX_ARCHIVE_BYTES } from '../shared/assets'
import type { OpenResult, SaveKind, SaveResult } from '../shared/types'

const MAX_PLAN_BYTES = 50 * 1024 * 1024

function dialogTitle(title: string | undefined, fallback: string){
  const text = typeof title === 'string' ? title.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 80) : ''
  return text || fallback
}

export async function openPlanFile(win: BrowserWindow | null, title?: string, importProject?: (bytes: Uint8Array) => Promise<string>): Promise<OpenResult> {
  const res = await dialog.showOpenDialog(win ?? undefined as unknown as BrowserWindow, {
    title: dialogTitle(title, 'Import All'),
    properties: ['openFile'],
    filters: [
      { name: 'Lihome Plans', extensions: ['json', PROJECT_EXTENSION] },
      { name: 'All Files', extensions: ['*'] }
    ]
  })
  if (res.canceled || !res.filePaths[0]) return { canceled: true }
  const path = res.filePaths[0]
  try {
    const bundled = extname(path).toLowerCase() === '.' + PROJECT_EXTENSION
    const limit = bundled ? MAX_ARCHIVE_BYTES : MAX_PLAN_BYTES
    if ((await stat(path)).size > limit) throw new Error('File is too large')
    const buf = await readFile(path)
    if (buf.byteLength > limit) throw new Error('File is too large')
    return { canceled: false, path, text: bundled && importProject ? await importProject(buf) : buf.toString('utf8') }
  } catch (err) {
    return { canceled: false, path, error: String(err) }
  }
}

export async function saveFile(
  win: BrowserWindow | null,
  name: string,
  bytes: Uint8Array,
  kind: SaveKind,
  title?: string
): Promise<SaveResult> {
  const safeName = safeFilename(name, kind)
  const res = await dialog.showSaveDialog(win ?? undefined as unknown as BrowserWindow, {
    title: dialogTitle(title, kind === 'png' ? 'Export Image' : 'Export All'),
    defaultPath: safeName,
    filters: [{ name: FILE_TYPES[kind], extensions: [kind] }]
  })
  if (res.canceled || !res.filePath) return { saved: false }
  try {
    await atomicWrite(res.filePath, Buffer.from(bytes))
    return { saved: true, path: res.filePath }
  } catch (err) {
    return { saved: false, error: String(err) }
  }
}

const FILE_TYPES: Record<SaveKind, string> = {
  png: 'PNG Image', json: 'Plan JSON', 'lihome-assets': 'Lihome Asset Pack', 'lihome-project': 'Lihome Project'
}

function safeFilename(name: string, kind: SaveKind){
  const fallback = 'lihome.' + kind
  const base = basename(String(name || fallback)).replace(/[\u0000-\u001f<>:"/\\|?*]/g, '_')
  const ext = '.' + kind
  const without = base.toLowerCase().endsWith(ext) ? base.slice(0, -ext.length) : base
  return (without || fallback.slice(0, -ext.length)) + ext
}

async function atomicWrite(path: string, data: Buffer){
  const tmp = join(
    path.slice(0, path.length - extname(path).length) + `.${process.pid}.${Date.now()}.tmp`
  )
  await writeFile(tmp, data)
  try {
    await rename(tmp, path)
  } catch {
    await unlink(path).catch(() => {})
    await rename(tmp, path)
  }
}