import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { APPLIANCE_SECTIONS } from '../../src/renderer/core/appliances'
import { ROOM_ASSETS, STORAGE, ARCH_OBJECTS } from '../../src/renderer/core/catalog'

const root = process.cwd()

async function launch(): Promise<{ app: ElectronApplication; page: Page; errors: string[]; dir: string }> {
  const dir = mkdtempSync(join(tmpdir(), 'floorcraft-library-'))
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

test('all added furniture can be placed and rendered in 2D and 3D', async () => {
  const ctx = await launch()
  try {
    const furn = ctx.page.locator('#gFurn .furn')
    const before = await furn.count()
    for (const [type] of [...Object.values(ROOM_ASSETS).flat(), ...STORAGE]){
      await ctx.page.locator(`.item[data-type="${type}"]`).click()
    }
    await expect(furn).toHaveCount(before + 83)
    await ctx.page.keyboard.press('t')
    await expect(ctx.page.locator('#stage')).toHaveClass(/is3d/, { timeout: 20_000 })
    await expect(ctx.page.locator('#view3d canvas')).toBeVisible()
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(ctx.dir, { recursive: true, force: true })
  }
})

async function preview(page: Page, selector: string){
  const card = page.locator(selector)
  await card.scrollIntoViewIfNeeded()
  const image = card.locator('img.lib-preview')
  await expect(image).toBeVisible({ timeout: 15_000 })
  const imageUrl = await image.getAttribute('src')
  const png = PNG.sync.read(Buffer.from(imageUrl!.split(',')[1], 'base64'))
  const opaque = png.data.filter((value, i) => i % 4 === 3 && value > 150).length
  expect(opaque).toBeGreaterThan(350)
  return imageUrl
}

test('architecture has 3D cards and places distinct components', async () => {
  const ctx = await launch()
  try {
    await ctx.page.locator('[data-libtab="arch"]').click()
    await expect(ctx.page.locator('.arch-item')).toHaveCount(26)
    await preview(ctx.page,'#arch-wall-ext')
    const before = await ctx.page.locator('#gFurn .furn').count()
    for (const [type] of ARCH_OBJECTS) await ctx.page.locator(`#arch-${type}`).click()
    await expect(ctx.page.locator('#gFurn .furn')).toHaveCount(before + ARCH_OBJECTS.length)
    await preview(ctx.page,'#arch-glassrail')
    await ctx.page.keyboard.press('t')
    await expect(ctx.page.locator('#stage')).toHaveClass(/is3d/, { timeout: 20_000 })
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(ctx.dir, { recursive: true, force: true })
  }
})

test('furniture categories give wardrobes one location and search across categories', async () => {
  const ctx = await launch()
  try {
    await expect(ctx.page.locator('[data-libtab]')).toHaveText(['建筑', '家具'])
    await expect(ctx.page.locator('.item')).toHaveCount(229)
    await preview(ctx.page,'.item[data-key="0:0"]')
    const category = ctx.page.locator('#libCategory')
    await category.selectOption('wardrobes')
    await expect(ctx.page.locator('#libItems h4')).toHaveText('衣柜与衣架')
    await expect(ctx.page.locator('.item b')).toHaveText([
      '衣柜', '小衣柜', '移门衣柜', '转角衣柜', '开放式衣帽柜',
      '衣柜挂衣模块', '衣柜叠衣模块', '衣柜抽屉模块', '落地衣架'
    ])
    const wardrobe = await preview(ctx.page,'.item[data-type="slidewardrobe"]')
    const corner = await preview(ctx.page,'.item[data-type="cornerwardrobe"]')
    expect(wardrobe).not.toBe(corner)
    const search = ctx.page.locator('#libSearch')
    await search.fill('開放式衣櫃')
    await expect(ctx.page.locator('.item b')).toHaveText('开放式衣帽柜')
    await category.selectOption('kitchen')
    await expect(search).toHaveValue('')
    await expect(ctx.page.locator('.item[data-type="drawerbase"]')).toHaveCount(1)
    await expect(ctx.page.locator('.item[data-type="wardrobedrawers"]')).toHaveCount(0)
    await search.fill('透明扣盖')
    await expect(category).toHaveValue('')
    await expect(ctx.page.locator('.item')).toHaveCount(1)
    await preview(ctx.page,'.item[data-type="clearbox"]')
    await ctx.page.locator('.item[data-type="clearbox"]').click()
    await expect(ctx.page.locator('#fName')).toHaveValue('透明扣盖收纳箱')
    await ctx.app.evaluate(({ Menu, BrowserWindow }) => {
      const language = Menu.getApplicationMenu()?.items.find(item => item.label === '语言')
      const english = language?.submenu?.items.find(item => item.label === 'English')
      if (!english) throw new Error('English menu item missing')
      english.click(english, BrowserWindow.getFocusedWindow()!, {} as Electron.KeyboardEvent)
    })
    await expect(ctx.page.locator('.item b')).toHaveText('Clear Latching Tote')
    await ctx.page.locator('#libSearch').fill('wire basket')
    await expect(ctx.page.locator('.item b')).toHaveText('Wire Basket Drawers')
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(ctx.dir, { recursive: true, force: true })
  }
})

test('appliance category contains relocated models and distinct refrigerator and laundry layouts', async () => {
  const ctx = await launch()
  try {
    await ctx.page.locator('#libCategory').selectOption('appliances')
    await expect(ctx.page.locator('.item')).toHaveCount(62)
    await expect(ctx.page.locator('.item[data-type="washer"]')).toHaveCount(1)
    await expect(ctx.page.locator('.item[data-type="floorlamp"]')).toHaveCount(0)
    await expect(ctx.page.locator('.item[data-type="ovencol"]')).toHaveCount(0)
    await expect(ctx.page.locator('.item[data-type="coffeemachine"]')).toHaveCount(1)
    await expect(ctx.page.locator('.item[data-type="printer"]')).toHaveCount(1)
    const cross = await preview(ctx.page,'.item[data-type="fridgecross"]')
    const french = await preview(ctx.page,'.item[data-type="fridgefrench"]')
    expect(cross).not.toBe(french)
    const before = await ctx.page.locator('#gFurn .furn').count()
    const additions = APPLIANCE_SECTIONS.flatMap(group => group.additions)
    for (const [type] of additions) {
      const card = ctx.page.locator(`.item[data-type="${type}"]`)
      await card.scrollIntoViewIfNeeded()
      await expect(card.locator('img.lib-preview')).toBeVisible()
      await card.click()
    }
    await expect(ctx.page.locator('#gFurn .furn')).toHaveCount(before + additions.length)
    await ctx.page.locator('#libSearch').fill('双桶')
    await expect(ctx.page.locator('.item b')).toHaveText('双桶洗衣机')
    await ctx.page.locator('#libSearch').blur()
    await ctx.page.keyboard.press('t')
    await expect(ctx.page.locator('#stage')).toHaveClass(/is3d/, { timeout: 20_000 })
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(ctx.dir, { recursive: true, force: true })
  }
})

test('cabinet modules have previews and furniture clearance can be toggled', async () => {
  const ctx = await launch()
  try {
    await ctx.page.locator('#libSearch').fill('三抽地柜')
    await preview(ctx.page,'.item[data-type="drawerbase"]')
    await ctx.page.locator('.item[data-type="drawerbase"]').click()
    const clearance = ctx.page.locator('#gClearance .furn-clearance')
    await expect(clearance).toHaveCount(0)
    await ctx.page.locator('#editorDisplay summary').click()
    await ctx.page.locator('#clearanceBtn').click()
    expect(await clearance.count()).toBeGreaterThan(0)
    await ctx.page.locator('#clearanceBtn').click()
    await expect(clearance).toHaveCount(0)
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(ctx.dir, { recursive:true, force:true })
  }
})
