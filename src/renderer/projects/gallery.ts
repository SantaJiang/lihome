import './gallery.css'
import type { Lang, ProjectMeta, ProjectStartup } from '../../shared/types'
import { LANG, setLangCode, tr } from '../core/i18n'
import { esc } from '../core/html'
import { projectFileOf } from './factory'
import { shellPreviewSVG } from './preview'

export interface GalleryCallbacks {
  open(id: string): Promise<void>
  create(template: 'blank' | 'sample', name: string): Promise<void>
  importFile(scope: 'all' | 'floor'): Promise<void>
  language(lang: Lang): void
}

type ModalState =
  | { kind: 'new'; template: 'blank' | 'sample' }
  | { kind: 'rename'; id: string; name: string }
  | { kind: 'delete'; id: string; name: string }
  | null

const SORTS: { key: 'updated' | 'created' | 'name'; zh: string; en: string }[] = [
  { key: 'updated', zh: '最近修改', en: 'Recently updated' },
  { key: 'created', zh: '创建时间', en: 'Created' },
  { key: 'name', zh: '名称', en: 'Name' }
]

function toast(msg: string){
  const t = document.querySelector('#toast') as HTMLElement | null
  if (!t) return
  t.textContent = msg
  t.classList.add('show')
  setTimeout(() => t.classList.remove('show'), 1800)
}

function fmtTime(ts: number): string {
  const diff = Date.now() - ts
  if (diff < 60_000) return tr('刚刚', 'Just now')
  if (diff < 3_600_000) return tr(`${Math.floor(diff / 60_000)} 分钟前`, `${Math.floor(diff / 60_000)} min ago`)
  if (diff < 86_400_000) return tr(`${Math.floor(diff / 3_600_000)} 小时前`, `${Math.floor(diff / 3_600_000)} h ago`)
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export class Gallery {
  private cb: GalleryCallbacks
  private root: HTMLElement | null = null
  private projects: ProjectMeta[] = []
  private q = ''
  private sort: 'updated' | 'created' | 'name' = 'updated'
  private modal: ModalState = null
  private blobUrls = new Set<string>()
  private renderToken = 0
  private thumbObserver?: IntersectionObserver

  constructor(cb: GalleryCallbacks){
    this.cb = cb
  }

  setProjects(list: ProjectMeta[]){ this.projects = list }

  show(startup?: ProjectStartup){
    if (startup){
      this.projects = startup.projects
      if (startup.language && startup.language !== LANG){
        setLangCode(startup.language)
      }
    }
    this.ensureRoot()
    document.body.classList.add('pj-mode')
    this.render()
    void this.refresh()
  }

  hide(){
    document.body.classList.remove('pj-mode')
    if (this.root) this.root.style.display = 'none'
    this.modal = null
    this.revokeThumbs()
  }

  async refresh(){
    try {
      this.projects = await window.desktop!.projects.list()
      if (document.body.classList.contains('pj-mode')) this.render()
    } catch {}
  }

  showNew(template: 'blank' | 'sample' = 'blank'){
    this.ensureRoot()
    document.body.classList.add('pj-mode')
    this.modal = { kind: 'new', template }
    this.render()
  }

  setLanguage(l: Lang){
    this.setLang(l)
  }

  private ensureRoot(){
    if (this.root) return
    this.root = document.createElement('div')
    this.root.id = 'pj'
    document.body.appendChild(this.root)
  }

  private revokeThumbs(){
    this.thumbObserver?.disconnect()
    for (const u of this.blobUrls) URL.revokeObjectURL(u)
    this.blobUrls.clear()
  }

  private filtered(): ProjectMeta[] {
    const q = this.q.trim().toLowerCase()
    const list = this.projects.filter((p) => !q || p.name.toLowerCase().includes(q))
    return list.sort((a, b) => {
      if (this.sort === 'name') return a.name.localeCompare(b.name)
      if (this.sort === 'created') return b.createdAt - a.createdAt
      return b.updatedAt - a.updatedAt
    })
  }

  private render(){
    if (!this.root) return
    document.title = tr('立家', 'Lihome')
    this.revokeThumbs()
    this.renderToken++
    this.root.innerHTML = `
      <div class="pj-head">
        <div class="pj-brand"><span class="pj-mark"></span><span>${esc(tr('立家', 'Lihome'))}</span></div>
        <input class="pj-search" id="pjSearch" placeholder="${esc(tr('搜索项目…', 'Search projects…'))}" value="${esc(this.q)}">
        <select class="pj-select" id="pjSort">
          ${SORTS.map((s) => `<option value="${s.key}" ${s.key === this.sort ? 'selected' : ''}>${esc(tr(s.zh, s.en))}</option>`).join('')}
        </select>
        <div class="grp" id="pjLangs">
          <button class="btn chip ${LANG === 'zh' ? 'on' : ''}" data-lang="zh">简</button>
          <button class="btn chip ${LANG === 'zht' ? 'on' : ''}" data-lang="zht">繁</button>
          <button class="btn chip ${LANG === 'en' ? 'on' : ''}" data-lang="en">EN</button>
        </div>
        <button class="btn" data-import="all">${esc(tr('导入全部…', 'Import All…'))}</button>
        <button class="btn" data-import="floor">${esc(tr('导入户型…', 'Import Floor Plan…'))}</button>
        <button class="btn primary" id="pjNewBtn">＋ ${esc(tr('新建项目', 'New project'))}</button>
      </div>
      <div class="pj-main">
        ${this.projects.length === 0 ? this.hero() : this.grid(this.filtered())}
      </div>
      <div class="pj-modal ${this.modal ? 'show' : ''}" id="pjModal">${this.modalHTML()}</div>`
    this.bind()
    this.observeThumbs()
  }

  private hero(){
    return `
      <div class="pj-hero">
        <h1>${esc(tr('欢迎使用 立家', 'Welcome to Lihome'))}</h1>
        <div class="pj-templates">
          <button class="pj-template" data-template="blank">
            <span class="pj-ico">◫</span>
            <b>${esc(tr('空白户型', 'Blank plan'))}</b>
          </button>
          <button class="pj-template" data-template="sample">
            <span class="pj-ico">⌂</span>
            <b>${esc(tr('示例户型', 'Sample plan'))}</b>
          </button>
        </div>
        <p style="margin-top:22px"><button class="btn" data-import="all">${esc(tr('导入全部…', 'Import All…'))}</button>
        <button class="btn" data-import="floor">${esc(tr('导入户型…', 'Import Floor Plan…'))}</button></p>
      </div>`
  }

  private grid(list: ProjectMeta[]){
    if (!list.length){
      return `<div class="pj-empty">${esc(tr('没有匹配的项目', 'No matching projects'))}</div>`
    }
    return `
      <div class="pj-section-head"><h2>${esc(tr('我的项目', 'My Projects'))}</h2><span>${list.length}</span></div>
      <div class="pj-grid">
        ${list.map((p) => `
          <article class="pj-card" data-open="${esc(p.id)}" tabindex="0">
            <div class="pj-thumb" data-thumb="${esc(p.id)}"><span style="color:#b9b0a0;font-size:30px">◫</span></div>
            <div class="pj-card-actions">
              <button class="btn" data-act="rename" data-id="${esc(p.id)}" title="${esc(tr('重命名', 'Rename'))}">✎</button>
              <button class="btn" data-act="dup" data-id="${esc(p.id)}" title="${esc(tr('创建副本', 'Duplicate'))}">⧉</button>
              <button class="btn" data-act="export" data-id="${esc(p.id)}" title="${esc(tr('导出全部', 'Export All'))}">⇩</button>
              <button class="btn" data-act="export-floor" data-id="${esc(p.id)}" title="${esc(tr('导出户型', 'Export Floor Plan'))}">⌂</button>
              <button class="btn danger" data-act="del" data-id="${esc(p.id)}" title="${esc(tr('删除', 'Delete'))}">×</button>
            </div>
            <div class="pj-card-body">
              <b title="${esc(p.name)}">${esc(p.name)}</b>
              <div class="pj-card-meta">
                <span>${esc(tr(`${p.levels} 层`, `${p.levels} floor${p.levels === 1 ? '' : 's'}`))}</span>
                <span>·</span><span>${p.furnitureCount} ${esc(tr('件', 'items'))}</span>
                <span>·</span><span>${p.area.toFixed(1)} m²</span>
                <span>·</span><span>${esc(fmtTime(p.updatedAt))}</span>
              </div>
            </div>
          </article>`).join('')}
      </div>`
  }

  private modalHTML(){
    if (!this.modal) return ''
    if (this.modal.kind === 'new'){
      return `<div class="pj-dialog" role="dialog" aria-modal="true">
        <h3>${esc(tr('新建项目', 'New project'))}</h3>
        <label class="pj-field">${esc(tr('项目名称', 'Project name'))}
          <input type="text" id="pjNameInput" maxlength="80" value="${esc(tr('未命名户型', 'Untitled plan'))}">
        </label>
        <div class="pj-tpl-row">
          <button class="pj-tpl ${this.modal.template === 'blank' ? 'on' : ''}" data-template="blank"><b>${esc(tr('空白户型', 'Blank plan'))}</b></button>
          <button class="pj-tpl ${this.modal.template === 'sample' ? 'on' : ''}" data-template="sample"><b>${esc(tr('示例户型', 'Sample plan'))}</b></button>
        </div>
        <div class="pj-actions"><button class="btn" id="pjCancel">${esc(tr('取消', 'Cancel'))}</button><button class="btn primary" id="pjConfirm">${esc(tr('创建', 'Create'))}</button></div>
      </div>`
    }
    if (this.modal.kind === 'rename'){
      return `<div class="pj-dialog" role="dialog" aria-modal="true">
        <h3>${esc(tr('重命名项目', 'Rename project'))}</h3>
        <label class="pj-field">${esc(tr('项目名称', 'Project name'))}
          <input type="text" id="pjNameInput" maxlength="80" value="${esc(this.modal.name)}">
        </label>
        <div class="pj-actions"><button class="btn" id="pjCancel">${esc(tr('取消', 'Cancel'))}</button><button class="btn primary" id="pjConfirm">${esc(tr('保存', 'Save'))}</button></div>
      </div>`
    }
    return `<div class="pj-dialog" role="dialog" aria-modal="true">
      <h3>${esc(tr('删除项目', 'Delete project'))}</h3>
      <p class="muted">${esc(tr(`确定删除「${this.modal.name}」吗？将移到回收站。`, `Delete “${this.modal.name}”? It will be moved to the trash.`))}</p>
      <div class="pj-actions"><button class="btn" id="pjCancel">${esc(tr('取消', 'Cancel'))}</button><button class="btn danger" id="pjConfirm">${esc(tr('删除', 'Delete'))}</button></div>
    </div>`
  }

  private bind(){
    const root = this.root!
    root.querySelector<HTMLInputElement>('#pjSearch')?.addEventListener('input', (e) => {
      this.q = (e.target as HTMLInputElement).value
      if (this.projects.length) this.renderGrid()
    })
    root.querySelector<HTMLSelectElement>('#pjSort')?.addEventListener('change', (e) => {
      this.sort = (e.target as HTMLSelectElement).value as typeof this.sort
      if (this.projects.length) this.renderGrid()
    })
    root.querySelector('#pjNewBtn')?.addEventListener('click', () => this.showNew('blank'))
    root.querySelectorAll<HTMLElement>('[data-import]').forEach((el) => {
      el.addEventListener('click', () => void this.cb.importFile(el.dataset.import === 'floor' ? 'floor' : 'all'))
    })
    root.querySelectorAll<HTMLElement>('[data-template]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        const t = el.dataset.template === 'sample' ? 'sample' : 'blank'
        if (this.modal) { this.modal = { kind: 'new', template: t }; this.render() }
        else this.showNew(t)
      })
    })
    root.querySelectorAll<HTMLElement>('[data-lang]').forEach((el) => {
      el.addEventListener('click', () => this.setLang(el.dataset.lang as Lang))
    })
    root.querySelector('#pjCancel')?.addEventListener('click', () => { this.modal = null; this.render() })
    root.querySelector('#pjConfirm')?.addEventListener('click', () => void this.confirm())
    root.querySelector('#pjModal')?.addEventListener('click', (e) => {
      if (e.target === root.querySelector('#pjModal')) { this.modal = null; this.render() }
    })
    this.bindGrid()
  }

  private renderGrid(){
    this.revokeThumbs()
    this.renderToken++
    this.root!.querySelector('.pj-main')!.innerHTML = this.grid(this.filtered())
    this.bindGrid()
    this.observeThumbs()
  }

  private bindGrid(){
    const root = this.root!
    root.querySelectorAll<HTMLElement>('[data-open]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('[data-act]')) return
        void this.cb.open(el.dataset.open!)
      })
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') void this.cb.open(el.dataset.open!)
      })
    })
    root.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        const id = el.dataset.id!
        const p = this.projects.find((x) => x.id === id)
        if (!p) return
        if (el.dataset.act === 'rename') this.modal = { kind: 'rename', id, name: p.name }
        else if (el.dataset.act === 'del') this.modal = { kind: 'delete', id, name: p.name }
        else if (el.dataset.act === 'dup') void this.duplicate(id)
        else if (el.dataset.act === 'export') void this.exportProject(id, 'all')
        else if (el.dataset.act === 'export-floor') void this.exportProject(id, 'floor')
        if (this.modal) this.render()
      })
    })

  }

  private async confirm(){
    const m = this.modal
    if (!m) return
    const input = this.root?.querySelector<HTMLInputElement>('#pjNameInput')
    if (m.kind === 'new'){
      const name = (input?.value || '').trim() || tr('未命名户型', 'Untitled plan')
      const template = m.template
      this.modal = null
      this.render()
      try { await this.cb.create(template, name) } catch { toast(tr('创建项目失败', 'Could not create project')) }
    } else if (m.kind === 'rename'){
      const name = (input?.value || '').trim()
      if (name){
        await window.desktop!.projects.rename(m.id, name)
      }
      this.modal = null
      await this.refresh()
    } else {
      const ok = await window.desktop!.projects.remove(m.id)
      if (!ok) toast(tr('删除失败', 'Could not delete'))
      this.modal = null
      await this.refresh()
    }
  }

  private async duplicate(id: string){
    await window.desktop!.projects.duplicate(id)
    await this.refresh()
  }

  private async exportProject(id: string, scope: 'all' | 'floor'){
    try {
      const doc = await window.desktop!.projects.read(id)
      if (!doc) return toast(tr('读取项目失败', 'Could not read project'))
      const file = projectFileOf(doc, scope)
      const title = scope === 'floor' ? tr('导出户型', 'Export Floor Plan') : tr('导出全部', 'Export All')
      const res = await window.desktop!.assets.exportProject(file, title)
      if (!res.saved && res.error) toast(tr('导出失败', 'Export failed'))
    } catch {
      toast(tr('导出失败', 'Export failed'))
    }
  }

  private setLang(l: Lang){
    if (!(l === 'zh' || l === 'zht' || l === 'en')) return
    setLangCode(l)
    window.desktop?.setLanguage(l)
    this.cb.language(l)
    this.render()
  }

  private observeThumbs(){
    const root = this.root!
    const token = this.renderToken
    const metadata = new Map(this.projects.map(project => [project.id, project]))
    const observer = new IntersectionObserver(entries => {
      if (token !== this.renderToken || this.thumbObserver !== observer) return
      for (const { target, isIntersecting } of entries){
        if (!isIntersecting || !(target instanceof HTMLElement)) continue
        observer.unobserve(target)
        const meta = metadata.get(target.dataset.thumb ?? '')
        if (meta) void this.hydrateThumb(target, meta, token)
      }
    }, {root, rootMargin:'200px 0px'})
    this.thumbObserver = observer
    root.querySelectorAll('[data-thumb]').forEach(el => observer.observe(el))
  }

  private async hydrateThumb(el: HTMLElement, meta: ProjectMeta, token: number){
    const current = () => token === this.renderToken && el.isConnected
    try {
      if (meta.thumbUpdatedAt){
        const bytes = await window.desktop!.projects.thumbnail(meta.id)
        if (!current()) return
        if (bytes){
          const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
          const url = URL.createObjectURL(new Blob([buf], { type: 'image/png' }))
          this.blobUrls.add(url)
          el.innerHTML = `<img src="${url}" alt="">`
          return
        }
      }
      const doc = await window.desktop!.projects.read(meta.id)
      if (doc && current()){
        const level = doc.levels.find(l => l.id === doc.activeLevelId) ?? doc.levels[0]
        el.innerHTML = shellPreviewSVG(level.shell)
      }
    } catch {}
  }
}
