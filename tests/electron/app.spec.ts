import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = process.cwd()

async function launch(): Promise<{ app: ElectronApplication; page: Page; dir: string; errors: string[] }> {
  const dir = mkdtempSync(join(tmpdir(), 'floorcraft-electron-'))
  const app = await electron.launch({
    args: process.platform === 'linux' ? ['--no-sandbox', '.'] : ['.'],
    cwd: root,
    env: { ...process.env, FLOORCRAFT_USER_DATA: dir, FLOORCRAFT_E2E: 'editor' }
  })
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  await page.waitForSelector('#gRooms .room')
  await page.waitForTimeout(400)
  return { app, page, dir, errors }
}

async function close(ctx: { app: ElectronApplication; dir: string }){
  await ctx.app.close()
  rmSync(ctx.dir, { recursive: true, force: true })
}

async function menuItem(app: ElectronApplication, path: string[]){
  await app.evaluate(({ Menu }, p) => {
    let items = Menu.getApplicationMenu()?.items ?? []
    let item = undefined
    for (const label of p){
      item = items.find((i) => i.label === label || i.label?.startsWith(label))
      if (!item) throw new Error(`menu item ${label} not found in ${items.map((i) => i.label).join('|')}`)
      items = item.submenu?.items ?? []
    }
    ;(item as any)?.click()
  }, path)
}


async function patchSave(app: ElectronApplication, path: string){
  await app.evaluate(({ dialog }, p) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath: p })) as typeof dialog.showSaveDialog
  }, path)
}

async function patchOpen(app: ElectronApplication, path: string){
  await app.evaluate(({ dialog }, p) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [p] })) as typeof dialog.showOpenDialog
  }, path)
}

async function waitFile(path: string, timeout = 15_000){
  const start = Date.now()
  while (Date.now() - start < timeout){
    if (existsSync(path) && statSync(path).size > 0) return
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error(`file not written: ${path}`)
}

test('app boots offline, loads the exact default plan, and runs 3D', async () => {
  const ctx = await launch()
  try {
    const info = await ctx.page.evaluate(() => ({
      url: location.href,
      rooms: document.querySelectorAll('#gRooms .room').length,
      furn: document.querySelectorAll('#gFurn .furn').length,
      lib: document.querySelectorAll('.item').length,
      node: typeof (window as any).require,
      process: typeof (window as any).process,
      desktop: !!window.desktop,
      view3d: !!window.View3D,
      lang: document.documentElement.lang
    }))
    expect(info).toMatchObject({ rooms: 13, furn: 46, lib: 244, desktop: true, view3d: true, lang: 'zh-CN' })
    expect(info.node).toBe('undefined')
    expect(info.process).toBe('undefined')

    const requests: string[] = []
    ctx.page.on('request', (r) => requests.push(r.url()))
    await ctx.page.keyboard.press('t')
    await ctx.page.waitForFunction(() => document.querySelector('#stage')?.classList.contains('is3d'), null, { timeout: 15_000 })
    await ctx.page.waitForTimeout(2500)
    expect(await ctx.page.evaluate(() => document.body.classList.contains('m3d'))).toBe(true)
    expect(requests.every((u) => u.startsWith('app://lihome/') || u.startsWith('data:') || u.startsWith('blob:'))).toBe(true)
    expect(ctx.errors).toEqual([])
  } finally {
    await close(ctx)
  }
})

test('native menu drives language, undo/redo, save and open', async () => {
  const ctx = await launch()
  const plan = join(ctx.dir, 'roundtrip.json')
  try {
    expect(await ctx.page.evaluate(() => document.querySelectorAll('#gFurn .furn').length)).toBe(46)
    expect(await ctx.page.title()).toContain('立家')

    await menuItem(ctx.app, ['语言', 'English'])
    await ctx.page.waitForTimeout(400)
    expect(await ctx.page.evaluate(() => document.documentElement.lang)).toBe('en')
    expect(await ctx.page.title()).toContain('Lihome')
    expect(await ctx.page.title()).not.toContain('立家')
    const labels = await ctx.app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.items.map((i) => i.label))
    expect(labels).toContain('File')
    expect(labels).not.toContain('文件')
    const help = await ctx.app.evaluate(({ Menu }) => {
      const menu = Menu.getApplicationMenu()
      return menu?.items.find((item) => item.label === 'Help')?.submenu?.items.map((item) => item.label)
    })
    expect(help).toContain('Open Source Licenses')

    await ctx.page.locator('.item[data-key="1:4"]').click()
    await ctx.page.waitForTimeout(200)
    expect(await ctx.page.locator('#gFurn .furn').count()).toBe(47)
    await menuItem(ctx.app, ['Edit', 'Undo'])
    await ctx.page.waitForTimeout(200)
    expect(await ctx.page.locator('#gFurn .furn').count()).toBe(46)
    await menuItem(ctx.app, ['Edit', 'Redo'])
    await ctx.page.waitForTimeout(1200) // let the project autosave debounce fire
    expect(await ctx.page.locator('#gFurn .furn').count()).toBe(47)

    await patchSave(ctx.app, plan)
    await menuItem(ctx.app, ['File', 'Export Floor Plan'])
    await waitFile(plan)
    const saved = JSON.parse(readFileSync(plan, 'utf8'))
    expect(saved.furniture).toHaveLength(47)


    await patchOpen(ctx.app, plan)
    await ctx.page.evaluate(() => { localStorage.removeItem('huxing-design-v1'); location.reload() })
    await ctx.page.waitForSelector('#gRooms .room')
    await ctx.page.waitForTimeout(1200)
    // The project library reopens the last project, so the 47-item layout survives.
    expect(await ctx.page.locator('#gFurn .furn').count()).toBe(47)
    await menuItem(ctx.app, ['File', 'Import Floor Plan'])
    await ctx.page.waitForTimeout(800)
    expect(await ctx.page.locator('#gFurn .furn').count()).toBe(47)
    expect(ctx.errors).toEqual([])
  } finally {
    await close(ctx)
  }
})

test('PNG export uses the native save path in 2D and 3D', async () => {
  const ctx = await launch()
  const png2d = join(ctx.dir, 'plan-2d.png')
  const png3d = join(ctx.dir, 'plan-3d.png')
  try {
    await patchSave(ctx.app, png2d)
    await menuItem(ctx.app, ['文件', '导出图片'])
    await waitFile(png2d, 30_000)
    const a = readFileSync(png2d)
    expect(a.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')

    await ctx.page.keyboard.press('t')
    await ctx.page.waitForFunction(() => document.querySelector('#stage')?.classList.contains('is3d'), null, { timeout: 15_000 })
    await ctx.page.waitForTimeout(2500)
    await patchSave(ctx.app, png3d)
    await menuItem(ctx.app, ['文件', '导出图片'])
    await waitFile(png3d, 30_000)
    const b = readFileSync(png3d)
    expect(b.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect(b.length).toBeGreaterThan(1000)
  } finally {
    await close(ctx)
  }
})

test('text inputs keep native undo instead of undoing furniture', async () => {
  const ctx = await launch()
  try {
    await ctx.page.locator('.item[data-key="0:0"]').click()
    await ctx.page.waitForTimeout(200)
    expect(await ctx.page.locator('#gFurn .furn').count()).toBe(47)
    await ctx.page.locator('#fName').fill('My Bed')
    await ctx.page.locator('#fName').press('Meta+z')
    await ctx.page.waitForTimeout(200)
    expect(await ctx.page.locator('#gFurn .furn').count()).toBe(47)
  } finally {
    await close(ctx)
  }
})

test('plan and language persist across restarts', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'floorcraft-persist-'))
  const launchIn = async () => {
    const app = await electron.launch({ args: process.platform === 'linux' ? ['--no-sandbox', '.'] : ['.'], cwd: root, env: { ...process.env, FLOORCRAFT_USER_DATA: dir, FLOORCRAFT_E2E: 'editor' } })
    const page = await app.firstWindow()
    await page.waitForSelector('#gRooms .room')
    await page.waitForTimeout(400)
    return { app, page }
  }
  let ctx = await launchIn()
  try {
    await ctx.page.locator('.item[data-key="1:4"]').click()
    await ctx.page.waitForTimeout(250)
    await menuItem(ctx.app, ['语言', 'English'])
    await ctx.page.waitForTimeout(400)
    expect(await ctx.page.evaluate(() => document.documentElement.lang)).toBe('en')
  } finally {
    await ctx.app.close()
  }
  ctx = await launchIn()
  try {
    expect(await ctx.page.evaluate(() => document.documentElement.lang)).toBe('en')
    expect(await ctx.page.locator('#gFurn .furn').count()).toBe(47)
    const labels = await ctx.app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.items.map((i) => i.label))
    expect(labels).toContain('File')
  } finally {
    await ctx.app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('window bounds are restored between launches', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'floorcraft-bounds-'))
  const launchAt = async () => {
    const app = await electron.launch({ args: process.platform === 'linux' ? ['--no-sandbox', '.'] : ['.'], cwd: root, env: { ...process.env, FLOORCRAFT_USER_DATA: dir, FLOORCRAFT_E2E: 'editor' } })
    const page = await app.firstWindow()
    await page.waitForSelector('#gRooms .room')
    return app
  }
  let app = await launchAt()
  let originalBounds: { width: number; height: number }
  try {
    originalBounds = await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0]
      w.unmaximize()
      w.setBounds({ x: 120, y: 140, width: 1120, height: 760 })
      return w.getNormalBounds()
    })
    await new Promise((r) => setTimeout(r, 500))
  } finally {
    await app.close()
  }
  app = await launchAt()
  try {
    const bounds = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds())
    // Fractional display scaling can round a DIP to a neighboring value.
    expect(Math.abs(bounds.width - originalBounds.width)).toBeLessThanOrEqual(1)
    expect(Math.abs(bounds.height - originalBounds.height)).toBeLessThanOrEqual(1)
  } finally {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
test('desktop editor keeps project controls in the header and contextual tools on the canvas', async () => {
  const ctx = await launch()
  try {
    const header = ctx.page.locator('.app > header')
    await expect(header.locator('#pjChrome')).toBeVisible()
    await expect(header.locator('#viewSeg')).toBeVisible()
    await expect(header.locator('#langSel')).toBeHidden()
    await expect(ctx.page.locator('#stage .editor-zoom')).toBeVisible()
    await ctx.page.locator('#stage [data-tool="opening"]').click()
    await expect(ctx.page.locator('#drawOpts')).toContainText('沿墙拖出位置和宽度')
    await ctx.page.locator('#editorDisplay summary').click()
    await expect(ctx.page.locator('#layers [data-layer="grid"]')).toBeVisible()
    await ctx.page.locator('#viewSeg [data-view="3d"]').click()
    await expect(ctx.page.locator('#modes3d')).toBeVisible()
    await expect(ctx.page.locator('#tools')).toBeHidden()
    await expect(ctx.page.locator('#editorDisplay')).not.toHaveAttribute('open')
    await ctx.page.locator('#editorDisplay summary').click()
    await expect(ctx.page.locator('#toggles3d [data-t="night"]')).toBeVisible()
    await ctx.page.keyboard.press('Escape')
    await expect(ctx.page.locator('#editorDisplay')).not.toHaveAttribute('open')
    expect(ctx.errors).toEqual([])
  } finally {
    await close(ctx)
  }
})

test('native export saves the active custom floor or the whole project and imports the floor on a fresh profile', async () => {
  const source = await launch()
  const floorPath = join(source.dir,'exported-floor.json'), allPath = join(source.dir,'exported-all.json')
  let target: Awaited<ReturnType<typeof launch>> | undefined
  try {
    const { page,app } = source
    await menuItem(app,['文件','新建项目'])
    await page.locator('#pjConfirm').click()
    await page.waitForSelector('#pjChrome')
    await page.locator('#archGuideRect').click()
    await page.locator('#floorAdd').click()
    await expect(page.locator('.floor-tab.on')).toHaveText('2F')
    await page.locator('#archGuideRect').click()
    const coords = (x: number,y: number) => page.evaluate(([x,y]) =>
      (window.__floorcraft as any).toScreen(x,y) as {x:number;y:number},[x,y])
    await page.locator('#arch-window').click()
    const a = await coords(-600,-3000), b = await coords(700,-3000)
    await page.mouse.move(a.x,a.y)
    await page.mouse.down()
    await page.mouse.move(b.x,b.y,{steps:14})
    await page.mouse.up()
    await expect(page.locator('#gOpen [data-opening]').first()).toBeVisible()
    await page.locator('[data-libtab="furn"]').click()
    await page.locator('#libSearch').fill('书桌')
    await page.locator('.item[data-type="desk"]').first().click()
    await page.locator('#fName').fill('二楼书桌')
    await page.locator('#fName').blur()
    const activeId = await page.locator('.floor-tab.on').getAttribute('data-level')

    await patchSave(app,floorPath)
    await menuItem(app,['文件','导出户型'])
    await waitFile(floorPath)
    const floor = JSON.parse(readFileSync(floorPath,'utf8'))
    expect(floor.levels).toHaveLength(1)
    expect(floor).toMatchObject({format:'floorcraft-project',activeLevelId:activeId})
    expect(floor.levels[0]).toMatchObject({id:activeId,name:'2F',elevation:0,shell:{template:'custom'}})
    expect(floor.levels[0].shell.walls).toHaveLength(4)
    expect(floor.levels[0].shell.openings).toHaveLength(1)
    expect(floor.levels[0].plan.furniture).toMatchObject([{name:'二楼书桌'}])

    await patchSave(app,allPath)
    await menuItem(app,['文件','导出全部'])
    await waitFile(allPath)
    const all = JSON.parse(readFileSync(allPath,'utf8'))
    expect(all.levels).toHaveLength(2)
    expect(all.activeLevelId).toBe(activeId)
    expect(all.levels[0].shell.openings).toHaveLength(0)
    expect(all.levels[1].shell).toEqual(floor.levels[0].shell)

    target = await launch()
    await patchOpen(target.app,allPath)
    await menuItem(target.app,['文件','导入全部'])
    await expect(target.page.locator('.floor-tab')).toHaveCount(2)
    await expect(target.page.locator('#pjName')).toHaveValue('未命名户型')
    await menuItem(target.app,['文件','导入户型'])
    await expect(target.page.locator('.floor-tab')).toHaveCount(1)
    await expect(target.page.locator('.floor-tab.on')).toHaveText('2F')
    await expect(target.page.locator('#pjName')).toHaveValue('未命名户型 - 2F')
    await expect(target.page.locator('#gOpen [data-opening]').first()).toBeVisible()
    const reopened = await target.page.evaluate(() => {
      const editor = (window as any).__floorcraft
      return {shell:editor.getShell(),plan:editor.state}
    })
    expect(reopened.shell.walls).toEqual(floor.levels[0].shell.walls)
    expect(reopened.shell.openings).toEqual(floor.levels[0].shell.openings)
    expect(reopened.plan.furniture).toEqual(floor.levels[0].plan.furniture)

    await patchOpen(target.app,floorPath)
    const beforeFloorImport = await target.page.evaluate(async () => (await window.desktop!.projects.list()).length)
    await menuItem(target.app,['文件','导入全部'])
    await expect.poll(() => target.page.evaluate(async () => (await window.desktop!.projects.list()).length)).toBe(beforeFloorImport + 1)
    await expect(target.page.locator('.floor-tab')).toHaveCount(1)
    await expect(target.page.locator('#pjName')).toHaveValue(floor.name)
    const fromFloorFile = await target.page.evaluate(() => {
      const editor = (window as any).__floorcraft
      return {shell:editor.getShell(),plan:editor.state}
    })
    expect(fromFloorFile.shell.walls).toEqual(floor.levels[0].shell.walls)
    expect(fromFloorFile.shell.openings).toEqual(floor.levels[0].shell.openings)
    expect(fromFloorFile.plan.furniture).toEqual(floor.levels[0].plan.furniture)
    const beforeSecondFloorImport = await target.page.evaluate(async () => (await window.desktop!.projects.list()).length)
    await menuItem(target.app,['文件','导入户型'])
    await expect.poll(() => target.page.evaluate(async () => (await window.desktop!.projects.list()).length)).toBe(beforeSecondFloorImport + 1)
    await expect(target.page.locator('.floor-tab')).toHaveCount(1)
    await expect(target.page.locator('#pjName')).toHaveValue(floor.name)
    await expect(target.page.locator('#gOpen [data-opening]').first()).toBeVisible()
    expect(source.errors).toEqual([])
    expect(target.errors).toEqual([])
  } finally {
    if (target) await close(target)
    await close(source)
  }
})
