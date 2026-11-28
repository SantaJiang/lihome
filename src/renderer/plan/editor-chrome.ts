import type { PlanTransform } from '../core/plan-transform'

/** Move existing controls so their shortcuts, state and native-menu handlers remain shared. */
export function installEditorChrome(
  setTool: (tool: 'wall' | 'opening') => void,
  transformPlan: (transform: PlanTransform) => void
): () => void {
  const header = document.querySelector<HTMLElement>('.app > header')!
  const stage = document.querySelector<HTMLElement>('#stage')!
  if (header.classList.contains('editor-header')) return () => {}

  const get = (id: string) => document.getElementById(id)!
  const groupOf = (id: string) => get(id).parentElement!
  const make = (tag: 'div' | 'details' | 'summary' | 'button', className: string) => {
    const el = document.createElement(tag)
    el.className = className
    return el
  }

  header.classList.add('editor-header')
  header.append(get('viewSeg'),get('paneBtns'))
  get('tgLib').textContent = '素材库'
  get('tgLib').dataset.en = 'Library'
  get('tgPanel').textContent = '属性'
  get('tgPanel').dataset.en = 'Properties'

  const fileMenu = groupOf('exportJson').closest<HTMLElement>('details')!
  for (const duplicate of [header.querySelector<HTMLElement>('.brand')!, header.querySelector<HTMLElement>('.spacer')!,
    groupOf('undo'), get('langSel'), get('fullscreen'), fileMenu]) duplicate.hidden = true

  const stack = make('div','editor-tools')
  const tools = make('div','editor-tool-row')
  tools.setAttribute('role','group')
  const display = document.createElement('details')
  display.id = 'editorDisplay'
  display.className = 'editor-display'
  const summary = make('summary','btn')
  summary.dataset.en = 'Display'
  summary.textContent = '显示'
  const popover = make('div','editor-display-panel')
  const camera = groupOf('vIso')
  const lighting = groupOf('sun').closest<HTMLElement>('.grp')!
  const cut = document.querySelector<HTMLElement>('[data-cut]')!.parentElement!
  popover.append(get('layers'),camera,get('toggles3d'),lighting)
  display.append(summary,popover)

  const transform = document.createElement('details')
  transform.id = 'editorTransform'
  transform.className = 'editor-display only2d'
  const transformTitle = make('summary','btn')
  transformTitle.dataset.en = 'Mirror & rotate'
  transformTitle.textContent = '镜像与旋转'
  const transformPanel = make('div','editor-display-panel editor-transform-panel')
  for (const [key,zh,en] of [
    ['mirrorHorizontal','左右镜像','Mirror left–right'],
    ['mirrorVertical','上下镜像','Mirror top–bottom'],
    ['rotateLeft','向左旋转 90°','Rotate left 90°'],
    ['rotateRight','向右旋转 90°','Rotate right 90°'],
    ['rotateHalf','旋转 180°','Rotate 180°']
  ] as const){
    const button = document.createElement('button')
    button.className = 'btn'
    button.dataset.planTransform = key
    button.dataset.en = en
    button.textContent = zh
    button.onclick = () => { transform.open = false; transformTitle.focus(); transformPlan(key) }
    transformPanel.append(button)
  }
  transform.append(transformTitle,transformPanel)

  const directTools = get('tools')
  for (const [key,zh,en] of [['wall','画墙','Draw wall'],['opening','门窗','Openings']] as const){
    const button = document.createElement('button')
    button.className = 'btn'
    button.dataset.tool = key
    button.dataset.en = en
    button.textContent = zh
    button.onclick = () => { display.open = false; setTool(key) }
    directTools.insertBefore(button,directTools.querySelector('[data-tool="demolish"]'))
  }
  directTools.querySelector<HTMLElement>('[data-tool="demolish"]')!.hidden = true
  tools.append(directTools,get('modes3d'),cut,display,transform)
  stack.append(tools,get('drawOpts'))
  stage.append(stack)

  const zoom = groupOf('zoomIn')
  zoom.classList.add('editor-zoom')
  zoom.setAttribute('role','group')
  get('s60').hidden = true
  get('s100').hidden = true
  stage.append(zoom)

  const menus = [display,transform]
  const closeMenus = () => menus.forEach(menu => { menu.open = false })
  document.addEventListener('pointerdown', event => {
    for (const menu of menus){
      if (menu.open && !menu.contains(event.target as Node)) menu.open = false
    }
  })
  document.addEventListener('keydown', event => {
    const menu = menus.find(item => item.open)
    if (event.key !== 'Escape' || !menu) return
    event.preventDefault()
    event.stopPropagation()
    closeMenus()
    menu.querySelector('summary')!.focus()
  }, true)
  return closeMenus
}
