import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  nativeTheme,
  protocol,
  session
} from 'electron'
import { readFile, stat } from 'node:fs/promises'
import { basename, extname, join, normalize, resolve, sep } from 'node:path'
import { IPC } from '../shared/ipc'
import type { Lang, SaveKind } from '../shared/types'
import { ASSET_EXTENSION, MAX_ARCHIVE_BYTES, MAX_MODEL_BYTES } from '../shared/assets'
import { AssetStore } from './asset-store'
import { openPlanFile, saveFile } from './files'
import { initLogging, log } from './logging'
import { buildMenu } from './menu'
import { initProjectStore, installProjectIpc } from './projects'
import { getLanguage, getVersion, setLanguage } from './settings'
import { loadWindowState, trackWindowState } from './window-state'
import { monitorWalkGamepads } from './walk-gamepad'

app.setName('Lihome')
if (process.env.FLOORCRAFT_USER_DATA) app.setPath('userData', process.env.FLOORCRAFT_USER_DATA)
if (process.platform === 'win32') app.setAppUserModelId('com.lihome.desktop')

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true }
  }
])

initLogging()
nativeTheme.themeSource = 'light'

// Display name follows the in-app language: 立家 for zh/zht, Lihome for en.
const displayName = () => (getLanguage() === 'en' ? 'Lihome' : '立家')

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  let mainWindow: BrowserWindow | null = null
  let projectOpen = false
  let allowClose = false
  let quitting = false
  let closeTimer: NodeJS.Timeout | null = null
  const devUrl = process.env.ELECTRON_RENDERER_URL
  const assets = new AssetStore(join(app.getPath('userData'), 'assets'))

  function requestClose(){
    const win = mainWindow
    if (!win || win.isDestroyed() || closeTimer) return
    win.webContents.send(IPC.appBeforeClose)
    closeTimer = setTimeout(() => {
      closeTimer = null
      allowClose = true
      log.warn('close-flush-timeout')
      if (quitting) app.quit()
      else if (!win.isDestroyed()) win.close()
    }, 2000)
  }

  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  app.whenReady().then(async () => {
    registerProtocol()
    installSecurity()
    installIpc()
    const packs = app.isPackaged ? join(process.resourcesPath, 'asset-packs') : join(app.getAppPath(), 'assets/packs')
    await Promise.all([
      assets.init(join(packs, 'default.json'), join(packs, 'ikea.lihome-assets')),
      initProjectStore()
    ])
    installProjectIpc(trusted)

    createWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  }).catch(error => {
    log.error('startup-error', error)
    dialog.showErrorBox(displayName(), String(error))
    app.quit()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('before-quit', (e) => {
    if (!projectOpen || allowClose) return
    e.preventDefault()
    quitting = true
    requestClose()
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
      title: displayName(),
      fullscreenable: true,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        webviewTag: false,
        spellcheck: false,
        disableHtmlFullscreenWindowResize: process.platform === 'darwin',
        devTools: !app.isPackaged
      }
    })

    mainWindow = win
    projectOpen = false
    allowClose = false
    trackWindowState(win)
    if (process.platform === 'darwin'){
      // Keep HTML fullscreen synchronized with the window without a macOS Space transition.
      let htmlFullscreenResizedWindow = false
      win.on('enter-html-full-screen', () => {
        if (win.isFullScreen() || win.isSimpleFullScreen()) return
        htmlFullscreenResizedWindow = true
        win.setSimpleFullScreen(true)
      })
      win.on('leave-html-full-screen', () => {
        if (!htmlFullscreenResizedWindow) return
        htmlFullscreenResizedWindow = false
        win.setSimpleFullScreen(false)
      })
    }
    buildMenu(win, getLanguage())
    if (process.platform === 'win32') {
      // The native frame and menu can change the constructor size at high DPI.
      win.setBounds({ width: state.width, height: state.height })
    }
    if (state.maximized) win.maximize()

    win.on('close', (e) => {
      if (allowClose || !projectOpen || win.isDestroyed()) return
      e.preventDefault()
      requestClose()
    })
    win.once('ready-to-show', () => win.show())
    win.on('closed', () => {
      if (mainWindow === win) mainWindow = null
      projectOpen = false
      if (closeTimer) { clearTimeout(closeTimer); closeTimer = null }
    })
    win.webContents.on('render-process-gone', (_e, details) => {
      log.error('render-process-gone', details)
      void dialog.showMessageBox(win, {
        type: 'error',
        title: displayName(),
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

    const e2e = process.env.FLOORCRAFT_E2E === 'editor' ? 'e2e=editor' : ''
    const url = devUrl
      ? devUrl + (e2e ? (devUrl.includes('?') ? '&' : '?') + e2e : '')
      : 'app://lihome/index.html' + (e2e ? '?' + e2e : '')
    void win.loadURL(url)
    monitorWalkGamepads(win)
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
    const allowViewPermission = (permission: string, url: string) =>
      (permission === 'fullscreen' || permission === 'automatic-fullscreen' || permission === 'pointerLock') &&
      trusted(url)
    ses.setPermissionRequestHandler((wc, permission, callback, details) =>
      callback(wc === mainWindow?.webContents && details.isMainFrame &&
        allowViewPermission(permission, details.requestingUrl || wc.getURL())))
    ses.setPermissionCheckHandler((wc, permission, _origin, details) =>
      !!wc && wc === mainWindow?.webContents && details.isMainFrame &&
        allowViewPermission(permission, details.requestingUrl || wc.getURL()))

    ses.webRequest.onHeadersReceived({ urls: ['app://*/*'] }, (details, callback) => {
      const csp =
        "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; " +
        "script-src 'self'; font-src 'self' data:; connect-src 'self' blob:; media-src 'self' blob:; " +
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
        const allowed = url.startsWith('app://lihome/') || (!!devUrl && url.startsWith(devUrl))
        if (!allowed) event.preventDefault()
      })
      contents.on('will-attach-webview', (event) => event.preventDefault())
    })
  }

  function installIpc(){
    ipcMain.handle(IPC.openPlan, (event, title?: unknown) => {
      if (!trusted(event.senderFrame?.url ?? event.sender.getURL())) return { canceled: true, error: 'Untrusted sender' }
      return openPlanFile(BrowserWindow.fromWebContents(event.sender), typeof title === 'string' ? title : undefined, bytes => assets.importProject(bytes))
    })

    ipcMain.handle(IPC.assets, async (event, action: unknown, arg, extra) => {
      if (!trusted(event.senderFrame?.url ?? event.sender.getURL())) throw new Error('Untrusted sender')
      const win = BrowserWindow.fromWebContents(event.sender)
      switch (action) {
        case 'list': return assets.list()
        case 'choose': {
          const result = await dialog.showOpenDialog(win ?? undefined as unknown as BrowserWindow, {
            title: typeof arg === 'string' ? arg.slice(0, 80) : 'Import Assets',
            properties: ['openFile'],
            filters: [{ name: 'Lihome Assets / GLB', extensions: [ASSET_EXTENSION, 'glb'] }]
          })
          const path = result.filePaths[0]
          if (result.canceled || !path) return null
          const max = extname(path).toLowerCase() === '.glb' ? MAX_MODEL_BYTES : MAX_ARCHIVE_BYTES
          if ((await stat(path)).size > max) throw new Error('Asset file is too large')
          const bytes = await readFile(path)
          if (bytes.length > max) throw new Error('Asset file is too large')
          return { name: basename(path), bytes }
        }
        case 'inspect': return assets.inspect(arg)
        case 'install': return assets.install(arg, extra)
        case 'remove': return assets.remove(arg)
        case 'get': return assets.get(arg)
        case 'model': return assets.model(arg)
        case 'export':
        case 'exportPack':
        case 'exportProject': {
          const title = typeof extra === 'string' ? extra : undefined
          if (action === 'exportProject') {
            const output = await assets.exportProject(arg)
            return saveFile(win, output.name, output.bytes, output.kind, title)
          }
          const output = action === 'export' ? await assets.exportItem(arg) : await assets.exportPack(arg)
          return saveFile(win, output.name, output.bytes, ASSET_EXTENSION, title)
        }
        default: throw new Error('Unknown asset operation')
      }
    })

    ipcMain.handle(IPC.saveFile, (event, payload: { name?: string; bytes?: Uint8Array; kind?: SaveKind; title?: string }) => {
      if (!trusted(event.senderFrame?.url ?? event.sender.getURL())) return { saved: false, error: 'Untrusted sender' }
      const name = typeof payload?.name === 'string' ? payload.name.slice(0, 200) : 'lihome-plan.json'
      const kind: SaveKind = payload?.kind === 'png' ? 'png' : 'json'
      const bytes = payload?.bytes
      if (!(bytes instanceof Uint8Array) || bytes.byteLength > 200 * 1024 * 1024) {
        return { saved: false, error: 'Invalid payload' }
      }
      return saveFile(
        BrowserWindow.fromWebContents(event.sender),
        name,
        bytes,
        kind,
        typeof payload?.title === 'string' ? payload.title : undefined
      )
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

    ipcMain.on(IPC.appProjectState, (event, open: unknown) => {
      if (!trusted(event.senderFrame?.url ?? event.sender.getURL())) return
      projectOpen = !!open
    })

    ipcMain.on(IPC.appCloseHandled, (event, stayOpen: unknown) => {
      if (!trusted(event.senderFrame?.url ?? event.sender.getURL())) return
      if (closeTimer) { clearTimeout(closeTimer); closeTimer = null }
      if (stayOpen) return
      allowClose = true
      if (quitting) app.quit()
      else if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close()
    })

    ipcMain.on(IPC.appCloseWindow, (event) => {
      if (!trusted(event.senderFrame?.url ?? event.sender.getURL())) return
      mainWindow?.close()
    })
  }

  function trusted(url: string){
    if (url.startsWith('app://lihome/')) return true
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
