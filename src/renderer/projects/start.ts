import { loadProjectAssetRecords, refreshAssetLibrary } from '../core/asset-library'
import type { Lang, MenuAction, OpenResult, ProjectDoc } from '../../shared/types'
import { setBootProject } from '../core/boot-state'
import { LANG, setLangCode, tr } from '../core/i18n'
import { setToolUse } from '../core/tool-use'
import { gamepadSettings } from '../core/gamepad-settings'
import { refreshSavedRoomOutlines } from '../core/rooms'
import { Gallery } from './gallery'
import {
  docFromImport,
  importedProject,
  makeBlankProject,
  makeSampleProject,
  payloadOf,
  withMeta
} from './factory'

type SessionModule = typeof import('./session')
type AppModule = typeof import('../plan/app')

let gallery: Gallery | null = null
let session: SessionModule | null = null
let sessionHooks: import('./session').SessionHooks | null = null

function desktop(){ return window.desktop! }
const click = (sel: string) => document.querySelector<HTMLElement>(sel)?.click()

function toast(msg: string){
  const t = document.querySelector('#toast') as HTMLElement | null
  if (!t) return
  t.textContent = msg
  t.classList.add('show')
  setTimeout(() => t.classList.remove('show'), 1800)
}

function currentApp(): AppModule | null { return session?.getApp() ?? null }

async function openDoc(doc: ProjectDoc){
  if (session?.hasProject()) await session.flush()
  await loadProjectAssetRecords(doc)
  refreshSavedRoomOutlines(doc)
  if (session){
    await session.openDocument(doc)
  } else {
    setBootProject(doc)
    const mod = await import('./session')
    session = mod
    sessionHooks = { onClosed: () => gallery?.show() }
    await mod.startWithProject(doc, sessionHooks)
  }
}

async function createProject(template: 'blank' | 'sample', name: string){
  if (session?.hasProject()) await session.flush()
  const doc = template === 'sample' ? makeSampleProject(name) : makeBlankProject(name)
  const meta = await desktop().projects.create({ name, payload: payloadOf(doc) })
  await desktop().projects.setLast(meta.id)
  await gallery?.refresh()
  await openDoc(withMeta(doc, meta))
}

async function importFile(scope: 'all' | 'floor' = 'all'){
  const title = scope === 'floor' ? tr('导入户型', 'Import Floor Plan') : tr('导入全部', 'Import All')
  const res: OpenResult = await desktop().openPlanFile(title)
  if (res.canceled) return
  if (res.error || typeof res.text !== 'string'){
    toast(res.error || tr('文件格式不正确', 'Invalid file format'))
    return
  }
  const rawName = (res.path ?? '').split(/[\\/]/).pop()?.replace(/\.(?:json|lihome-project)$/i, '') || tr('导入的方案', 'Imported plan')
  const { doc, error } = docFromImport(res.text, rawName)
  if (!doc || error){
    toast(tr('文件格式不正确', 'Invalid file format'))
    return
  }
  const imported = importedProject(doc, scope)
  if (session?.hasProject()) await session.flush()
  const meta = await desktop().projects.create({ name: imported.meta.name, payload: payloadOf(imported) })
  await desktop().projects.setLast(meta.id)
  await gallery?.refresh()
  await openDoc(withMeta(imported, meta))
}

async function migrateLegacy(){
  if (!desktop()) return false
  const legacy = localStorage.getItem('huxing-design-v1')
  if (!legacy) return false
  const { doc } = docFromImport(legacy, tr('我的户型', 'My Plan'))
  if (!doc) return false
  const meta = await desktop().projects.create({ name: doc.meta.name, payload: payloadOf(doc) })
  await desktop().projects.setLast(meta.id)
  await desktop().projects.setMigrated(true)
  await openDoc(withMeta(doc, meta))
  return true
}

function dispatchAppAction(action: MenuAction){
  const app = currentApp()
  if (!app) return false
  switch (action){
    case 'file.saveNow': void session?.saveNow(true); return true
    case 'file.exportPng': app.exportPNG(); return true
    case 'file.reset': app.resetPlan(); return true
    case 'edit.undo':
      if ((document.activeElement as HTMLElement | null)?.matches('input, textarea, select, [contenteditable="true"]')) document.execCommand('undo')
      else app.undo()
      return true
    case 'edit.redo':
      if ((document.activeElement as HTMLElement | null)?.matches('input, textarea, select, [contenteditable="true"]')) document.execCommand('redo')
      else app.redo()
      return true
    case 'edit.duplicate': app.duplicateSel(); return true
    case 'edit.delete': app.deleteSel(); return true
    case 'view.toggle2d3d': void app.setView(app.is3D() ? '2d' : '3d'); return true
    case 'view.iso': click('#vIso'); return true
    case 'view.top': click('#vTop'); return true
    case 'view.fit': app.fitView(); return true
    case 'view.zoomIn': app.zoomCenter(1.25); return true
    case 'view.zoomOut': app.zoomCenter(.8); return true
    case 'view.ratio60': app.setRatio(60); return true
    case 'view.ratio100': app.setRatio(100); return true
    case 'view.toggleLib': app.drawer('lib', undefined); return true
    case 'view.togglePanel': app.drawer('panel', undefined); return true
    case 'view.fullscreen': app.toggleFullscreen(); return true
    case 'tool.select': app.setTool('select'); return true
    case 'tool.measure': app.activateTool('measure'); return true
    case 'tool.demolish': app.activateTool('demolish'); return true
    case 'mode.orbit': click('#modes3d [data-mode="orbit"]'); return true
    case 'mode.walk': click('#modes3d [data-mode="walk"]'); return true
    default: return false
  }
}

function bindMenu(){
  desktop().onMenuAction((action) => {
    void (async () => {
      if (action === 'file.newProject'){
        if (session?.hasProject()) await session.closeProject()
        gallery?.showNew('blank')
        return
      }
      if (action === 'file.gallery'){
        if (session?.hasProject()) await session.closeProject()
        else gallery?.show()
        return
      }
      if (action === 'file.closeProject'){
        if (session?.hasProject()) await session.closeProject()
        else desktop().closeWindow()
        return
      }
      if (action === 'file.importProject' || action === 'file.open'){
        await importFile(action === 'file.open' ? 'floor' : 'all')
        return
      }
      if (action === 'file.exportProject' || action === 'file.exportFloor'){
        await session?.exportProjectFile(action === 'file.exportFloor' ? 'floor' : 'all')
        return
      }
      if (action === 'file.saveNow'){
        if (session?.hasProject()){ await session.saveNow(true) }
        return
      }
      if (action === 'settings.toolUse.once' || action === 'settings.toolUse.repeat'){
        setToolUse(action === 'settings.toolUse.repeat' ? 'repeat' : 'once')
        currentApp()?.setTool('select')
        return
      }
      if (action === 'settings.gamepad.invertY.on' || action === 'settings.gamepad.invertY.off'){
        gamepadSettings.invertY = action.endsWith('.on')
        return
      }
      if (action === 'settings.gamepad.invertZ.on' || action === 'settings.gamepad.invertZ.off'){
        gamepadSettings.invertZ = action.endsWith('.on')
        return
      }
      if (action === 'lang.zh' || action === 'lang.zht' || action === 'lang.en'){
        const lang: Lang = action === 'lang.zh' ? 'zh' : action === 'lang.zht' ? 'zht' : 'en'
        setLangCode(lang)
        desktop().setLanguage(lang)
        if (session?.hasProject()) currentApp()?.setLang(lang)
        else {
          gallery?.setLanguage(lang)
          // The editor may be loaded (project closed to the gallery); keep its
          // hidden DOM in sync so the next open is already translated.
          currentApp()?.setLang(lang)
        }
        return
      }
      dispatchAppAction(action)
    })()
  })
  desktop().setLanguage(LANG)
}

export async function startDesktop(){
  if (!desktop()) return
  const [startup] = await Promise.all([desktop().projects.startup(), refreshAssetLibrary()])
  setToolUse(startup.toolUse)
  Object.assign(gamepadSettings, startup.gamepad)
  if (startup.language && startup.language !== LANG) setLangCode(startup.language)

  gallery = new Gallery({
    open: async (id: string) => {
      const doc = await desktop().projects.read(id)
      if (!doc){ toast(tr('无法打开项目', 'Could not open project')); await gallery?.refresh(); return }
      await desktop().projects.setLast(id)
      await openDoc(doc)
    },
    create: (template, name) => createProject(template, name),
    importFile: scope => importFile(scope),
    language: (lang) => { currentApp()?.setLang(lang) }
  })
  gallery.setProjects(startup.projects)
  bindMenu()

  const e2e = new URLSearchParams(location.search).get('e2e') === 'editor'

  if (startup.lastProjectId){
    const doc = await desktop().projects.read(startup.lastProjectId)
    if (doc){ await openDoc(doc); return }
    await desktop().projects.setLast(null)
  }

  if (e2e){ await createProject('sample', tr('示例户型', 'Sample plan')); return }

  if (!startup.projects.length && !startup.migratedLocalStorage){
    const migrated = await migrateLegacy().catch(() => false)
    if (migrated) return
    await desktop().projects.setMigrated(true).catch(() => {})
  }

  gallery.show(startup)
}
