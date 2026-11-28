import { app, BrowserWindow, screen } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export interface WindowState {
  x?: number
  y?: number
  width: number
  height: number
  maximized: boolean
}

const DEFAULT_WIDTH = 1440
const DEFAULT_HEIGHT = 900
const MIN_WIDTH = 900
const MIN_HEIGHT = 600

const file = () => join(app.getPath('userData'), 'window-state.json')

function intersectsDisplay(bounds: { x: number; y: number; width: number; height: number }){
  return screen.getAllDisplays().some(({ workArea }) => {
    const ix = Math.max(0, Math.min(bounds.x + bounds.width, workArea.x + workArea.width) - Math.max(bounds.x, workArea.x))
    const iy = Math.max(0, Math.min(bounds.y + bounds.height, workArea.y + workArea.height) - Math.max(bounds.y, workArea.y))
    return ix >= 80 && iy >= 60
  })
}

export function loadWindowState(): WindowState {
  let saved: Partial<WindowState> = {}
  try { saved = JSON.parse(readFileSync(file(), 'utf8')) } catch {}
  const width = Math.max(MIN_WIDTH, Math.round(saved.width || DEFAULT_WIDTH))
  const height = Math.max(MIN_HEIGHT, Math.round(saved.height || DEFAULT_HEIGHT))
  const x = Number.isFinite(saved.x) ? Math.round(saved.x as number) : undefined
  const y = Number.isFinite(saved.y) ? Math.round(saved.y as number) : undefined
  const work = screen.getPrimaryDisplay().workArea
  const normalized: WindowState = {
    x,
    y,
    width: Math.min(width, work.width),
    height: Math.min(height, work.height),
    maximized: !!saved.maximized
  }
  if (normalized.x !== undefined && normalized.y !== undefined && !intersectsDisplay(normalized as Required<WindowState>)) {
    normalized.x = undefined
    normalized.y = undefined
  }
  return normalized
}

export function trackWindowState(win: BrowserWindow){
  let timer: NodeJS.Timeout | null = null
  const save = () => {
    if (win.isDestroyed()) return
    const maximized = win.isMaximized()
    const b = win.getNormalBounds()
    const state: WindowState = { x: b.x, y: b.y, width: b.width, height: b.height, maximized }
    try { writeFileSync(file(), JSON.stringify(state, null, 2), 'utf8') } catch {}
  }
  const schedule = () => {
    if (maximizedOrFull(win)) return
    if (timer) clearTimeout(timer)
    timer = setTimeout(save, 250)
  }
  win.on('resize', schedule)
  win.on('move', schedule)
  win.on('close', save)
}

function maximizedOrFull(win: BrowserWindow){
  return win.isMaximized() || win.isFullScreen() || (process.platform === 'darwin' && win.isSimpleFullScreen())
}
