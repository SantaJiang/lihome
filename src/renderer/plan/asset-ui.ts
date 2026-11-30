import { ARCHITECTURE_CATEGORIES, ASSET_EXTENSION, DEFAULT_ASSET_PACK, FURNITURE_CATEGORIES, MAX_ARCHIVE_BYTES, MAX_MODEL_BYTES, type AssetDraft, type AssetGroup, type AssetInput, type AssetRecord, type AssetYaw } from '../../shared/assets'
import { installedPacks, refreshAssetLibrary } from '../core/asset-library'
import { tr } from '../core/i18n'
import { esc } from '../core/html'

const api = () => window.desktop!.assets
const titleImport = () => tr('导入素材…', 'Import Assets…')
const titleExport = () => tr('导出此素材…', 'Export This Asset…')
const titleManage = () => tr('管理素材包', 'Manage Asset Packs')

type Notify = (message: string, kind?: 'error') => void
type Refresh = (group?: AssetGroup) => void

function errorMessage(error: unknown) {
  return (error as Error).message?.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '') ?? String(error)
}

function showDialog(title: string, body: string) {
  document.querySelector<HTMLDialogElement>('.asset-dialog')?.close()
  const dialog = document.createElement('dialog')
  dialog.className = 'asset-dialog'
  dialog.setAttribute('aria-labelledby', 'assetDialogTitle')
  dialog.innerHTML = `<h2 id="assetDialogTitle">${esc(title)}</h2>${body}`
  document.body.append(dialog)
  dialog.addEventListener('close', () => dialog.remove(), { once: true })
  dialog.querySelector('[data-close]')?.addEventListener('click', () => dialog.close())
  dialog.showModal()
  return dialog
}

function actions(primary?: string) {
  return `<div class="actions"><button class="btn" type="button" data-close>${tr('关闭','Close')}</button>
    ${primary ? `<button class="btn primary" type="submit">${primary}</button>` : ''}</div>`
}
const errorLine = '<p class="asset-error" role="alert" hidden></p>'

function setError(dialog: HTMLDialogElement, error: unknown) {
  const line = dialog.querySelector<HTMLElement>('.asset-error')!
  line.hidden = false
  line.textContent = errorMessage(error)
}

function submit(dialog: HTMLDialogElement, save: () => Promise<void>) {
  const form = dialog.querySelector('form')!
  const button = form.querySelector<HTMLButtonElement>('button[type=submit]')!
  const close = form.querySelector<HTMLButtonElement>('[data-close]')!
  dialog.addEventListener('cancel', event => { if (button.disabled) event.preventDefault() })
  form.onsubmit = async event => {
    event.preventDefault()
    if (button.disabled) return
    close.disabled = button.disabled = true
    try {
      await save()
      dialog.close()
    } catch (error) {
      setError(dialog, error)
      close.disabled = button.disabled = false
    }
  }
}

async function importAsset(input: AssetInput, refresh: Refresh, notify: Notify) {
  try {
    const inspection = await api().inspect(input)
    const save = async (draft?: AssetDraft) => {
      const result = await api().install(input, draft)
      if (result === 'installed') {
        await refreshAssetLibrary()
        const groups = inspection.kind === 'pack' ? new Set(inspection.items.map(item => item.group)) : undefined
        refresh(draft?.group ?? (groups?.size === 1 ? groups.values().next().value : undefined))
      }
      notify(result === 'installed' ? tr('素材已导入', 'Assets imported') : tr('此版本已安装', 'This version is already installed'))
    }
    if (inspection.kind === 'pack') {
      const { pack, items } = inspection
      const dialog = showDialog(titleImport(), `<form>
        <p><strong>${esc(tr(pack.zh,pack.en))}</strong> · v${pack.version} · ${tr(`${pack.count} 项素材`, `${pack.count} assets`)}</p>
        <ul class="asset-pack-preview">${items.map(item => `<li>${esc(tr(item.zh,item.en))}</li>`).join('')}</ul>
        ${errorLine}${actions(tr('导入', 'Import'))}</form>`)
      submit(dialog, () => save())
      return
    }
    const [{ parseModel, modelDimensions, scaledModel, disposeDraft }, { renderModelPreview }] = await Promise.all([
      import('../scene3d/external-models'), import('../scene3d/library-preview')
    ])
    const model = await parseModel(input.bytes)
    const dimensions = modelDimensions(model)
    const dialog = showDialog(titleImport(), `<form class="asset-model-form">
      <img class="asset-draft-preview" alt="${tr('模型预览','Model preview')}">
      <div class="form">
        <label class="full">${tr('名称','Name')}<input name="name" required maxlength="120"></label>
        <label class="full">${tr('分类','Category')}<select name="group">${[...FURNITURE_CATEGORIES,...ARCHITECTURE_CATEGORIES.slice(-2)].map(([id,zh,en]) =>
          `<option value="${id}">${tr(zh,en)}</option>`).join('')}</select></label>
        ${[['w','宽','Width'],['d','深','Depth'],['h','高','Height']].map(([key,zh,en],i) =>
          `<label>${tr(zh,en)} (mm)<input name="${key}" type="number" required min="1" max="30000" value="${dimensions[i]}"></label>`).join('')}
        <label>${tr('正面旋转','Rotate front')}<select name="yaw">${[0,90,180,270].map(angle =>
          `<option value="${angle}">${angle}°</option>`).join('')}</select></label>
        <label>${tr('离地偏移','Floor offset')} (mm)<input name="lift" type="number" required min="-30000" max="30000" value="0"></label>
      </div>${errorLine}${actions(tr('导入','Import'))}</form>`)
    dialog.addEventListener('close', () => disposeDraft(model), { once: true })
    const form = dialog.querySelector('form')!
    const inputFor = (name: string) => form.elements.namedItem(name) as HTMLInputElement
    inputFor('name').value = input.name.replace(/\.glb$/i, '').slice(0,120)
    const draft = (): AssetDraft => ({
      name: inputFor('name').value,
      group: inputFor('group').value as AssetGroup,
      dimensions: [inputFor('w').valueAsNumber, inputFor('d').valueAsNumber, inputFor('h').valueAsNumber],
      yaw: Number(inputFor('yaw').value) as AssetYaw,
      lift: inputFor('lift').valueAsNumber
    })
    const paint = () => {
      const { dimensions, yaw, lift } = draft()
      if (!dimensions.every(value => value >= 1 && value <= 30000) || !Number.isFinite(lift)) return
      try {
        const preview = scaledModel(model, dimensions, yaw, lift)
        dialog.querySelector('img')!.src = renderModelPreview(preview, 'draft', true)
      } catch (error) { setError(dialog, error) }
    }
    let lastYaw: AssetYaw = 0
    inputFor('yaw').onchange = () => {
      const { yaw } = draft()
      if (yaw % 180 !== lastYaw % 180) {
        const w = inputFor('w')
        const d = inputFor('d')
        ;[w.value, d.value] = [d.value, w.value]
      }
      lastYaw = yaw
    }
    inputFor('group').value = 'decor'
    form.addEventListener('change', paint)
    submit(dialog, () => save(draft()))
    paint()
  } catch (error) {
    showDialog(titleImport(), `<p class="asset-error" role="alert">${esc(errorMessage(error))}</p>${actions()}`)
  }
}

function manage(refresh: Refresh) {
  const dialog = showDialog(titleManage(), `
    <ul class="asset-pack-list">${installedPacks.map(pack => `<li data-pack="${esc(pack.id)}">
      <span><strong>${esc(tr(pack.zh,pack.en))}</strong><small>v${pack.version} · ${tr(`${pack.count} 项素材`, `${pack.count} assets`)}</small></span>
      <button class="btn" data-export-pack>${tr('导出整包…','Export Pack…')}</button>
      ${pack.id === DEFAULT_ASSET_PACK ? '' : `<button class="btn danger" data-remove>${tr('移除','Remove')}</button>`}
      </li>`).join('')}</ul>
    <button type="button" class="btn" data-update>${tr('导入更新…', 'Import Update…')}</button>${errorLine}${actions()}`)
  dialog.querySelectorAll<HTMLElement>('[data-pack]').forEach(row => {
    const id = row.dataset.pack!
    row.querySelector('[data-export-pack]')?.addEventListener('click', async () => {
      try {
        const result = await api().exportPack(id, tr('导出素材包','Export Asset Pack'))
        if (result.error) setError(dialog, result.error)
      } catch (error) { setError(dialog,error) }
    })
    row.querySelector('[data-remove]')?.addEventListener('click', async () => {
      if (!confirm(tr('从素材库移除这个素材包？已放置的物品仍会保留。','Remove this pack from the library? Placed items will be kept.'))) return
      try {
        await api().remove(id)
        await refreshAssetLibrary()
        refresh()
        row.remove()
      } catch (error) { setError(dialog,error) }
    })
  })
  return dialog
}

let closeMenu: (() => void) | undefined

export function assetContextMenu(event: MouseEvent | KeyboardEvent, record: AssetRecord, card: HTMLElement, notify: Notify) {
  event.preventDefault()
  closeMenu?.()
  const menu = document.createElement('div')
  menu.className = 'asset-context-menu'
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = titleExport()
  menu.append(button)
  document.body.append(menu)
  const origin = card.getBoundingClientRect()
  const x = event instanceof MouseEvent ? event.clientX : origin.left
  const y = event instanceof MouseEvent ? event.clientY : origin.bottom
  menu.style.left = `${Math.max(0,Math.min(x,innerWidth-menu.offsetWidth-8))}px`
  menu.style.top = `${Math.max(0,Math.min(y,innerHeight-menu.offsetHeight-8))}px`
  const outside = (e: PointerEvent) => { if (!menu.contains(e.target as Node)) closeMenu?.() }
  const escape = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    closeMenu?.()
    card.focus()
  }
  closeMenu = () => {
    menu.remove()
    document.removeEventListener('pointerdown',outside,true)
    document.removeEventListener('keydown',escape,true)
    closeMenu = undefined
  }
  document.addEventListener('pointerdown',outside,true)
  document.addEventListener('keydown',escape,true)
  button.onclick = async () => {
    closeMenu?.()
    card.focus()
    try {
      const result = await api().export(record.ref, titleExport())
      if (result.error) notify(result.error,'error')
    } catch (error) { notify(errorMessage(error),'error') }
  }
  button.focus()
}

export const assetToolbar = () => `<div class="asset-actions">
  <button type="button" class="btn" data-import-asset>${titleImport()}</button>
  <button type="button" class="btn" data-manage-assets>${titleManage()}</button>
</div>`

export function bindAssetToolbar(lib: HTMLElement, refresh: Refresh, notify: Notify) {
  const open = async () => {
    try {
      const chosen = await api().choose(titleImport())
      if (chosen) await importAsset(chosen, refresh, notify)
    } catch (error) { notify(errorMessage(error),'error') }
  }
  lib.querySelector<HTMLButtonElement>('[data-import-asset]')!.onclick = open
  lib.querySelector<HTMLButtonElement>('[data-manage-assets]')!.onclick = () => {
    const dialog = manage(refresh)
    dialog.querySelector('[data-update]')!.addEventListener('click', () => { dialog.close(); void open() })
  }
  lib.ondragover = event => {
    if (!event.dataTransfer?.types.includes('Files')) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }
  lib.ondrop = async event => {
    if (!event.dataTransfer?.types.includes('Files')) return
    event.preventDefault()
    const file = event.dataTransfer.files[0]
    if (!file) return
    const glb = /\.glb$/i.test(file.name)
    if (!glb && !file.name.toLowerCase().endsWith('.' + ASSET_EXTENSION)) {
      notify(tr('请选择素材包或 GLB 模型','Choose an asset pack or GLB model'),'error')
      return
    }
    if (file.size > (glb ? MAX_MODEL_BYTES : MAX_ARCHIVE_BYTES)) {
      notify(tr('素材文件过大','Asset file is too large'),'error')
      return
    }
    try { await importAsset({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) },refresh,notify) }
    catch (error) { notify(errorMessage(error),'error') }
  }
}
