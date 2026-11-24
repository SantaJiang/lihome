import {
  deleteSel,
  drawer,
  duplicateSel,
  exportJson,
  exportPNG,
  fitView,
  importPlanText,
  is3D,
  redo,
  resetPlan,
  setLang,
  setRatio,
  setTool,
  setView,
  toast,
  toggleFullscreen,
  undo,
  zoomCenter
} from './plan/app'
import { LANG } from './core/i18n'
import { state, ui, view } from './core/state'
import type { MenuAction, OpenResult } from '../shared/types'

const $ = <T extends Element = HTMLElement>(sel: string): T => document.querySelector(sel) as T
const click = (sel: string) => ($(sel) as HTMLElement | null)?.click()

function activeElementIsEditable(){
  const el = document.activeElement
  if (!el) return false
  return el.matches('input, textarea, select, [contenteditable="true"]')
}

function dispatch(action: MenuAction){
  switch (action){
    case 'file.open':
      void window.desktop?.openPlanFile().then((res: OpenResult) => {
        if (res.canceled) return
        if (res.error || typeof res.text !== 'string') return toast(trInvalid())
        importPlanText(res.text)
      })
      break
    case 'file.save': exportJson(); break
    case 'file.exportPng': exportPNG(); break
    case 'file.reset': resetPlan(); break
    case 'edit.undo':
      if (activeElementIsEditable()) document.execCommand('undo')
      else undo()
      break
    case 'edit.redo':
      if (activeElementIsEditable()) document.execCommand('redo')
      else redo()
      break
    case 'edit.duplicate': duplicateSel(); break
    case 'edit.delete': deleteSel(); break
    case 'view.toggle2d3d': void setView(is3D() ? '2d' : '3d'); break
    case 'view.iso': click('#vIso'); break
    case 'view.top': click('#vTop'); break
    case 'view.fit': fitView(); break
    case 'view.zoomIn': zoomCenter(1.25); break
    case 'view.zoomOut': zoomCenter(.8); break
    case 'view.ratio60': setRatio(60); break
    case 'view.ratio100': setRatio(100); break
    case 'view.toggleLib': drawer('lib', undefined); break
    case 'view.togglePanel': drawer('panel', undefined); break
    case 'view.fullscreen': toggleFullscreen(); break
    case 'tool.select': setTool('select'); break
    case 'tool.measure': setTool('measure'); break
    case 'tool.demolish': setTool('demolish'); break
    case 'mode.orbit': click('#modes3d [data-mode="orbit"]'); break
    case 'mode.walk': click('#modes3d [data-mode="walk"]'); break
    case 'lang.zh': setLang('zh'); break
    case 'lang.zht': setLang('zht'); break
    case 'lang.en': setLang('en'); break
    default: break
  }
}

function trInvalid(){
  return LANG === 'en' ? 'Invalid file format' : LANG === 'zht' ? '檔案格式不正確' : '文件格式不正确'
}

window.desktop?.onMenuAction(dispatch)
window.desktop?.setLanguage(LANG)

window.addEventListener('error', (e) => {
  window.desktop?.reportError({ message: e.message, filename: e.filename, lineno: e.lineno, colno: e.colno })
})
window.addEventListener('unhandledrejection', (e) => {
  window.desktop?.reportError({ rejection: String(e.reason) })
})

if (import.meta.env.DEV || import.meta.env.VITE_E2E){
  ;(window as any).__floorcraft = { state, ui, view }
}

const preload3D = () => import('./scene3d/index').catch((err) => {
  console.error('3D engine failed to load', err)
  window.desktop?.reportError({ message: '3D engine failed to load', error: String(err) })
})
if ('requestIdleCallback' in window){
  ;(window as any).requestIdleCallback(preload3D, { timeout: 1200 })
} else {
  setTimeout(preload3D, 300)
}

