import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  nativeTheme,
  protocol,
  session
} from 'electron'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { IPC } from '../shared/ipc'
import type { Lang, SaveKind } from '../shared/types'
import { openPlanFile, saveFile } from './files'
import { initLogging, log } from './logging'
import { buildMenu } from './menu'
import { getLanguage, getVersion, setLanguage } from './settings'
import { loadWindowState, trackWindowState } from './window-state'

app.setName('Floor Plan Designer')
if (process.env.FLOORCRAFT_USER_DATA) app.setPath('userData', process.env.FLOORCRAFT_USER_DATA)
if (process.platform === 'win32') app.setAppUserModelId('com.floorcraft.desktop')

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true }
  }
])

initLogging()
nativeTheme.themeSource = 'light'

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  let mainWindow: BrowserWindow | null = null
  const devUrl = process.env.ELECTRON_RENDERER_URL

  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  app.whenReady().then(async () => {
    registerProtocol()
    installSecurity()
    installIpc()

    app.setAboutPanelOptions({
      applicationName: 'Floor Plan Designer',
      applicationVersion: getVersion(),
      version: getVersion(),
      copyright: '© 2026 Floorcraft contributors; based on floorplan-3d by wuyi (MIT)'
    })

    createWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  function createWindow(){
    const state = loadWindowState()
    const win = new BrowserWindow({
      x: state.x,
      y: state.y,
      width: state.width,
      height: state.height,
      minWidth: 900,
      minHeight: 600,
      show: false,
      backgroundColor: '#f3efe7',
      title: 'Floor Plan Designer',
      fullscreenable: true,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        webviewTag: false,
        spellcheck: false,
        devTools: !app.isPackaged
      }
    })

    mainWindow = win
    trackWindowState(win)
    if (state.maximized) win.maximize()
    buildMenu(win, getLanguage())

    win.once('ready-to-show', () => win.show())
    win.on('closed', () => { if (mainWindow === win) mainWindow = null })
    win.webContents.on('render-process-gone', (_e, details) => {
      log.error('render-process-gone', details)
      void dialog.showMessageBox(win, {
        type: 'error',
        title: 'Floor Plan Designer',
        message: 'The window stopped unexpectedly.',
        detail: `${details.reason} (exit code ${details.exitCode})`,
        buttons: ['Reload', 'Close']
      }).then((r) => {
        if (r.response === 0 && !win.isDestroyed()) win.reload()
        else if (!win.isDestroyed()) win.close()
      })
    })
    win.webContents.on('did-fail-load', (_e, code, description, url) => {
      log.error('did-fail-load', code, description, url)
    })

    if (devUrl) void win.loadURL(devUrl)
    else void win.loadURL('app://floorcraft/index.html')
  }

  function registerProtocol(){
    const rendererRoot = resolve(__dirname, '../renderer')
    protocol.handle('app', async (request) => {
      try {
        const url = new URL(request.url)
        let pathname = decodeURIComponent(url.pathname)
        if (!pathname || pathname === '/') pathname = '/index.html'
        const filePath = normalize(join(rendererRoot, pathname))
        if (filePath !== rendererRoot && !filePath.startsWith(rendererRoot + sep)) {
          return new Response('Forbidden', { status: 403 })
        }
        const data = await readFile(filePath)
        return new Response(data, {
          status: 200,
          headers: { 'content-type': mimeType(filePath), 'cache-control': 'no-cache' }
        })
      } catch {
        return new Response('Not found', { status: 404 })
      }
    })
  }

  function installSecurity(){
    const ses = session.defaultSession
    ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
    ses.setPermissionCheckHandler(() => false)

    ses.webRequest.onHeadersReceived({ urls: ['app://*/*'] }, (details, callback) => {
      const csp =
        "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; " +
        "script-src 'self'; font-src 'self' data:; connect-src 'self'; media-src 'self' blob:; " +
        "object-src 'none'; base-uri 'none'; form-action 'none'"
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [csp]
        }
      })
    })

    if (!devUrl && app.isPackaged) {
      ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (_details, callback) => {
        callback({ cancel: true })
      })
    }

    app.on('web-contents-created', (_event, contents) => {
      contents.setWindowOpenHandler(() => ({ action: 'deny' }))
      contents.on('will-navigate', (event, url) => {
        const allowed = url.startsWith('app://floorcraft/') || (!!devUrl && url.startsWith(devUrl))
        if (!allowed) event.preventDefault()
      })
      contents.on('will-attach-webview', (event) => event.preventDefault())
    })
  }

  function installIpc(){
    ipcMain.handle(IPC.openPlan, (event) => {
      if (!trusted(event.senderFrame?.url ?? event.sender.getURL())) return { canceled: true, error: 'Untrusted sender' }
      return openPlanFile(BrowserWindow.fromWebContents(event.sender))
    })

    ipcMain.handle(IPC.saveFile, (event, payload: { name?: string; bytes?: Uint8Array; kind?: SaveKind }) => {
      if (!trusted(event.senderFrame?.url ?? event.sender.getURL())) return { saved: false, error: 'Untrusted sender' }
      const name = typeof payload?.name === 'string' ? payload.name.slice(0, 200) : 'floor-plan-design.json'
      const kind: SaveKind = payload?.kind === 'png' ? 'png' : 'json'
      const bytes = payload?.bytes
      if (!(bytes instanceof Uint8Array) || bytes.byteLength > 200 * 1024 * 1024) {
        return { saved: false, error: 'Invalid payload' }
      }
      return saveFile(BrowserWindow.fromWebContents(event.sender), name, bytes, kind)
    })

    ipcMain.on(IPC.setLanguage, (event, lang: Lang) => {
      if (!trusted(event.senderFrame?.url ?? event.sender.getURL())) return
      if (lang !== 'zh' && lang !== 'zht' && lang !== 'en') return
      setLanguage(lang)
      if (mainWindow && !mainWindow.isDestroyed()) buildMenu(mainWindow, lang)
    })

    ipcMain.handle(IPC.appInfo, (event) => {
      if (!trusted(event.senderFrame?.url ?? event.sender.getURL())) return null
      return { version: getVersion(), platform: process.platform, language: getLanguage() }
    })

    ipcMain.on(IPC.rendererError, (event, info: unknown) => {
      if (!trusted(event.senderFrame?.url ?? event.sender.getURL())) return
      log.error('renderer-error', info)
    })
  }

  function trusted(url: string){
    if (url.startsWith('app://floorcraft/')) return true
    return !!devUrl && url.startsWith(devUrl)
  }
}

function mimeType(file: string){
  switch (extname(file).toLowerCase()) {
    case '.html': return 'text/html; charset=utf-8'
    case '.js': return 'text/javascript; charset=utf-8'
    case '.mjs': return 'text/javascript; charset=utf-8'
    case '.css': return 'text/css; charset=utf-8'
    case '.json': return 'application/json; charset=utf-8'
    case '.svg': return 'image/svg+xml'
    case '.png': return 'image/png'
    case '.jpg':
    case '.jpeg': return 'image/jpeg'
    case '.woff': return 'font/woff'
    case '.woff2': return 'font/woff2'
    case '.ttf': return 'font/ttf'
    case '.map': return 'application/json; charset=utf-8'
    default: return 'application/octet-stream'
  }
}
