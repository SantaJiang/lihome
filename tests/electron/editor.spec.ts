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

test('moving a bed shows live distances to the room’s inner wall faces', async () => {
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
    await expect(distances).toHaveText(['3580 mm', '2380 mm', '2280 mm', '1480 mm'])
    const second = await toScreen(900, 400)
    await page.mouse.move(second.x, second.y)
    await expect(distances).toHaveText(['3880 mm', '2080 mm', '2280 mm', '1480 mm'])
    await page.mouse.up()
    await expect(distances).toHaveText(['3880 mm', '2080 mm', '2280 mm', '1480 mm'])
    await expect(page.locator('#fX')).toHaveValue('900')
    await page.locator('[data-wall-distance="right"]').fill('2000')
    await page.locator('[data-wall-distance="right"]').blur()
    await expect(page.locator('#fX')).toHaveValue('980')
    await expect(page.locator('[data-wall-distance="left"]')).toHaveValue('3960')

    await page.locator('#libSearch').fill('书桌')
    await page.locator('.item[data-type="desk"]').first().click()
    const deskStart = await toScreen(Number(await page.locator('#fX').inputValue()),Number(await page.locator('#fY').inputValue()))
    await page.mouse.move(deskStart.x,deskStart.y)
    await page.mouse.down()
    const deskEnd = await toScreen(-800,700)
    await page.mouse.move(deskEnd.x,deskEnd.y)
    await expect(distances).toHaveText(['2480 mm', '4080 mm', '3280 mm', '1880 mm'])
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
    await expect(guide('left')).toHaveText('2880 mm')
    await expect(guide('top')).toHaveText('3320 mm')
    await startDrag(500,500,500,1000)
    const wallMid = page.locator('#gSel [data-handle="wall-mid"]')
    const y = Number(await wallMid.getAttribute('cy'))
    expect(y).toBeGreaterThan(950)
    await expect(guide('bottom')).toHaveText(`${2880-y-60} mm`)
    await page.mouse.up()
    await expect(guide('right')).toHaveText('2880 mm')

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
