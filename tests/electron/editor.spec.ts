import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = process.cwd()

async function launch(dir: string): Promise<{ app: ElectronApplication; page: Page; errors: string[] }> {
  const app = await electron.launch({
    args: process.platform === 'linux' ? ['--no-sandbox', '.'] : ['.'],
    cwd: root,
    env: { ...process.env, FLOORCRAFT_USER_DATA: dir }
  })
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  await page.waitForSelector('#pj, #pjChrome')
  return { app, page, errors }
}

async function createBlank(page: Page){
  await page.locator('.pj-template[data-template="blank"]').click()
  await page.waitForSelector('#pjNameInput')
  await page.locator('#pjConfirm').click()
  await page.waitForSelector('#pjChrome')
  await page.waitForTimeout(500)
}

function mapper(box: { x: number; y: number; width: number; height: number }){
  const bounds = { x: -4000, y: -3000, w: 8000, h: 6000 }
  const scale = Math.min(box.width / bounds.w, box.height / bounds.h)
  const ox = box.x + (box.width - bounds.w * scale) / 2
  const oy = box.y + (box.height - bounds.h * scale) / 2
  return (x: number, y: number) => ({ x: ox + (x - bounds.x) * scale, y: oy + (y - bounds.y) * scale })
}

const wallIds = (page: Page) => page.evaluate(() =>
  new Set([...document.querySelectorAll('#gWalls .wall')].map((e) => (e as HTMLElement).dataset.wall)).size)

async function dragPlan(page: Page, map: ReturnType<typeof mapper>, a: [number, number], b: [number, number]){
  const p = map(...a), q = map(...b)
  await page.mouse.move(p.x, p.y)
  await page.mouse.down()
  await page.mouse.move(q.x, q.y, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(250)
}

async function drawWall(page: Page, map: ReturnType<typeof mapper>, a: [number, number], b: [number, number]){
  const tool = page.locator('[data-tool="wall"]')
  if (await tool.getAttribute('aria-pressed') !== 'true') await tool.click()
  await dragPlan(page,map,a,b)
}

test('moving a bed shows live distances to the room’s inner wall faces', { tag: '@smoke' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lihome-wall-distances-'))
  const ctx = await launch(dir)
  try {
    const { page } = ctx
    await createBlank(page)
    await page.locator('#archGuideRect').click()
    await page.locator('[data-libtab="furn"]').click()
    await page.locator('#libSearch').fill('双人床 1.8m')
    await page.locator('.item[data-type="bed"]').click()
    const toScreen = (x: number, y: number) => page.locator('#plan').evaluate((el, [x, y]) => {
      const p = new DOMPoint(x, y).matrixTransform((el as SVGSVGElement).getScreenCTM()!)
      return { x: p.x, y: p.y }
    }, [x, y])
    const start = await toScreen(Number(await page.locator('#fX').inputValue()), Number(await page.locator('#fY').inputValue()))
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    const first = await toScreen(600, 400)
    await page.mouse.move(first.x, first.y)
    const distances = page.locator('.wall-distance text')
    await expect(distances).toHaveText(['X1 3580 mm', 'X2 2380 mm', 'Y1 2280 mm', 'Y2 1480 mm'])
    const second = await toScreen(900, 400)
    await page.mouse.move(second.x, second.y)
    await expect(distances).toHaveText(['X1 3880 mm', 'X2 2080 mm', 'Y1 2280 mm', 'Y2 1480 mm'])
    await page.mouse.up()
    await expect(distances).toHaveText(['X1 3880 mm', 'X2 2080 mm', 'Y1 2280 mm', 'Y2 1480 mm'])
    await expect(page.locator('#fX')).toHaveValue('900')
    await page.locator('[data-wall-distance="right"]').fill('2000')
    await page.locator('[data-wall-distance="right"]').blur()
    await expect(page.locator('#fX')).toHaveValue('980')
    await expect(page.locator('[data-wall-distance="left"]')).toHaveValue('3960')

    // A pointer-up in the same task as the final move must commit that move.
    const rapidStart = await toScreen(980,400), rapidEnd = await toScreen(1200,400)
    await page.mouse.move(rapidStart.x,rapidStart.y)
    await page.mouse.down()
    await page.locator('#plan').evaluate((plan, point) => {
      const input = {pointerId:1, pointerType:'mouse', clientX:point.x, clientY:point.y}
      plan.dispatchEvent(new PointerEvent('pointermove', input))
      plan.dispatchEvent(new PointerEvent('pointerup', input))
    },rapidEnd)
    await page.mouse.up()
    await expect(page.locator('#fX')).toHaveValue('1200')


    await page.locator('#libSearch').fill('书桌')
    await page.locator('.item[data-type="desk"]').first().click()
    const deskStart = await toScreen(Number(await page.locator('#fX').inputValue()),Number(await page.locator('#fY').inputValue()))
    await page.mouse.move(deskStart.x,deskStart.y)
    await page.mouse.down()
    const deskEnd = await toScreen(-800,700)
    await page.mouse.move(deskEnd.x,deskEnd.y)
    await expect(distances).toHaveText(['X1 2480 mm', 'X2 4080 mm', 'Y1 3280 mm', 'Y2 1880 mm'])
    await page.mouse.up()
    await page.locator('[data-wall-distance="bottom"]').fill('1735')
    await page.locator('[data-wall-distance="bottom"]').blur()
    await expect(page.locator('#fY')).toHaveValue('845')
    await expect(page.locator('[data-wall-distance="top"]')).toHaveValue('3425')
    await page.locator('[data-wall-distance="left"]').fill('9000')
    await page.locator('[data-wall-distance="left"]').blur()
    await expect(page.locator('#fX')).toHaveValue('-800')
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('architecture distances stay visible when a wall or window is selected and update during drag', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lihome-architecture-distances-'))
  const ctx = await launch(dir)
  try {
    const { page } = ctx
    await createBlank(page)
    await page.locator('#archGuideRect').click()
    await page.locator('#arch-wall-partition').click()
    const toScreen = (x: number,y: number) => page.locator('#plan').evaluate((el,[x,y]) => {
      const p = new DOMPoint(x,y).matrixTransform((el as SVGSVGElement).getScreenCTM()!)
      return {x:p.x,y:p.y}
    },[x,y])
    const startDrag = async (ax: number,ay: number,bx: number,by: number) => {
      const a = await toScreen(ax,ay), b = await toScreen(bx,by)
      await page.mouse.move(a.x,a.y)
      await page.mouse.down()
      await page.mouse.move(b.x,b.y,{steps:8})
    }
    const guide = (direction: string) => page.locator(`#gSel .wall-distance[data-direction="${direction}"] text`)
    await startDrag(-1000,500,1000,500)
    await page.mouse.up()
    await expect(guide('left')).toHaveText('X1 2880 mm')
    await expect(guide('top')).toHaveText('Y1 3320 mm')
    await startDrag(500,500,500,1000)
    const wallMid = page.locator('#gSel [data-handle="wall-mid"]')
    const y = Number(await wallMid.getAttribute('cy'))
    expect(y).toBeGreaterThan(950)
    await expect(guide('bottom')).toHaveText(`Y2 ${2880-y-60} mm`)
    await page.mouse.up()
    await expect(guide('right')).toHaveText('X2 2880 mm')

    await page.locator('#arch-window').click()
    await startDrag(-400,y,400,y)
    await page.mouse.up()
    await expect(guide('left')).toHaveText(/59[0-9] mm|60[0-9] mm/)
    await expect(guide('right')).toHaveText(/59[0-9] mm|60[0-9] mm/)
    await startDrag(0,y,200,y)
    await expect(guide('left')).toHaveText(/79[0-9] mm|80[0-9] mm/)
    await expect(guide('right')).toHaveText(/39[0-9] mm|40[0-9] mm/)
    await page.mouse.up()
    await expect(guide('top')).toBeVisible()

    await page.locator('[data-view="3d"]').click()
    await page.waitForFunction(() => !document.body.classList.contains('busy'))
    await expect(page.locator('.wall-distance-3d[data-direction="left"]')).toBeVisible()
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(dir,{recursive:true,force:true})
  }
})

test('blank project: draw walls, auto rooms, place a door, change height, persist', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'floorcraft-editor-'))
  const ctx = await launch(dir)
  try {
    await createBlank(ctx.page)
    const box = await ctx.page.locator('#plan').boundingBox()
    if (!box) throw new Error('no plan box')
    const map = mapper(box)

    await drawWall(ctx.page, map, [-3000, -2000], [3000, -2000])
    await drawWall(ctx.page, map, [3000, -2000], [3000, 2000])
    await drawWall(ctx.page, map, [3000, 2000], [-3000, 2000])
    await drawWall(ctx.page, map, [-3000, 2000], [-3000, -2000])

    expect(await wallIds(ctx.page)).toBe(4)
    expect(await ctx.page.locator('#gRooms .room').count()).toBe(1)

    // place a door on the top wall's left half
    await ctx.page.locator('#arch-door').click()
    await dragPlan(ctx.page, map, [-1950,-2000], [-1050,-2000])
    expect(await ctx.page.locator('#gOpen [data-opening]').count()).toBe(1)

    // select a solid part of the top wall and change its height
    await ctx.page.locator('[data-tool="select"]').click()
    const wallPt = map(-2500, -2000)
    await ctx.page.mouse.click(wallPt.x, wallPt.y)
    await ctx.page.waitForTimeout(300)
    expect(await ctx.page.locator('#wHeight').count()).toBe(1)
    await ctx.page.locator('#wHeight').fill('2400')
    await ctx.page.locator('#wHeight').blur()
    await ctx.page.waitForTimeout(500)
    expect(await ctx.page.locator('#wHeight').inputValue()).toBe('2400')

    // 3D renders without errors
    await ctx.page.keyboard.press('t')
    await ctx.page.waitForFunction(() => document.querySelector('#stage')?.classList.contains('is3d'), null, { timeout: 15_000 })
    await ctx.page.waitForTimeout(2500)
    expect(await ctx.page.evaluate(() => document.body.classList.contains('m3d'))).toBe(true)
    await ctx.page.locator('#editorDisplay summary').click()
    const snapBtn = ctx.page.locator('#snap3dBtn')
    expect(await snapBtn.count()).toBe(1)
    expect(await snapBtn.evaluate((el) => el.classList.contains('on'))).toBe(true)
    await snapBtn.click()
    expect(await snapBtn.evaluate((el) => el.classList.contains('on'))).toBe(false)
    await snapBtn.click()
    expect(await snapBtn.evaluate((el) => el.classList.contains('on'))).toBe(true)
    await ctx.page.keyboard.press('t')
    await ctx.page.waitForTimeout(1500)

    // close to gallery, thumbnail + persisted document
    await ctx.page.locator('#pjBack').click()
    await ctx.page.waitForSelector('.pj-card')
    await ctx.page.waitForTimeout(600)
    const projectsDir = join(dir, 'projects')
    const ids = readdirSync(projectsDir).filter((n) => !n.startsWith('.'))
    expect(ids.length).toBe(1)
    expect(existsSync(join(projectsDir, ids[0], 'thumb.png'))).toBe(true)

    // reopen from the card
    await ctx.page.locator('.pj-card').first().click()
    await ctx.page.waitForSelector('#pjChrome')
    await ctx.page.waitForTimeout(600)
    expect(await wallIds(ctx.page)).toBe(4)
    expect(await ctx.page.locator('#gOpen [data-opening]').count()).toBe(1)
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

async function launchSample(){
  const dir = mkdtempSync(join(tmpdir(), 'floorcraft-sample-'))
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
  await page.waitForTimeout(500)
  return { app, page, errors, dir }
}

test('dimension labels edit wall length and opening tools cancel cleanly', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'floorcraft-dim-'))
  const ctx = await launch(dir)
  try {
    await createBlank(ctx.page)
    const box = await ctx.page.locator('#plan').boundingBox()
    if (!box) throw new Error('no plan box')
    const map = mapper(box)
    await drawWall(ctx.page, map, [-3000, -2000], [3000, -2000])
    await drawWall(ctx.page, map, [3000, -2000], [3000, 2000])
    await drawWall(ctx.page, map, [3000, 2000], [-3000, 2000])
    await drawWall(ctx.page, map, [-3000, 2000], [-3000, -2000])

    // click the first dimension label, type a new length, Enter
    expect(await ctx.page.locator('#gDims .dim-edit').count()).toBeGreaterThan(0)
    await ctx.page.locator('#gDims .dim-edit').first().click()
    await ctx.page.waitForSelector('.dim-input')
    await ctx.page.locator('.dim-input').fill('5000')
    await ctx.page.locator('.dim-input').press('Enter')
    await ctx.page.waitForTimeout(700)
    expect(await ctx.page.locator('.dim-input').count()).toBe(0)
    expect(await ctx.page.locator('#gDims .dim-edit').first().textContent()).toContain('5000')

    // opening tool: same card toggles off, Done also closes, placement auto-exits
    await ctx.page.locator('[data-libtab="arch"]').click()
    await ctx.page.locator('#arch-window').click()
    expect(await ctx.page.locator('#drawOpts').isVisible()).toBe(true)
    expect(await ctx.page.locator('#drawDone').isVisible()).toBe(true)
    await ctx.page.locator('#arch-window').click()
    expect(await ctx.page.locator('#drawOpts').isVisible()).toBe(false)
    await ctx.page.locator('#arch-door').click()
    await ctx.page.locator('#drawDone').click()
    expect(await ctx.page.locator('#drawOpts').isVisible()).toBe(false)

    await ctx.page.locator('#arch-clerestory').click()
    await expect(ctx.page.locator('#doKind')).toHaveValue('clerestory')
    const wallPt = map(0, -2000)
    await ctx.page.mouse.click(wallPt.x, wallPt.y)
    await expect(ctx.page.locator('#gOpen [data-opening]')).toHaveCount(0)
    const a = map(600,-2000), b = map(-600,-2000)
    await ctx.page.mouse.move(a.x,a.y)
    await ctx.page.mouse.down()
    await ctx.page.mouse.move(b.x,b.y,{steps:6})
    await expect(ctx.page.locator('#gDraw > text')).toHaveText(/12[0-9][0-9] mm|119[0-9] mm/)
    await ctx.page.mouse.up()
    await expect(ctx.page.locator('#gOpen [data-opening]')).toHaveCount(1)
    await expect(ctx.page.locator('#oSill')).toHaveValue('1900')
    await expect(ctx.page.locator('#oHead')).toHaveValue('2550')
    expect(await ctx.page.locator('#drawOpts').isVisible()).toBe(false)
    expect(await ctx.page.locator('.arch-item.on').count()).toBe(0)
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('placed openings can be re-selected and dragged along their wall', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'floorcraft-opening-drag-'))
  const ctx = await launch(dir)
  try {
    await createBlank(ctx.page)
    const box = await ctx.page.locator('#plan').boundingBox()
    if (!box) throw new Error('no plan box')
    const map = mapper(box)
    await drawWall(ctx.page, map, [-3000, -2000], [3000, -2000])
    await drawWall(ctx.page, map, [3000, -2000], [3000, 2000])
    await drawWall(ctx.page, map, [3000, 2000], [-3000, 2000])
    await drawWall(ctx.page, map, [-3000, 2000], [-3000, -2000])
    await ctx.page.locator('#arch-window').click()
    await dragPlan(ctx.page, map, [-600,-2000], [600,-2000])

    // deselect via the room, then click the window band again
    const roomPt = map(0, 0)
    await ctx.page.mouse.click(roomPt.x, roomPt.y)
    await ctx.page.waitForTimeout(300)
    await ctx.page.locator('#gOpen [data-opening]').click()
    await ctx.page.waitForTimeout(300)
    expect(await ctx.page.locator('#panel input[disabled]').first().inputValue()).toBe('窗户')

    const before = await ctx.page.locator('#gOpen [data-opening]').boundingBox()
    if (!before) throw new Error('no opening box')
    await ctx.page.mouse.move(before.x + before.width / 2, before.y + before.height / 2)
    await ctx.page.mouse.down()
    await ctx.page.mouse.move(before.x + before.width / 2 + 100, before.y + before.height / 2, { steps: 10 })
    await ctx.page.mouse.up()
    await ctx.page.waitForTimeout(700)
    const after = await ctx.page.locator('#gOpen [data-opening]').boundingBox()
    if (!after) throw new Error('opening disappeared')
    expect(Math.abs(after.x - before.x)).toBeGreaterThan(20)
    expect(await ctx.page.locator('#panel input[disabled]').first().inputValue()).toBe('窗户')
    expect(await ctx.page.locator('#gRooms .room').count()).toBe(1)
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('doorway creates a door-sized gap without a leaf and keeps rooms separate', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'floorcraft-doorway-'))
  const ctx = await launch(dir)
  try {
    await createBlank(ctx.page)
    const box = await ctx.page.locator('#plan').boundingBox()
    if (!box) throw new Error('no plan box')
    const map = mapper(box)
    await drawWall(ctx.page, map, [-3000, -2000], [3000, -2000])
    await drawWall(ctx.page, map, [3000, -2000], [3000, 2000])
    await drawWall(ctx.page, map, [3000, 2000], [-3000, 2000])
    await drawWall(ctx.page, map, [-3000, 2000], [-3000, -2000])

    await ctx.page.locator('#arch-doorway').click()
    await dragPlan(ctx.page, map, [-520,-2000], [520,-2000])
    expect(await ctx.page.locator('#gOpen [data-opening]').count()).toBe(1)
    expect(await ctx.page.locator('#gRooms .room').count()).toBe(1)
    expect(await ctx.page.locator('#panel input[disabled]').first().inputValue()).toBe('门洞（无门）')
    expect(await ctx.page.locator('.arch-item.on').count()).toBe(0)

    // toggle the leaf on/off from the opening panel
    await ctx.page.locator('#oLeaf').click()
    await ctx.page.waitForTimeout(500)
    expect(await ctx.page.locator('#panel input[disabled]').first().inputValue()).toBe('门')
    await ctx.page.locator('#oLeaf').click()
    await ctx.page.waitForTimeout(500)
    expect(await ctx.page.locator('#panel input[disabled]').first().inputValue()).toBe('门洞（无门）')

    await expect(ctx.page.locator('#oHead')).toHaveValue('2100')
    await ctx.page.locator('#oFullHeight').click()
    await expect(ctx.page.locator('#panel input[disabled]').first()).toHaveValue('通高连通口')
    await expect(ctx.page.locator('#panel input[disabled]').nth(1)).toHaveValue('3000')
    await ctx.page.locator('#arch-arch').click()
    await dragPlan(ctx.page,map,[900,-2000],[2100,-2000])
    await expect(ctx.page.locator('#gOpen [data-opening]')).toHaveCount(2)
    await expect(ctx.page.locator('#panel input[disabled]').nth(1)).toHaveValue('3000')

    await ctx.page.keyboard.press('t')
    await ctx.page.waitForFunction(() => document.querySelector('#stage')?.classList.contains('is3d'), null, { timeout: 20_000 })
    await ctx.page.waitForTimeout(2200)
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('blank project can generate a starter shell from the architecture tab', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'floorcraft-onboard-'))
  const ctx = await launch(dir)
  try {
    await createBlank(ctx.page)
    await expect(ctx.page.locator('#gFurn .furn')).toHaveCount(0)
    await expect(ctx.page.locator('.floor-tab.on')).toHaveAttribute('title', /3000 mm/)
    await ctx.page.locator('#floorMore').click()
    await ctx.page.locator('[data-fa="height"]').click()
    await expect(ctx.page.locator('#editPromptInput')).toHaveValue('3000')
    await ctx.page.locator('#editPromptCancel').click()
    await ctx.page.locator('#archGuideRect').click()
    await ctx.page.waitForTimeout(1200)
    expect(await wallIds(ctx.page)).toBe(4)
    await expect(ctx.page.locator('#gWalls .wall-join')).toHaveCount(4)
    expect(await ctx.page.locator('#gRooms .room').count()).toBe(1)
    const topWall = await ctx.page.locator('#gWalls .wall').first().boundingBox()
    if (!topWall) throw new Error('No starter wall')
    await ctx.page.mouse.click(topWall.x + topWall.width / 2, topWall.y + topWall.height / 2)
    await expect(ctx.page.locator('#wHeight')).toHaveValue('3000')
    await ctx.page.locator('#viewSeg [data-view="3d"]').click()
    await expect(ctx.page.locator('#stage.is3d:not(.animating)')).toBeVisible()
    await ctx.page.locator('#modes3d [data-mode="walk"]').click()
    await expect(ctx.page.locator('#walkOverlay')).toBeVisible()
    await ctx.page.locator('#viewSeg [data-view="2d"]').click()
    await expect(ctx.page.locator('#stage')).not.toHaveClass(/is3d/)
    await ctx.page.locator('#floorAdd').click()
    await expect(ctx.page.locator('.floor-tab.on')).toHaveAttribute('title', /2F.*3000 mm/)
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the sample template converts to an editable shell on first structural edit', async () => {
  const ctx = await launchSample()
  try {
    ctx.page.on('dialog', (d) => void d.accept())
    const box = await ctx.page.locator('#plan').boundingBox()
    if (!box) throw new Error('no plan box')
    const bounds = { x: -1850, y: -1750, w: 15600, h: 14100 }
    const scale = Math.min(box.width / bounds.w, box.height / bounds.h)
    const ox = box.x + (box.width - bounds.w * scale) / 2
    const oy = box.y + (box.height - bounds.h * scale) / 2
    const map = (x: number, y: number) => ({ x: ox + (x - bounds.x) * scale, y: oy + (y - bounds.y) * scale })
    await ctx.page.locator('[data-libtab="arch"]').click()
    await ctx.page.locator('#arch-wall-ext').click()
    const a = map(5200, 5600), b = map(6800, 5600)
    await ctx.page.mouse.move(a.x, a.y)
    await ctx.page.mouse.down()
    await ctx.page.mouse.move(b.x, b.y, { steps: 8 })
    await ctx.page.mouse.up()
    await ctx.page.waitForTimeout(1200)
    expect(await wallIds(ctx.page)).toBeGreaterThan(4)
    expect(await ctx.page.locator('#gRooms .room').count()).toBeGreaterThan(0)
    expect(await ctx.page.locator('#gOpen [data-opening]').count()).toBeGreaterThan(0)
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(ctx.dir, { recursive: true, force: true })
  }
})

test('multiple floors keep independent walls and persist the active floor', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'floorcraft-floors-'))
  const ctx = await launch(dir)
  try {
    await createBlank(ctx.page)
    const box = await ctx.page.locator('#plan').boundingBox()
    if (!box) throw new Error('no plan box')
    const map = mapper(box)
    await drawWall(ctx.page, map, [-3000, -2000], [3000, -2000])
    await drawWall(ctx.page, map, [3000, -2000], [3000, 2000])
    await drawWall(ctx.page, map, [3000, 2000], [-3000, 2000])
    await drawWall(ctx.page, map, [-3000, 2000], [-3000, -2000])
    expect(await wallIds(ctx.page)).toBe(4)

    await ctx.page.locator('#floorAdd').click()
    await ctx.page.waitForTimeout(500)
    expect(await ctx.page.locator('.floor-tab').count()).toBe(2)
    expect(await ctx.page.locator('.floor-tab.on').textContent()).toContain('2F')
    expect(await wallIds(ctx.page)).toBe(0)

    await ctx.page.locator('.floor-tab').first().click()
    await ctx.page.waitForTimeout(500)
    expect(await wallIds(ctx.page)).toBe(4)
    expect(await ctx.page.locator('#gRooms .room').count()).toBe(1)

    await ctx.page.locator('.floor-tab').nth(1).click()
    await ctx.page.waitForTimeout(400)
    expect(await wallIds(ctx.page)).toBe(0)

    await ctx.page.locator('#pjBack').click()
    await ctx.page.waitForSelector('.pj-card')
    await ctx.page.waitForTimeout(600)
    await ctx.page.locator('.pj-card').first().click()
    await ctx.page.waitForSelector('#pjChrome')
    await ctx.page.waitForTimeout(600)
    expect(await ctx.page.locator('.floor-tab').count()).toBe(2)
    expect(await ctx.page.locator('.floor-tab.on').textContent()).toContain('2F')
    await ctx.page.locator('.floor-tab').first().click()
    await ctx.page.waitForTimeout(500)
    expect(await wallIds(ctx.page)).toBe(4)
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('wall endpoint and body dragging work', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'floorcraft-drag-'))
  const ctx = await launch(dir)
  try {
    await createBlank(ctx.page)
    const box = await ctx.page.locator('#plan').boundingBox()
    if (!box) throw new Error('no plan box')
    const map = mapper(box)
    await drawWall(ctx.page, map, [-3000, -2000], [3000, -2000])
    await drawWall(ctx.page, map, [3000, -2000], [3000, 2000])
    await drawWall(ctx.page, map, [3000, 2000], [-3000, 2000])
    await drawWall(ctx.page, map, [-3000, 2000], [-3000, -2000])

    await ctx.page.locator('[data-tool="select"]').click()
    const top = map(-2000, -2000)
    await ctx.page.mouse.click(top.x, top.y)
    await ctx.page.waitForTimeout(300)
    const lenBefore = Number(await ctx.page.locator('#wLength').inputValue())
    const handle = await ctx.page.locator('[data-handle="wall-a"]').first().boundingBox()
    if (!handle) throw new Error('no endpoint handle')
    const dest = map(-2400, -2000)
    await ctx.page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
    await ctx.page.mouse.down()
    await ctx.page.mouse.move(dest.x, dest.y, { steps: 10 })
    await ctx.page.mouse.up()
    await ctx.page.waitForTimeout(600)
    const lenAfter = Number(await ctx.page.locator('#wLength').inputValue())
    expect(Math.abs(lenAfter - lenBefore)).toBeGreaterThan(300)
    expect(await ctx.page.locator('#gRooms .room').count()).toBe(1)

    const roomBefore = await ctx.page.locator('#gRooms .room').first().getAttribute('points')
    const right = map(3000, 0)
    await ctx.page.mouse.click(right.x, right.y)
    await ctx.page.waitForTimeout(250)
    // Body drag: grab the selected wall along its length, away from the midpoint handle.
    await ctx.page.mouse.move(right.x, right.y + 60)
    await ctx.page.mouse.down()
    await ctx.page.mouse.move(right.x + 40, right.y + 60, { steps: 8 })
    await ctx.page.mouse.up()
    await ctx.page.waitForTimeout(600)
    const roomAfter = await ctx.page.locator('#gRooms .room').first().getAttribute('points')
    expect(roomAfter).not.toBe(roomBefore)
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('stairs cut the floor above and the all-floor 3D view works', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'floorcraft-allfloors-'))
  const ctx = await launch(dir)
  try {
    await createBlank(ctx.page)
    const box = await ctx.page.locator('#plan').boundingBox()
    if (!box) throw new Error('no plan box')
    const map = mapper(box)

    await ctx.page.locator('#floorAdd').click()
    await ctx.page.waitForTimeout(400)
    expect(await ctx.page.locator('.floor-tab.on').textContent()).toContain('2F')
    await drawWall(ctx.page, map, [-3000, -2000], [3000, -2000])
    await drawWall(ctx.page, map, [3000, -2000], [3000, 2000])
    await drawWall(ctx.page, map, [3000, 2000], [-3000, 2000])
    await drawWall(ctx.page, map, [-3000, 2000], [-3000, -2000])
    expect(await ctx.page.locator('#gRooms .room').count()).toBe(1)

    await ctx.page.locator('.floor-tab').first().click()
    await ctx.page.waitForTimeout(500)
    await drawWall(ctx.page, map, [-3000, -2000], [3000, -2000])
    await drawWall(ctx.page, map, [3000, -2000], [3000, 2000])
    await drawWall(ctx.page, map, [3000, 2000], [-3000, 2000])
    await drawWall(ctx.page, map, [-3000, 2000], [-3000, -2000])
    expect(await ctx.page.locator('#gRooms .room').count()).toBe(1)

    // place a staircase on 1F
    await ctx.page.locator('[data-libtab="arch"]').click()
    await ctx.page.locator('#arch-stairs').click()
    await ctx.page.waitForTimeout(300)
    expect(await ctx.page.locator('#gFurn .furn').count()).toBe(1)

    // 2F now shows the derived stairwell opening
    await ctx.page.locator('.floor-tab').nth(1).click()
    await ctx.page.waitForTimeout(600)
    expect(await ctx.page.locator('#gRooms rect[stroke-dasharray]').count()).toBeGreaterThan(0)

    await ctx.page.keyboard.press('t')
    await ctx.page.waitForFunction(() => document.querySelector('#stage')?.classList.contains('is3d'), null, { timeout: 20_000 })
    await ctx.page.waitForTimeout(2200)
    await ctx.page.locator('#editorDisplay summary').click()
    await ctx.page.locator('#allFloorsBtn').click()
    await ctx.page.waitForTimeout(1800)
    expect(await ctx.page.locator('#allFloorsBtn').evaluate((el) => el.classList.contains('on'))).toBe(true)
    expect(ctx.errors).toEqual([])
    await ctx.page.keyboard.press('t')
    await ctx.page.waitForTimeout(2600)
    expect(await ctx.page.evaluate(() => document.body.classList.contains('m3d'))).toBe(false)
    expect(await ctx.page.locator('#allFloorsBtn').evaluate((el) => el.classList.contains('on'))).toBe(false)
  } finally {
    await ctx.app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('diagonal walls and the arc midpoint handle work', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'floorcraft-arc-'))
  const ctx = await launch(dir)
  try {
    await createBlank(ctx.page)
    const box = await ctx.page.locator('#plan').boundingBox()
    if (!box) throw new Error('no plan box')
    const map = mapper(box)

    // Free-angle diagonal wall
    await ctx.page.locator('#dwOrtho').uncheck()
    await drawWall(ctx.page, map, [-3000, -2000], [3000, -1000])
    expect(await wallIds(ctx.page)).toBe(1)

    // Close the rest of the shell with orthogonal walls
    await ctx.page.locator('[data-tool="wall"]').click()
    await ctx.page.locator('#dwOrtho').check()
    await drawWall(ctx.page, map, [3000, -1000], [3000, 2000])
    await drawWall(ctx.page, map, [3000, 2000], [-3000, 2000])
    await drawWall(ctx.page, map, [-3000, 2000], [-3000, -2000])
    expect(await wallIds(ctx.page)).toBe(4)
    expect(await ctx.page.locator('#gRooms .room').count()).toBe(1)

    // select the horizontal bottom wall and bow it via the midpoint handle
    await ctx.page.locator('[data-tool="select"]').click()
    const p = map(0, 2000)
    await ctx.page.mouse.click(p.x, p.y)
    await ctx.page.waitForTimeout(300)
    const handle = await ctx.page.locator('[data-handle="wall-mid"]').first().boundingBox()
    if (!handle) throw new Error('no midpoint handle')
    const q = map(0, 2500)
    await ctx.page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
    await ctx.page.mouse.down()
    await ctx.page.mouse.move(q.x, q.y, { steps: 10 })
    await ctx.page.mouse.up()
    await ctx.page.waitForTimeout(600)
    expect(await ctx.page.locator('#wSag').count()).toBe(1)
    expect(Math.abs(Number(await ctx.page.locator('#wSag').inputValue()))).toBeGreaterThan(300)
    expect(await ctx.page.locator('#gRooms .room').count()).toBe(1)
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('wall multi-selection, exclusive join actions, and endpoint snap release', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lihome-wall-selection-'))
  const { app, page, errors } = await launch(dir)
  try {
    await createBlank(page)
    await page.locator('#archGuideRect').click()
    const point = async (x: number, y: number) => page.locator('#plan').evaluate((el, [x, y]) => {
      const p = new DOMPoint(x, y).matrixTransform((el as SVGSVGElement).getScreenCTM()!)
      return {x:p.x,y:p.y}
    },[x,y])
    async function dragBetween(from: [number,number], to: [number,number]){
      const a = await point(...from), b = await point(...to)
      await page.mouse.move(a.x,a.y)
      await page.mouse.down()
      await page.mouse.move(b.x,b.y,{steps:15})
      await page.mouse.up()
    }
    for (const [a,b] of [[[-3000,-700],[-1500,-700]],[[-850,-620],[1300,-620]]] as const){
      await page.locator('[data-tool="wall"]').click()
      await dragBetween([...a],[...b])
    }
    const click = async (x: number, y: number) => {
      const p = await point(x,y)
      await page.mouse.click(p.x,p.y)
    }
    const bind = page.locator('#fab [data-a="bind"]')
    const unbind = page.locator('#fab [data-a="detach"]')
    await click(-2300,-700)
    await expect(bind).toHaveCount(0)
    await expect(unbind).toHaveCount(0)
    const modifier = process.platform === 'darwin' ? 'Meta' : 'Control'
    await page.keyboard.down(modifier)
    await click(400,-620)
    await page.keyboard.up(modifier)
    await expect(bind).toBeVisible()
    await expect(unbind).toHaveCount(0)
    await bind.click()
    await expect(bind).toHaveCount(0)
    await expect(unbind).toBeVisible()
    await click(400,-650)
    await expect(unbind).toBeVisible()
    await unbind.click()
    await expect(unbind).toHaveCount(0)
    await expect(bind).toHaveCount(0)

    // Drag away, return almost to the join, and then release the magnet again.
    const selectedEnd = page.locator('#gSel [data-handle="wall-a"]')
    await dragBetween([400,-650],[1000,-650])
    await expect.poll(async () => Number(await selectedEnd.getAttribute('cx'))).toBeGreaterThan(-1000)
    const from = await point(1000,-650), near = await point(405,-645), away = await point(860,-650)
    await page.mouse.move(from.x,from.y)
    await page.mouse.down()
    await page.mouse.move(near.x,near.y,{steps:16})
    await expect(selectedEnd).toHaveAttribute('cx','-1500')
    await expect(selectedEnd).toHaveAttribute('cy','-700')
    await page.mouse.move(away.x,away.y,{steps:14})
    await expect.poll(async () => Number(await selectedEnd.getAttribute('cx'))).toBeGreaterThan(-1150)
    await page.mouse.up()
    expect(errors).toEqual([])
  } finally {
    await app.close()
    rmSync(dir,{recursive:true,force:true})
  }
})

test('select and delete a measurement, switch an item variant, copy/paste, and modifier-drag', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lihome-editor-commands-'))
  const {app,page,errors} = await launch(dir)
  try {
    await createBlank(page)
    await page.locator('#archGuideRect').click()
    const point = async (x: number, y: number) => page.locator('#plan').evaluate((el, [x, y]) => {
      const p = new DOMPoint(x, y).matrixTransform((el as SVGSVGElement).getScreenCTM()!)
      return {x:p.x,y:p.y}
    },[x,y])
    const a = await point(-900,-1700), b = await point(1050,-1700)
    await page.locator('[data-tool="measure"]').click()
    await page.mouse.move(a.x,a.y)
    await page.mouse.down()
    await page.mouse.move(b.x,b.y,{steps:8})
    await page.mouse.up()
    await expect(page.locator('#gMeasure [data-measure]')).toHaveCount(1)
    await page.mouse.click((a.x+b.x)/2,(a.y+b.y)/2)
    await expect(page.locator('#panel h3')).toHaveText('测量')
    await page.keyboard.press('Backspace')
    await expect(page.locator('#gMeasure [data-measure]')).toHaveCount(0)

    await page.locator('[data-libtab="furn"]').click()
    await page.locator('#libSearch').fill('书桌')
    await page.locator('.item[data-type="desk"]').first().click()
    const object = page.locator('#panel .form > label').first()
    await expect(object).toContainText('对象')
    const picker = object.locator('select')
    const field = (id: string) => page.locator(`#panel #${id}`)
    const checkDimensions = async (height: string) => {
      await expect(field('fW')).toHaveValue('1325')
      await expect(field('fD')).toHaveValue('710')
      await expect(field('fHeight')).toHaveValue(height)
      await expect(field('fX')).toHaveValue('600')
      await expect(field('fY')).toHaveValue('-300')
      await expect(field('fR')).toHaveValue('25')
    }
    for (const [id,value] of [['fW','1325'],['fD','710'],['fX','600'],['fY','-300'],['fR','25']]){
      await field(id).fill(value)
      await field(id).blur()
    }
    await expect(picker).toHaveValue('')
    await picker.selectOption({label:'双抽侧柜书桌'})
    await expect(page.locator('#fName')).toHaveValue('双抽侧柜书桌')
    await checkDimensions('745')
    await page.locator('#fHeight').fill('880')
    await page.locator('#fHeight').blur()
    await picker.selectOption({label:'电动升降桌'})
    await expect(page.locator('#fName')).toHaveValue('电动升降桌')
    await checkDimensions('880')
    const at = await point(Number(await page.locator('#fX').inputValue()),Number(await page.locator('#fY').inputValue()))
    await page.mouse.click(at.x,at.y)
    const modifier = process.platform === 'darwin' ? 'Meta' : 'Control'
    await page.keyboard.press(`${modifier}+c`)
    await page.keyboard.press(`${modifier}+v`)
    await expect(page.locator('#gFurn [data-fid]')).toHaveCount(2)
    await expect(page.locator('#fHeight')).toHaveValue('880')
    await page.keyboard.down(modifier)
    await page.mouse.move(at.x,at.y)
    await page.mouse.down()
    const to = await point(-850,1450)
    await page.mouse.move(to.x,to.y,{steps:10})
    await expect(page.locator('#gSel .wall-distance')).toHaveCount(4)
    await page.mouse.up()
    await page.keyboard.up(modifier)
    await expect(page.locator('#gFurn [data-fid]')).toHaveCount(3)
    await expect(page.locator('#fHeight')).toHaveValue('880')
    expect(errors).toEqual([])
  } finally {
    await app.close()
    rmSync(dir,{recursive:true,force:true})
  }
})

test('recess a wardrobe from the plan and keep it selectable in both views', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lihome-recess-'))
  const {app,page,errors} = await launch(dir)
  try {
    await createBlank(page)
    await page.locator('#archGuideRect').click()
    const point = async (x: number, y: number) => page.locator('#plan').evaluate((el, [x, y]) => {
      const p = new DOMPoint(x, y).matrixTransform((el as SVGSVGElement).getScreenCTM()!)
      return {x:p.x,y:p.y}
    },[x,y])
    await page.locator('[data-tool="wall"]').click()
    await page.locator('#dwKind').selectOption('n')
    const a = await point(-2350,-630), b = await point(2520,-630)
    await page.mouse.move(a.x,a.y)
    await page.mouse.down()
    await page.mouse.move(b.x,b.y,{steps:14})
    await page.mouse.up()
    await page.locator('[data-libtab="furn"]').click()
    await page.locator('#libSearch').fill('嵌入式衣柜')
    await page.locator('.item[data-type="builtinwardrobe"]').click()
    await page.locator('#placeRecess').click()
    const target = await point(0,-596)
    await page.mouse.click(target.x,target.y)
    await expect(page.locator('#gEmbedded [data-placement="recess"]')).toHaveCount(1)
    await expect(page.locator('#mountHeight')).toHaveValue('0')
    await page.locator('#fHeight').fill('2310')
    await page.locator('#fHeight').blur()
    await page.locator('[data-view="3d"]').click()
    await page.waitForFunction(() => document.body.classList.contains('m3d') && !document.body.classList.contains('busy'))
    await expect(page.locator('#view3d canvas')).toBeVisible()
    await expect(page.locator('[data-placement-status]')).toHaveText('已嵌入墙体')
    await page.locator('[data-view="2d"]').click()
    await page.waitForFunction(() => !document.querySelector('#stage')?.classList.contains('is3d'))
    await page.locator('#placeFloor').click()
    const floor = await point(-1300,1300)
    await page.mouse.click(floor.x,floor.y)
    await expect(page.locator('#gEmbedded [data-placement="recess"]')).toHaveCount(0)
    await expect(page.locator('#gFurn [data-placement="floor"]')).toHaveCount(1)
    expect(errors).toEqual([])
  } finally {
    await app.close()
    rmSync(dir,{recursive:true,force:true})
  }
})

test('ordinary wardrobe placement carves thick wall geometry and moving it restores the wall', async () => {
  const {app,page,errors,dir} = await launchSample()
  try {
    await page.locator('#pjBack').click()
    await page.locator('#pjNewBtn').click()
    await page.locator('#pjConfirm').click()
    await page.waitForSelector('#pjChrome')
    await page.locator('#archGuideRect').click()
    const point = (x: number, y: number) => page.evaluate(([x,y]) =>
      (window.__floorcraft as any).toScreen(x,y) as {x:number;y:number},[x,y])
    await page.locator('[data-tool="wall"]').click()
    await page.locator('#dwKind').selectOption('n')
    const a = await point(-2400,0), b = await point(2400,0)
    await page.mouse.move(a.x,a.y)
    await page.mouse.down()
    await page.mouse.move(b.x,b.y,{steps:12})
    await page.mouse.up()
    await page.locator('#wThick').fill('1000')
    await page.locator('#wThick').blur()
    await page.locator('[data-libtab="furn"]').click()
    await page.locator('#libSearch').fill('小衣柜')
    await page.locator('.item[data-type="wardrobe"]').click()
    for (const id of ['fX','fY']){
      await page.locator('#'+id).fill('0')
      await page.locator('#'+id).blur()
    }
    await expect(page.locator('[data-placement-status]')).toHaveText('落地')
    await page.locator('[data-view="3d"]').click()
    await page.waitForFunction(() => !document.body.classList.contains('busy') &&
      (window.View3D as any).testAnimationDone())
    const wallBetween = (from: number[],to: number[]) => page.evaluate(([a,b]) =>
      (window.View3D as any).testWallBetween(a,b) as boolean,[from,to])
    // The doors are inset into the wall. The room-facing cavity is open, and
    // the opposite face, the section above the wardrobe and the sides remain solid.
    expect(await wallBetween([0,1000,650],[0,1000,315])).toBe(false)
    expect(await wallBetween([0,1000,-650],[0,1000,-380])).toBe(true)
    expect(await wallBetween([0,2600,650],[0,2600,315])).toBe(true)
    expect(await wallBetween([1300,1000,650],[1300,1000,315])).toBe(true)
    await page.locator('#fY').fill('1500')
    await page.locator('#fY').blur()
    await expect.poll(() => wallBetween([0,1000,650],[0,1000,315])).toBe(true)
    expect(errors).toEqual([])
  } finally {
    await app.close()
    rmSync(dir,{recursive:true,force:true})
  }
})

test('resizing on the plan snaps at a neighbour and allows overlap after the cursor pulls through', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lihome-resize-snap-'))
  const {app,page,errors} = await launch(dir)
  try {
    await createBlank(page)
    await page.locator('#archGuideRect').click()
    await page.locator('[data-libtab="furn"]').click()
    const search = page.locator('#libSearch')
    const adjust = async (fields: [string,string][]) => {
      for (const [id,value] of fields){
        await page.locator('#'+id).fill(value)
        await page.locator('#'+id).blur()
      }
    }
    await search.fill('书桌')
    await page.locator('.item[data-type="desk"]').first().click()
    await adjust([['fW','1000'],['fD','600'],['fX','-1500'],['fY','0']])
    await search.fill('小衣柜')
    await page.locator('.item[data-type="wardrobe"]').click()
    await adjust([['fW','500'],['fD','600'],['fX','-300'],['fY','0']])
    const point = (x: number,y: number) => page.locator('#plan').evaluate((el,[x,y]) => {
      const p = new DOMPoint(x,y).matrixTransform((el as SVGSVGElement).getScreenCTM()!)
      return {x:p.x,y:p.y}
    },[x,y])
    const desk = await point(-1500,0)
    await page.mouse.click(desk.x,desk.y)
    const handle = await page.locator('#gSel rect[data-handle="size"]').boundingBox()
    if (!handle) throw new Error('resize handle is hidden')
    const sx = handle.x+handle.width/2, sy = handle.y+handle.height/2
    const edge = await point(-1000,300), wall = await point(-550,300)
    const contact = sx+wall.x-edge.x
    const guide = page.locator('#gSel [data-resize-snap="contact"]')
    await page.mouse.move(sx,sy)
    await page.mouse.down()
    await page.mouse.move(contact-2,sy,{steps:14})
    await expect(guide).toHaveCount(1)
    const snappedEdge = await guide.getAttribute('x1')
    await page.mouse.move(contact+6,sy,{steps:5})
    expect(await guide.getAttribute('x1')).toEqual(snappedEdge)
    await page.mouse.move(contact+25,sy,{steps:8})
    await expect(guide).toHaveCount(0)
    await page.mouse.up()
    const width = Number(await page.locator('#fW').inputValue())
    expect(width).toBeGreaterThan(1450)
    const center = Number(await page.locator('#fX').inputValue())
    expect(Math.abs(center-width/2+2000)).toBeLessThanOrEqual(.5)
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z')
    await expect(page.locator('#fW')).toHaveValue('1000')
    expect(errors).toEqual([])
  } finally {
    await app.close()
    rmSync(dir,{recursive:true,force:true})
  }
})

test('an embedded appliance bay opens the cabinet front and leaves room for an independent appliance', async () => {
  const {app,page,errors,dir} = await launchSample()
  try {
    await page.locator('#pjBack').click()
    await page.locator('#pjNewBtn').click()
    await page.locator('#pjConfirm').click()
    await page.waitForSelector('#pjChrome')
    await page.locator('#archGuideRect').click()
    await page.locator('[data-libtab="furn"]').click()

    async function add(type: string,name: string, fields: [string,string][]){
      await page.locator('#libSearch').fill(name)
      await page.locator(`.item[data-type="${type}"]`).first().click()
      for (const [id,value] of fields){
        await page.locator('#'+id).fill(value)
        await page.locator('#'+id).blur()
      }
      return page.evaluate(() => (window.__floorcraft as any).ui.sel.id as string)
    }
    const cabinet = await add('counter','橱柜',[['fW','2200'],['fD','600'],['fX','0'],['fY','0']])
    const bay = await add('applianceniche','嵌入式家电柜位',[['fX','0'],['fY','0']])
    await page.locator('[data-view="3d"]').click()
    await page.waitForFunction(() => !document.body.classList.contains('busy') &&
      (window.View3D as any).testAnimationDone())
    const along = (from: number[],to: number[]) => page.evaluate(([a,b]) =>
      (window.View3D as any).testFurnitureAlong(a,b) as string[],[from,to])

    expect(await along([0,350,700],[0,350,-220])).toEqual([])
    expect(await along([0,350,700],[0,350,-310])).toContain(bay)
    expect(await along([0,835,700],[0,835,0])).toContain(cabinet)
    expect(await along([650,350,700],[650,350,0])).toContain(cabinet)
    const oven = await add('oven','嵌入式烤箱',[['fD','500'],['fX','0'],['fY','0']])
    expect(await along([0,350,700],[0,350,0])).toEqual([oven])
    expect(errors).toEqual([])
  } finally {
    await app.close()
    rmSync(dir,{recursive:true,force:true})
  }
})

test('a single-bowl kitchen sink cuts an opening in the mounted worktop', async () => {
  const {app,page,errors,dir} = await launchSample()
  try {
    await page.locator('#pjBack').click()
    await page.locator('#pjNewBtn').click()
    await page.locator('#pjConfirm').click()
    await page.waitForSelector('#pjChrome')
    await page.locator('#archGuideRect').click()
    await page.locator('[data-libtab="furn"]').click()
    const search = page.locator('#libSearch')
    await search.fill('橱柜台面')
    await page.locator('.item[data-type="counter"]').click()
    for (const id of ['fX','fY']){
      await page.locator('#'+id).fill('0')
      await page.locator('#'+id).blur()
    }
    const selectedId = () => page.evaluate(() => (window.__floorcraft as any).ui.sel.id as string)
    const cabinet = await selectedId()
    await search.fill('单口水槽')
    await page.locator('.item[data-type="ksinksingle"]').click()
    await expect(page.locator('#fName')).toHaveValue('单槽水槽')
    await expect(page.locator('#fW')).toHaveValue('620')
    const sink = await selectedId()
    await page.locator('#placeSurface').click()
    const center = await page.evaluate(() => (window.__floorcraft as any).toScreen(0,0) as {x:number;y:number})
    await page.mouse.click(center.x,center.y)
    await expect(page.locator('[data-placement-status="surface"]')).toContainText('橱柜台面')
    await page.locator('[data-view="3d"]').click()
    await page.waitForFunction(() => !document.body.classList.contains('busy') &&
      (window.View3D as any).testAnimationDone())
    const along = (from: number[],to: number[]) => page.evaluate(([a,b]) =>
      (window.View3D as any).testFurnitureAlong(a,b) as string[],[from,to])
    expect(await along([125,950,0],[125,800,0])).toEqual([])
    expect(await along([125,950,0],[125,665,0])).toEqual([sink])
    expect(await along([540,950,0],[540,800,0])).toContain(cabinet)
    expect(errors).toEqual([])
  } finally {
    await app.close()
    rmSync(dir,{recursive:true,force:true})
  }
})
