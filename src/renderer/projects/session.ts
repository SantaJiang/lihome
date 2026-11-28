import type { Lang, ProjectDoc, ProjectMeta } from '../../shared/types'
import { state } from '../core/state'
import { getLevel, setProjectDoc } from '../core/shell'
import { effects } from '../core/effects'
import { tr } from '../core/i18n'
import { payloadOf, projectFileOf } from './factory'

type AppModule = typeof import('../plan/app')

export interface SessionHooks {
  onClosed(): void
  onOpened?(doc: ProjectDoc): void
}

let app: AppModule | null = null
let current: ProjectDoc | null = null
let hooks: SessionHooks | null = null
let saveTimer: number | null = null
let lastThumbAt = 0
let saveChain: Promise<void> = Promise.resolve()
let status = ''
let closeBound = false

function desktop(){ return window.desktop! }

function setStatus(text: string){
  status = text
  const el = document.querySelector('#pjSaved') as HTMLElement | null
  if (el) el.textContent = text
}

function fmtClock(){ const d = new Date(); return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}` }

function ensureChrome(){
  const header = document.querySelector('.app header')
  if (!header || document.querySelector('#pjChrome')) return
  const wrap = document.createElement('div')
  wrap.className = 'pj-chrome'
  wrap.id = 'pjChrome'
  wrap.innerHTML = `<button class="btn pj-back" id="pjBack"></button><input class="pj-name" id="pjName" maxlength="80" spellcheck="false"><span class="pj-saved" id="pjSaved"></span>`
  header.insertBefore(wrap, header.firstChild)
  wrap.querySelector('#pjBack')?.addEventListener('click', () => void closeProject())
  const input = wrap.querySelector<HTMLInputElement>('#pjName')!
  const commit = () => void rename(input.value)
  input.addEventListener('change', commit)
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter'){ e.preventDefault(); input.blur() }
    if (e.key === 'Escape'){ input.value = current?.meta.name ?? ''; input.blur() }
  })
}

export function updateChrome(){
  if (!current) return
  ensureChrome()
  const back = document.querySelector('#pjBack')
  if (back) back.textContent = '‹ ' + tr('项目库', 'Library')
  const name = document.querySelector<HTMLInputElement>('#pjName')
  if (name && document.activeElement !== name) name.value = current.meta.name
  const brand = document.querySelector('.brand b')
  if (brand) brand.textContent = tr('立家', 'Lihome')
  const saved = document.querySelector('#pjSaved')
  if (saved) saved.textContent = status
  document.title = `${current.meta.name} — ${tr('立家', 'Lihome')}`
}

export function setLanguageChrome(){ updateChrome() }

async function afterOpen(){
  if (!current) return
  document.body.classList.remove('pj-mode')
  ensureChrome()
  updateChrome()
  desktop().notifyProjectState(true)
  if (!closeBound){
    closeBound = true
    desktop().onBeforeClose(() => {
      void (async () => {
        try { await flush() } finally { desktop().closeHandled(false) }
      })()
    })
  }
  requestAnimationFrame(() => {
    app?.fitView()
    app?.renderAll()
  })
  setStatus(tr('已自动保存', 'Auto-saved'))
  lastThumbAt = 0
  scheduleSave(1200)
  hooks?.onOpened?.(current)
  // Load Three.js only after the editor exists. Importing it from the
  // gallery would pull in core/state and freeze the demo document before
  // the user's project has been booted.
  if ('requestIdleCallback' in window){
    ;(window as any).requestIdleCallback(() => import('../scene3d/index').catch(() => {}), { timeout: 1200 })
  } else {
    setTimeout(() => { void import('../scene3d/index').catch(() => {}) }, 300)
  }
}

export async function startWithProject(doc: ProjectDoc, h: SessionHooks){
  hooks = h
  current = doc
  setProjectDoc(doc)
  app = await import('../plan/app')
  // state was seeded through boot-state; make the level own the working copy.
  getLevel().plan = state
  // Reveal the editor before boot so fitView sees a non-zero canvas.
  document.body.classList.remove('pj-mode')
  app.bootPlanApp()
  effects.persist = () => scheduleSave()
  effects.langChanged = () => updateChrome()
  await afterOpen()
}

export async function openDocument(doc: ProjectDoc){
  current = doc
  if (!app){
    // Should not happen after startWithProject; fall back to a full boot path.
    setProjectDoc(doc)
    app = await import('../plan/app')
    getLevel().plan = state
    app.bootPlanApp()
  } else {
    document.body.classList.remove('pj-mode')
    app.applyProject(doc)
  }
  effects.persist = () => scheduleSave()
  effects.langChanged = () => updateChrome()
  await afterOpen()
}

export async function saveNow(forceThumb = false): Promise<ProjectMeta | null> {
  if (!current || !app || !desktop()) return null
  current.activeLevelId = getLevel().id
  for (const l of current.levels){
    if (l.id === getLevel().id) l.plan = state
  }
  const doc = current
  const doSave = async (): Promise<ProjectMeta | null> => {
    if (!doc || !app) return null
    setStatus(tr('保存中…', 'Saving…'))
    let thumb: Uint8Array | undefined
    if (forceThumb || Date.now() - lastThumbAt > 5000){
      thumb = (await app.renderThumbnail(640)) ?? undefined
      if (thumb) lastThumbAt = Date.now()
    }
    const payload = payloadOf(doc)
    const meta = await desktop().projects.save(doc.meta.id, payload, thumb)
    if (meta){
      doc.meta = meta
      setStatus(tr(`已保存 ${fmtClock()}`, `Saved ${fmtClock()}`))
      return meta
    }
    setStatus(tr('保存失败', 'Save failed'))
    toast(tr('保存失败，请重试', 'Could not save — please retry'))
    return null
  }
  let result: ProjectMeta | null = null
  saveChain = saveChain.then(async () => { result = await doSave() }).catch(() => {})
  await saveChain
  return result
}

export function scheduleSave(delay = 800){
  if (!current) return
  if (saveTimer !== null) clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    saveTimer = null
    void saveNow()
  }, delay)
}

export async function flush(){
  if (saveTimer !== null){ clearTimeout(saveTimer); saveTimer = null }
  if (current) await saveNow(true)
}

export async function closeProject(){
  if (!current) return
  await flush()
  try {
    if (app?.is3D()) await app.setView('2d')
  } catch {}
  desktop().notifyProjectState(false)
  document.body.classList.add('pj-mode')
  document.title = tr('项目库', 'Project Library') + ' — ' + tr('立家', 'Lihome')
  current = null
  status = ''
  hooks?.onClosed()
}

export async function rename(name: string){
  if (!current) return
  const next = name.trim().slice(0, 80)
  if (!next || next === current.meta.name){
    updateChrome()
    return
  }
  current.meta.name = next
  updateChrome()
  const meta = await desktop().projects.rename(current.meta.id, next)
  if (meta) current.meta = meta
}

export async function exportProjectFile(scope: 'all' | 'floor' = 'all'){
  if (!current) return
  try {
    const level = getLevel()
    const file = projectFileOf({
      ...current,
      activeLevelId: level.id,
      levels: current.levels.map(floor => floor.id === level.id ? {...level,plan:state} : floor)
    },scope)
    const bytes = new TextEncoder().encode(JSON.stringify(file, null, 2))
    const title = scope === 'floor' ? tr('导出户型', 'Export Floor Plan') : tr('导出全部', 'Export All')
    const res = await desktop().saveFile(`${file.name || 'floor-plan'}.json`, bytes, 'json', title)
    if (!res.saved && res.error) toast(tr('导出失败', 'Export failed'))
  } catch {
    toast(tr('导出失败', 'Export failed'))
  }
}

window.addEventListener('pagehide', () => {
  // Best-effort for renderer reloads; the main-process close handshake is the
  // guaranteed path for normal quit/window close.
  if (current) void saveNow(true)
})

export function getCurrent(): ProjectDoc | null { return current }
export function getApp(): AppModule | null { return app }
export function hasProject(): boolean { return !!current }
export function updateLanguage(_lang: Lang){ updateChrome() }

function toast(msg: string){
  const t = document.querySelector('#toast') as HTMLElement | null
  if (!t) return
  t.textContent = msg
  t.classList.add('show')
  setTimeout(() => t.classList.remove('show'), 1800)
}