import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { app, type BrowserWindow } from 'electron'
import { IPC } from '../shared/ipc'
import type { WalkGamepadState } from '../shared/types'
import { log } from './logging'

export function monitorWalkGamepads(win: BrowserWindow) {
  if (process.platform !== 'darwin') return
  const directory = app.isPackaged ? process.resourcesPath : join(__dirname, '../native')
  const helper = spawn(join(directory, 'lihome-walk-gamepad'))
  const output = createInterface({ input: helper.stdout })
  let gamepads: WalkGamepadState[] = []

  const publish = () => {
    if (!win.isDestroyed() && !win.webContents.isLoadingMainFrame()) {
      win.webContents.send(IPC.nativeGamepads, gamepads)
    }
  }
  output.on('line', line => {
    try { gamepads = JSON.parse(line) as WalkGamepadState[] }
    catch { return }
    publish()
  })
  helper.stderr.on('data', data => log.warn('walk-gamepad-helper', String(data).trim()))
  helper.on('error', error => log.warn('walk-gamepad-helper', error.message))
  helper.on('close', () => { gamepads = []; publish() })
  win.webContents.on('did-finish-load', publish)
  win.once('closed', () => helper.kill())
}
