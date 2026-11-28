import { app, BrowserWindow, dialog, Menu, shell, type MenuItemConstructorOptions } from 'electron'
import { join } from 'node:path'
import { IPC } from '../shared/ipc'
import { MENU_STRINGS } from '../shared/menu-strings'
import type { Lang, MenuAction } from '../shared/types'
import { getGamepadSettings, getToolUse, getVersion, setGamepadAxis, setToolUse } from './settings'

const isMac = process.platform === 'darwin'
const mod = isMac ? '⌘' : 'Ctrl+'
const shift = isMac ? '⇧' : 'Shift+'

function send(win: BrowserWindow | null, action: MenuAction){
  if (win && !win.isDestroyed()) win.webContents.send(IPC.menuAction, action)
}


function about(win: BrowserWindow, lang: Lang){
  const s = MENU_STRINGS[lang]
  void dialog.showMessageBox(win, {
    type: 'info',
    title: s.about.title,
    message: s.about.title,
    detail: s.about.detail.replace('{version}', getVersion()),
    buttons: [s.about.ok]
  })
}

function license(win: BrowserWindow, lang: Lang){
  const s = MENU_STRINGS[lang]
  void dialog.showMessageBox(win, {
    type: 'info',
    title: s.about.licenseTitle,
    message: s.about.licenseTitle,
    detail: s.about.licenseDetail,
    buttons: [s.about.ok]
  })
}

async function openLicenses(win: BrowserWindow, lang: Lang){
  const s = MENU_STRINGS[lang]
  const file = app.isPackaged
    ? join(process.resourcesPath, 'THIRD_PARTY_NOTICES.md')
    : join(app.getAppPath(), 'THIRD_PARTY_NOTICES.md')
  const error = await shell.openPath(file)
  if (error){
    await dialog.showMessageBox(win, {
      type: 'error',
      title: s.help.licenses,
      message: s.help.licenses,
      detail: error,
      buttons: [s.about.ok]
    })
  }
}

export function buildMenu(win: BrowserWindow, lang: Lang){
  const s = MENU_STRINGS[lang]
  // The macOS About panel takes its name from these options, so keep it in
  // sync with the in-app language (the menu-bar title itself is OS-owned).
  app.setAboutPanelOptions({
    applicationName: s.appName,
    applicationVersion: getVersion(),
    version: getVersion(),
    copyright: '© 2026 Lihome contributors; based on floorplan-3d by wuyi (MIT)'
  })
  const template: MenuItemConstructorOptions[] = []

  if (isMac){
    template.push({
      label: s.appName,
      submenu: [
        { role: 'about', label: s.help.about },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit', label: s.file.quit }
      ]
    })
  }

  template.push(
    {
      label: s.file.menu,
      submenu: [
        { label: s.file.newProject, accelerator: 'CmdOrCtrl+N', click: () => send(win, 'file.newProject') },
        { label: s.file.gallery, accelerator: 'CmdOrCtrl+O', click: () => send(win, 'file.gallery') },
        { label: s.file.closeProject, accelerator: 'CmdOrCtrl+W', click: () => send(win, 'file.closeProject') },
        { label: s.file.saveNow, accelerator: 'CmdOrCtrl+S', click: () => send(win, 'file.saveNow') },
        { type: 'separator' },
        { label: s.file.importProject, accelerator: 'CmdOrCtrl+Shift+O', click: () => send(win, 'file.importProject') },
        { label: s.file.open, click: () => send(win, 'file.open') },
        { label: s.file.exportProject, click: () => send(win, 'file.exportProject') },
        { label: s.file.exportFloor, accelerator: 'CmdOrCtrl+Shift+S', click: () => send(win, 'file.exportFloor') },
        { label: s.file.exportPng, click: () => send(win, 'file.exportPng') },
        { type: 'separator' },
        { label: s.file.reset, click: () => send(win, 'file.reset') },
        { type: 'separator' },
        { role: 'quit', label: s.file.quit }
      ]
    },
    {
      label: s.edit.menu,
      submenu: [
        {
          label: `${s.edit.undo}    ${mod}Z`,
          click: () => send(win, 'edit.undo')
        },
        {
          label: `${s.edit.redo}    ${mod}${shift}Z`,
          click: () => send(win, 'edit.redo')
        },
        { type: 'separator' },
        { label: `${s.edit.duplicate}    ${mod}D`, click: () => send(win, 'edit.duplicate') },
        { label: s.edit.delete, click: () => send(win, 'edit.delete') },
        { type: 'separator' },
        { role: 'cut', label: s.edit.cut },
        { role: 'copy', label: s.edit.copy },
        { role: 'paste', label: s.edit.paste },
        { role: 'selectAll', label: s.edit.selectAll }
      ]
    },
    {
      label: s.view.menu,
      submenu: [
        { label: `${s.view.toggle}    T`, click: () => send(win, 'view.toggle2d3d') },
        { type: 'separator' },
        { label: s.view.orbit, click: () => send(win, 'mode.orbit') },
        { label: s.view.walk, click: () => send(win, 'mode.walk') },
        { label: s.view.iso, click: () => send(win, 'view.iso') },
        { label: s.view.top, click: () => send(win, 'view.top') },
        { type: 'separator' },
        { label: `${s.view.fit}    F`, click: () => send(win, 'view.fit') },
        { label: `${s.view.zoomIn}    +`, click: () => send(win, 'view.zoomIn') },
        { label: `${s.view.zoomOut}    −`, click: () => send(win, 'view.zoomOut') },
        { label: s.view.ratio60, click: () => send(win, 'view.ratio60') },
        { label: s.view.ratio100, click: () => send(win, 'view.ratio100') },
        { type: 'separator' },
        { label: `${s.view.library}    [`, click: () => send(win, 'view.toggleLib') },
        { label: `${s.view.properties}    ]`, click: () => send(win, 'view.togglePanel') },
        { label: `${s.view.fullscreen}    ${shift}F`, click: () => send(win, 'view.fullscreen') },
        ...(!app.isPackaged
          ? ([
              { type: 'separator' },
              { label: s.view.reload, role: 'reload' },
              { label: s.view.devtools, role: 'toggleDevTools' }
            ] as MenuItemConstructorOptions[])
          : [])
      ]
    },
    {
      label: s.tools.menu,
      submenu: [
        { label: `${s.tools.select}    V`, click: () => send(win, 'tool.select') },
        { label: `${s.tools.measure}    M`, click: () => send(win, 'tool.measure') },
        { label: `${s.tools.demolish}    X`, click: () => send(win, 'tool.demolish') }
      ]
    },
    {
      label: s.settings.menu,
      submenu: [{
        label: s.settings.toolUse,
        submenu: (['once', 'repeat'] as const).map<MenuItemConstructorOptions>(mode => ({
          label: s.settings[mode],
          type: 'radio',
          checked: getToolUse() === mode,
          click: () => {
            if (getToolUse() === mode) return
            setToolUse(mode)
            send(win, `settings.toolUse.${mode}`)
          }
        }))
      }, {
        label: s.settings.gamepad,
        submenu: (['invertY', 'invertZ'] as const).map<MenuItemConstructorOptions>(axis => ({
          label: s.settings[axis],
          type: 'checkbox',
          checked: getGamepadSettings()[axis],
          click: item => {
            setGamepadAxis(axis, item.checked)
            send(win, `settings.gamepad.${axis}.${item.checked ? 'on' : 'off'}`)
          }
        }))
      }]
    },
    {
      label: s.language.menu,
      submenu: [
        { label: s.language.zh, type: 'radio', checked: lang === 'zh', click: () => send(win, 'lang.zh') },
        { label: s.language.zht, type: 'radio', checked: lang === 'zht', click: () => send(win, 'lang.zht') },
        { label: s.language.en, type: 'radio', checked: lang === 'en', click: () => send(win, 'lang.en') }
      ]
    },
    {
      label: s.help.menu,
      submenu: [
        { label: s.help.about, click: () => about(win, lang) },
        { label: s.help.license, click: () => license(win, lang) },
        { label: s.help.licenses, click: () => void openLicenses(win, lang) }
      ]
    }
  )

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
