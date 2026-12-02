import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { APPLIANCE_SECTIONS } from '../../src/renderer/core/appliances'
import { ARCH_OBJECTS, asLibItem } from '../../src/renderer/core/catalog'
import { FURNITURE_GROUPS } from '../../src/renderer/core/library'
import type { Furniture } from '../../src/renderer/core/types'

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

test('every furniture card and architectural object renders a model in the 3D editor', async () => {
  const ctx = await launch()
  try {
    const { page } = ctx
    const cards = FURNITURE_GROUPS.flatMap(group => group.items)
    await expect(page.locator('.item[data-asset-pack="lihome.default"]')).toHaveCount(cards.length)
    const assets: Furniture[] = [...cards, ...ARCH_OBJECTS.map(asLibItem)].map(([type,name,w,d,color],i) => ({
      id:`catalog-${i}`,type,name,w,d,color,cx:-4000+2500*(i%16),cy:-4000+3000*Math.floor(i/16),rot:0
    }))
    await page.evaluate(items => {
      const editor = window.__floorcraft as {state: {furniture: Furniture[]}; renderAll(): void}
      editor.state.furniture = items
      editor.renderAll()
    },assets)
    await expect(page.locator('#gFurn .furn')).toHaveCount(assets.length)
    await page.locator('[data-view="3d"]').click()
    await page.waitForFunction(() => !document.body.classList.contains('busy') && (window.View3D as any).testAnimationDone())
    await expect(page.locator('#view3d canvas')).toBeVisible()
    const invisible = async (items: Furniture[]) => {
      const pixels = await page.evaluate(ids => (window.View3D as any).testFurniturePixels(ids) as number[],
        items.map(({id}) => id))
      return items.flatMap(({type,name,placement},i) => pixels[i] > 16
        ? [] : [`${type} / ${name} / ${placement?.kind ?? 'unmounted'} (${pixels[i]} px)`])
    }
    expect(await invisible(assets)).toEqual([])

    // The fixture imports the renderer's placement rules in the Node test worker.
    const mockMedia = !globalThis.matchMedia
    if (mockMedia) globalThis.matchMedia = () => ({matches:false}) as MediaQueryList
    const [rules, { DEMO_PROJECT }, { furnitureMoveTarget }] = await Promise.all([
      import('../../src/renderer/core/placement'), import('../../src/renderer/core/shell'),
      import('../../src/renderer/plan/furniture-drag')
    ]).finally(() => { if (mockMedia) Reflect.deleteProperty(globalThis,'matchMedia') })
    const { canUseSurface, canUseWall, ceilingFits, placementContext, resolvedPlacement, usesCeiling } = rules
    const supports: Furniture[] = []
    const mounted: Furniture[] = []
    const placements = placementContext(DEMO_PROJECT,DEMO_PROJECT.levels[0])
    const bounds = (items: Furniture[]) => page.evaluate(ids =>
      ids.map(id => (window.View3D as any).testFurnitureBounds(id,true) as {bottom:number;top:number}),
    items.map(({id}) => id))
    const initial = await bounds(assets)
    const raised = assets.map(item => ({...item,
      floorClearance: resolvedPlacement(item,placements).kind === 'ceiling' ? -137 : 137}))
    expect(raised.filter(item => item.floorClearance > 0 && furnitureMoveTarget(item) !== null)
      .map(item => item.name)).toEqual([])
    await page.evaluate(items => {
      const editor = window.__floorcraft as {state: {furniture: Furniture[]}; renderAll(): void}
      editor.state.furniture = items
      editor.renderAll()
    },raised)
    const adjusted = await bounds(raised)
    expect(raised.flatMap(({type,name,floorClearance},i) => adjusted[i].bottom-initial[i].bottom === floorClearance &&
      adjusted[i].top-initial[i].top === floorClearance ? [] : [{type,name,before:initial[i],after:adjusted[i]}])).toEqual([])
    for (const asset of assets){
      if (canUseWall(asset.type)){
        const item: Furniture = {...asset,id:asset.id+'-wall'}
        for (const wallId of placements.walls.keys()){
          item.placement = {kind:'wall',wallId,t:.5,side:1,bottom:900}
          if (resolvedPlacement(item,placements).kind === 'wall') break
        }
        expect(resolvedPlacement(item,placements).kind,asset.name).toBe('wall')
        mounted.push(item)
      }
      if (canUseSurface(asset.type)){
        const support = {...asset,id:asset.id+'-support',type:asset.type === 'dryer' ? 'washer' : 'counter',
          w:Math.max(asset.w+100,900),d:Math.max(asset.d+100,650)}
        supports.push(support)
        placements.furniture.set(support.id,support)
        const item: Furniture = {...asset,id:asset.id+'-surface',
          placement:{kind:'surface',hostId:support.id,x:0,y:0,rot:0}}
        expect(resolvedPlacement(item,placements).kind,asset.name).toBe('surface')
        mounted.push(item)
      }
      if (usesCeiling(asset.type)){
        const item: Furniture = {...asset,id:asset.id+'-ceiling',placement:{kind:'ceiling'}}
        for (const {at} of placements.rooms){
          if (!at) continue
          item.cx = at[0]
          item.cy = at[1]
          if (ceilingFits(item,placements)) break
        }
        expect(resolvedPlacement(item,placements).kind,asset.name).toBe('ceiling')
        mounted.push(item)
      }
    }
    await page.evaluate(items => {
      const editor = window.__floorcraft as {state: {furniture: Furniture[]}; renderAll(): void}
      editor.state.furniture = items
      editor.renderAll()
    },[...supports,...mounted])
    await expect(page.locator('#gFurn .furn[data-placement="pending"]')).toHaveCount(0)
    expect(await invisible(mounted)).toEqual([])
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

test('the library toolbar stays fixed while either asset list scrolls', async () => {
  const ctx = await launch()
  try {
    const { page } = ctx
    const items = page.locator('#libItems')
    const toolbar = page.locator('.lib-toolbar')
    for (const tab of ['furn', 'arch']){
      await page.locator(`[data-libtab="${tab}"]`).click()
      const before = await toolbar.boundingBox()
      await items.hover()
      await page.mouse.wheel(0, 450)
      await expect.poll(() => items.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
      expect(await toolbar.boundingBox()).toEqual(before)
      await expect(page.locator('#libSearch')).toBeInViewport()
    }
    await page.locator('#libSearch').fill('墙')
    expect(await items.evaluate(el => el.scrollTop)).toBe(0)
  } finally {
    await ctx.app.close()
    rmSync(ctx.dir, { recursive: true, force: true })
  }
})

test('headless bed, separate headboard and side-cabinet desk are independently placeable', async () => {
  const ctx = await launch()
  try {
    const { page } = ctx
    const search = page.locator('#libSearch')
    const ids: string[] = []
    for (const [type, query] of [
      ['headlessbed', '不带床头'],
      ['headboard', '单独床头'],
      ['sidecabinetdesk', '侧边柜']
    ]){
      const selector = `.item[data-type="${type}"]`
      await search.fill(query)
      await expect(page.locator(selector)).toHaveCount(1)
      await preview(page, selector)
      await page.locator(selector).click()
      ids.push(await page.evaluate(() => (window.__floorcraft as any).ui.sel.id as string))
    }
    expect(new Set(ids).size).toBe(3)
    await expect(page.locator('#fHeight')).toHaveValue('750')
    await page.locator('#fHeight').fill('820')
    await page.locator('#fHeight').blur()
    await page.locator('[data-view="3d"]').click()
    await expect(page.locator('#stage')).toHaveClass(/is3d/, { timeout: 20_000 })
    await page.waitForFunction(() => !document.body.classList.contains('busy'))
    const [bed, headboard, desk] = await page.evaluate(ids =>
      ids.map(id => (window.View3D as any).testFurnitureBounds(id) as { bottom: number; top: number }), ids)
    expect(bed.top).toBeLessThan(900)
    expect(headboard).toEqual({ bottom: 0, top: 1080 })
    expect(desk).toEqual({ bottom: 0, top: 820 })
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(ctx.dir, { recursive: true, force: true })
  }
})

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
    await expect(ctx.page.locator('.item[data-asset-pack="lihome.default"]')).toHaveCount(244)
    await preview(ctx.page,'.item[data-key="0:0"]')
    const category = ctx.page.locator('#libCategory')
    await category.selectOption('wardrobes')
    await expect(ctx.page.locator('#libItems h4')).toHaveText('衣柜与衣架')
    await expect(ctx.page.locator('.item[data-asset-pack="lihome.default"] b')).toHaveText([
      '衣柜', '小衣柜', '嵌入式衣柜', '移门衣柜', '转角衣柜', '开放式衣帽柜',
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

test('countertops, fixtures and the floor headboard respect exact heights, and 3D wheel zoom responds', async () => {
  const ctx = await launch()
  try {
    const { page } = ctx
    const ids: string[] = []
    for (const [type,query,height] of [
      ['toilet','马桶',940], ['counter','橱柜',1010], ['floorheadboard','落地床头',1225]
    ] as const){
      await page.locator('#libSearch').fill(query)
      await page.locator(`.item[data-type="${type}"]`).first().click()
      await page.locator('#fHeight').fill(String(height))
      await page.locator('#fHeight').blur()
      ids.push(await page.evaluate(() => (window.__floorcraft as any).ui.sel.id as string))
    }
    await page.locator('[data-view="3d"]').click()
    await page.waitForFunction(() => !document.body.classList.contains('busy') && (window.View3D as any).testAnimationDone())
    const bounds = await page.evaluate(ids => ids.map(id => (window.View3D as any).testFurnitureBounds(id)), ids)
    expect(bounds).toEqual([{bottom:0,top:940},{bottom:0,top:1010},{bottom:0,top:1225}])
    const distance = () => page.evaluate(() => (window.View3D as any).testOrbitDistance() as number)
    const before = await distance()
    await page.locator('#view3d canvas').hover()
    await page.mouse.wheel(0,-100)
    await expect.poll(distance).toBeLessThan(before*.91)
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(ctx.dir,{recursive:true,force:true})
  }
})

test('furniture and pending appliances follow clearance edits from the inspector', async () => {
  const ctx = await launch()
  try {
    const { page } = ctx
    await page.locator('#libSearch').fill('冰箱')
    await page.locator('.item[data-type="fridgebottom"]').first().click()
    expect(await page.evaluate(() => (window.__floorcraft as any).ui.sel?.kind)).toBe('furn')
    expect(await page.locator('#fFloorClearance')).toHaveValue('0')
    // The field lives in the main furniture form (after the distance fields), not in a separate section.
    expect(await page.locator('#panel .form > #fFloorClearance, #panel .form label:has(> #fFloorClearance)').count()).toBe(1)
    expect(await page.locator('#panel .place-panel label:has(> #fFloorClearance)').count()).toBe(0)
    expect(await page.locator('#panel [data-placement-status]').count()).toBe(0)
    const id = await page.evaluate(() => (window.__floorcraft as any).ui.sel.id as string)
    expect(await page.evaluate(id => (window.__floorcraft as any).state.furniture.find((f: any) => f.id === id).floorClearance, id)).toBeUndefined()

    await page.locator('#fFloorClearance').fill('240')
    await page.locator('#fFloorClearance').blur()
    expect(await page.evaluate(id => (window.__floorcraft as any).state.furniture.find((f: any) => f.id === id).floorClearance, id)).toBe(240)

    await page.locator('#libSearch').fill('衣柜')
    await page.locator('.item[data-type="wardrobe"]').first().click()
    await expect(page.locator('#fFloorClearance')).toHaveValue('0')
    await page.locator('#fFloorClearance').fill('200')
    await page.locator('#fFloorClearance').blur()
    const wardrobe = await page.evaluate(() => (window.__floorcraft as any).ui.sel.id as string)

    await page.locator('#libSearch').fill('微波炉')
    await page.locator('.item[data-type="microwave"]').click()
    await expect(page.locator('[data-placement-status]')).toHaveAttribute('data-placement-status','pending')
    const microwave = await page.evaluate(() => (window.__floorcraft as any).ui.sel.id as string)

    await page.locator('[data-view="3d"]').click()
    await page.waitForFunction(() => !document.body.classList.contains('busy') && (window.View3D as any).testAnimationDone())
    const bounds = (id: string) => page.evaluate(id => (window.View3D as any).testFurnitureBounds(id),id)
    expect(await bounds(id)).toEqual({bottom:240,top:2040})
    expect(await bounds(wardrobe)).toMatchObject({bottom:200})
    expect(await bounds(microwave)).toEqual({bottom:0,top:300})
    await page.locator('#fFloorClearance').fill('1300')
    await page.locator('#fFloorClearance').blur()
    expect(await bounds(microwave)).toEqual({bottom:1300,top:1600})
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(ctx.dir,{recursive:true,force:true})
  }
})

test('all 30 IKEA entries render distinct GLBs at their requested dimensions and clearance', async () => {
  const ctx = await launch()
  const { page } = ctx
  try {
    await page.locator('#libSearch').fill('宜家')
    const selector = '.item[data-asset-pack="lihome.ikea"]'
    const cards = page.locator(selector)
    await expect(cards).toHaveCount(30)
    const thumbs = new Set<string>()
    const keys = await cards.evaluateAll(list => list.map(card => (card as HTMLElement).dataset.key))
    for (const key of keys){
      thumbs.add(await preview(page,`${selector}[data-key="${key}"]`))
    }
    expect(thumbs.size).toBe(30)

    const firstCard = `${selector}[data-key="${keys[0]}"]`
    await expect(page.locator(firstCard).locator('svg')).toHaveCount(1)
    await expect(page.locator(firstCard).locator('img.lib-preview')).toHaveCount(0)
    expect(await preview(page,firstCard)).toBe(thumbs.values().next().value)
    await page.locator(firstCard).click()
    await expect(page.locator('#fFloorClearance')).toHaveValue('0')
    await page.locator('#fFloorClearance').fill('175')
    await page.locator('#fFloorClearance').blur()
    await expect(page.locator('#fFloorClearance')).toHaveValue('175')

    const items = await page.evaluate(async () => {
      const { active } = await window.desktop!.assets.list()
      const records = active.filter(record => record.packId === 'lihome.ikea')
      return records.flatMap(({ref,item},i) => item.kind === 'object' ? [{
        id:'ikea-'+i, type:'asset-'+ref, assetRef:ref, name:item.zh, w:item.dimensions[0], d:item.dimensions[1],
        height:item.dimensions[2], color:item.color, cx:-4000+2500*(i%8), cy:-4000+3000*Math.floor(i/8), rot:0,
        floorClearance:175
      }] : [])
    })
    await page.evaluate(furniture => {
      const editor = window.__floorcraft as {state: {furniture: Furniture[]}; renderAll(): void}
      editor.state.furniture = furniture
      editor.renderAll()
    },items)
    await expect(page.locator('#gFurn .furn')).toHaveCount(30)
    await page.locator('[data-view="3d"]').click()
    await page.waitForFunction(() => !document.body.classList.contains('busy') && (window.View3D as any).testAnimationDone())
    const bounds = await page.evaluate(ids => ids.map(id => (window.View3D as any).testFurnitureBounds(id,true)),items.map(i=>i.id))
    expect(bounds).toEqual(items.map(item => ({bottom:175,top:175+item.height,width:item.w,depth:item.d})))
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(ctx.dir, { recursive: true, force: true })
  }
})
