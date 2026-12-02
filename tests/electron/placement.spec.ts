import { expect, test, _electron as electron, type Page } from '@playwright/test'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Furniture, ProjectFile } from '../../src/shared/project'

const canvasPoint = (page: Page, x: number, y: number) => page.evaluate(([x,y]) =>
  (window.__floorcraft as any).toScreen(x,y) as {x:number;y:number}, [x,y])
const worldPoint = (page: Page, x: number, y: number, z: number) => page.evaluate(([x,y,z]) =>
  (window.View3D as any).testProjection(x,y,z) as {x:number;y:number}, [x,y,z])
const selected = (page: Page) => page.evaluate(() => {
  const api = window.__floorcraft as any
  return api.state.furniture.find((f: Furniture) => f.id === api.ui.sel.id) as Furniture
})
const furniture = (page: Page, id: string) => page.evaluate(id =>
  (window.__floorcraft as any).state.furniture.find((f: Furniture) => f.id === id) as Furniture, id)
const bounds = (page: Page, id: string) => page.evaluate(id =>
  (window.View3D as any).testFurnitureBounds(id) as {bottom:number;top:number}, id)
const ready3D = (page: Page) => page.waitForFunction(() =>
  document.body.classList.contains('m3d') && !document.body.classList.contains('busy') && (window.View3D as any).testAnimationDone())
async function drag(page: Page, from: {x:number;y:number}, to: {x:number;y:number}){
  await page.mouse.move(from.x,from.y)
  await page.mouse.down()
  await page.mouse.move(to.x,to.y,{steps:12})
  await page.mouse.up()
}

test('a standalone cabinet supports independent TVs and audio, including a wall mount after reopening', async () => {
  const dir = mkdtempSync(join(tmpdir(),'lihome-placement-'))
  const launch = () => electron.launch({
    cwd:process.cwd(), args:process.platform === 'linux' ? ['--no-sandbox','.'] : ['.'],
    env:{...process.env,FLOORCRAFT_USER_DATA:dir,FLOORCRAFT_E2E:'editor'}
  })
  let app = await launch()
  try {
    let page = await app.firstWindow()
    const errors: string[] = []
    page.on('pageerror',error => errors.push(error.message))
    await page.waitForFunction(() => !!window.__floorcraft)
    const cabinet = await page.evaluate(() =>
      (window.__floorcraft as any).state.furniture.find((f: Furniture) => f.type === 'tvstand') as Furniture)
    const oldCabinet = {x:cabinet.cx,y:cabinet.cy}

    const tvCards = page.locator('.item[data-type="tv"]')
    await tvCards.filter({hasText:'55'}).click()
    const tv = await selected(page)
    await expect(page.locator('#panel [data-placement-status]')).toHaveAttribute('data-placement-status','pending')
    const tabletop = await canvasPoint(page,cabinet.cx,cabinet.cy-30)
    await drag(page,await canvasPoint(page,tv.cx,tv.cy),tabletop)
    await expect.poll(async () => (await furniture(page,tv.id)).placement?.kind).toBe('surface')
    expect((await furniture(page,tv.id)).placement).toMatchObject({hostId:cabinet.id})
    const beforeInvalidDrop = await furniture(page,tv.id)
    const nightstand = await page.evaluate(() =>
      (window.__floorcraft as any).state.furniture.find((f: Furniture) => f.type === 'nightstand') as Furniture)
    await drag(page,await canvasPoint(page,beforeInvalidDrop.cx,beforeInvalidDrop.cy),
      await canvasPoint(page,nightstand.cx,nightstand.cy))
    expect(await furniture(page,tv.id)).toEqual(beforeInvalidDrop)

    await tvCards.filter({hasText:'65'}).click()
    const wideTV = await selected(page)
    await page.locator('#placeWall').click()
    await ready3D(page)
    await expect(page.locator('#cancelPlacement')).toBeVisible()
    expect((await bounds(page,wideTV.id)).top).toBeGreaterThan(800)
    await page.evaluate(() => (window.View3D as any).testCamera([7800,3600,10800],[7600,950,7210]))
    expect(await bounds(page,cabinet.id)).toEqual({bottom:0,top:500})
    expect((await bounds(page,tv.id)).bottom).toBe(500)

    const wall = await worldPoint(page,8200,1360,6610)
    await page.mouse.click(wall.x,wall.y)
    await expect(page.locator('#confirmPlacement')).toBeVisible()
    await page.locator('#cancelPlacement').click()
    expect((await furniture(page,wideTV.id)).placement?.kind).toBe('pending')
    await page.locator('#placeWall').click()
    await page.mouse.click(wall.x,wall.y)
    await page.locator('#confirmPlacement').click()
    await expect(page.locator('#mountHeight')).toBeVisible()
    await page.locator('#mountHeight').fill('880')
    await page.locator('#mountHeight').blur()
    expect((await furniture(page,wideTV.id)).placement).toMatchObject({kind:'wall',bottom:880})
    expect((await bounds(page,wideTV.id)).bottom).toBe(880)

    const mounted = await furniture(page,wideTV.id)
    const middle = 880 + mounted.w*.5625/2
    const mountFrom = await worldPoint(page,mounted.cx,middle,mounted.cy+35)
    const mountTo = await worldPoint(page,mounted.cx+280,middle,6610)
    await page.mouse.move(mountFrom.x,mountFrom.y)
    await page.mouse.down()
    await page.mouse.move(mountTo.x,mountTo.y,{steps:12})
    await expect(page.locator('.wall-distance-3d:visible').first()).toBeVisible()
    await page.mouse.up()
    await expect(page.locator('.wall-distance-3d:visible').first()).toBeVisible()
    const shifted = await furniture(page,wideTV.id)
    expect(shifted.placement).toMatchObject({kind:'wall',wallId:(mounted.placement as {wallId:string}).wallId})
    expect(shifted.cx).toBeGreaterThan(mounted.cx+150)
    await page.locator('#mountHeight').fill('880')
    await page.locator('#mountHeight').blur()

    await page.locator('#libSearch').fill('65 寸电视')
    const televisionCard = tvCards.filter({hasText:'65'})
    const cardBox = await televisionCard.boundingBox()
    if (!cardBox) throw new Error('TV card was hidden')
    await drag(page,{x:cardBox.x+cardBox.width/2,y:cardBox.y+cardBox.height/2},
      await worldPoint(page,cabinet.cx+605,500,cabinet.cy+42))
    const television3D = await selected(page)
    expect(television3D.id).not.toBe(wideTV.id)
    expect(television3D).toMatchObject({type:'tv',placement:{kind:'surface',hostId:cabinet.id}})
    expect((await bounds(page,television3D.id)).bottom).toBe(500)
    await page.locator('#aDel').click()

    await page.locator('#libSearch').fill('条形音响')
    const soundCard = page.locator('.item[data-type="soundbar"]')
    const soundRect = await soundCard.boundingBox()
    if (!soundRect) throw new Error('Soundbar card was hidden')
    const frontOfCabinet = await worldPoint(page,cabinet.cx,500,cabinet.cy+123)
    await drag(page,{x:soundRect.x+soundRect.width/2,y:soundRect.y+soundRect.height/2},frontOfCabinet)
    const soundbar = await selected(page)
    expect(soundbar).toMatchObject({type:'soundbar',placement:{kind:'surface',hostId:cabinet.id}})
    expect((await bounds(page,soundbar.id)).bottom).toBe(500)
    // The front of the cabinet remains independently selectable in 3D.
    const front = await worldPoint(page,cabinet.cx,260,cabinet.cy+200)
    await page.mouse.click(front.x,front.y)
    expect((await selected(page)).id).toBe(cabinet.id)
    const mountedX = (await furniture(page,wideTV.id)).cx
    await page.locator('#fX').fill(String(oldCabinet.x + 300))
    await page.locator('#fX').blur()
    expect((await furniture(page,tv.id)).cx).toBeGreaterThan(oldCabinet.x+270)
    expect((await furniture(page,wideTV.id)).cx).toBe(mountedX)

    await page.locator('#aDel').click()
    expect((await furniture(page,tv.id)).placement?.kind).toBe('pending')
    expect((await bounds(page,tv.id)).top).toBeGreaterThan(700)
    const mod = process.platform === 'darwin' ? 'Meta' : 'Control'
    await page.keyboard.press(mod+'+z')
    expect((await furniture(page,tv.id)).placement?.kind).toBe('surface')
    await page.keyboard.press(mod+'+Shift+z')
    expect((await furniture(page,tv.id)).placement?.kind).toBe('pending')
    await page.keyboard.press(mod+'+z')
    expect(errors).toEqual([])

    await app.close()
    app = await launch()
    page = await app.firstWindow()
    await page.waitForFunction(() => !!window.__floorcraft)
    expect((await furniture(page,tv.id)).placement).toMatchObject({kind:'surface',hostId:cabinet.id})
    expect((await furniture(page,wideTV.id)).placement).toMatchObject({kind:'wall',bottom:880})
    expect((await furniture(page,soundbar.id)).placement).toMatchObject({kind:'surface',hostId:cabinet.id})

    const path = join(dir,'placement-roundtrip.json')
    await app.evaluate(({BrowserWindow, dialog, Menu},path) => {
      dialog.showSaveDialog = async () => ({canceled:false,filePath:path})
      const item = Menu.getApplicationMenu()?.items.flatMap(i => i.submenu?.items ?? []).find(i => i.label === '导出全部…')
      if (!item) throw new Error('Export command missing')
      item.click(item,BrowserWindow.getFocusedWindow()!,{} as Electron.KeyboardEvent)
    },path)
    await expect.poll(() => existsSync(path)).toBe(true)
    const exported = JSON.parse(readFileSync(path,'utf8')) as ProjectFile
    expect(exported.levels[0].plan.furniture.find(f => f.id === tv.id)?.placement).toMatchObject({kind:'surface',hostId:cabinet.id})
    const originalId = await page.evaluate(async () => (await window.desktop!.projects.startup()).lastProjectId)
    await app.evaluate(({BrowserWindow, dialog, Menu},path) => {
      dialog.showOpenDialog = async () => ({canceled:false,filePaths:[path]})
      const item = Menu.getApplicationMenu()?.items.flatMap(i => i.submenu?.items ?? []).find(i => i.label === '导入全部…')
      if (!item) throw new Error('Import command missing')
      item.click(item,BrowserWindow.getFocusedWindow()!,{} as Electron.KeyboardEvent)
    },path)
    await expect.poll(async () => (await page.evaluate(() => window.desktop!.projects.startup())).lastProjectId).not.toBe(originalId)
    await expect(page.locator('#gFurn [data-placement="wall"]')).toHaveCount(1)
    expect((await furniture(page,wideTV.id)).placement).toMatchObject({kind:'wall',bottom:880})

    const oldFile = join(dir,'legacy-layout.json')
    const oldPlan = structuredClone(exported.levels[0].plan)
    const oldTV = oldPlan.furniture.find(f => f.id === wideTV.id)!
    delete oldTV.placement
    writeFileSync(oldFile,JSON.stringify(oldPlan))
    await app.evaluate(({BrowserWindow, dialog, Menu},path) => {
      dialog.showOpenDialog = async () => ({canceled:false,filePaths:[path]})
      const item = Menu.getApplicationMenu()?.items.flatMap(i => i.submenu?.items ?? []).find(i => i.label === '导入全部…')
      if (!item) throw new Error('Import command missing')
      item.click(item,BrowserWindow.getFocusedWindow()!,{} as Electron.KeyboardEvent)
    },oldFile)
    await expect.poll(async () => (await furniture(page,wideTV.id)).placement?.kind).toBe('pending')
    expect(await furniture(page,wideTV.id)).toMatchObject({cx:oldTV.cx,cy:oldTV.cy})
  } finally {
    await app.close()
    rmSync(dir,{recursive:true,force:true})
  }
})

test('desktop composes worktop appliances, laundry and ceiling fixtures across floors', async () => {
  const dir = mkdtempSync(join(tmpdir(),'lihome-placement-levels-'))
  const app = await electron.launch({
    cwd:process.cwd(), args:process.platform === 'linux' ? ['--no-sandbox','.'] : ['.'],
    env:{...process.env,FLOORCRAFT_USER_DATA:dir,FLOORCRAFT_E2E:'editor'}
  })
  try {
    const page = await app.firstWindow()
    await page.waitForFunction(() => !!window.__floorcraft)
    async function add(type: string){
      await page.locator('#libSearch').fill(type)
      await page.locator(`.item[data-type="${type}"]`).first().click()
      return selected(page)
    }
    async function clickPlan(x: number,y: number){
      const p = await canvasPoint(page,x,y)
      await page.mouse.click(p.x,p.y)
    }
    async function enter3D(){
      await page.locator('[data-view="3d"]').click()
      await ready3D(page)
    }
    const desk = await page.evaluate(() =>
      (window.__floorcraft as any).state.furniture.find((f: Furniture) => f.type === 'desk') as Furniture)
    await clickPlan(desk.cx,desk.cy)
    await expect(page.locator('#fHeight')).toHaveValue('745')
    await page.locator('#fHeight').fill('925')
    await page.locator('#fHeight').blur()
    expect((await furniture(page,desk.id)).height).toBe(925)
    const monitor = await add('monitor')
    await page.locator('#placeSurface').click()
    await clickPlan(desk.cx,desk.cy)
    expect((await furniture(page,monitor.id)).placement).toMatchObject({kind:'surface',hostId:desk.id})

    const island = await add('island')
    await page.locator('#fX').fill('5600')
    await page.locator('#fX').blur()
    await page.locator('#fY').fill('7900')
    await page.locator('#fY').blur()
    expect(await furniture(page,island.id)).toMatchObject({cx:5600,cy:7900})
    const microwave = await add('microwave')
    await page.locator('#placeSurface').click()
    await clickPlan(5600,7900)
    expect((await furniture(page,microwave.id)).placement).toMatchObject({kind:'surface',hostId:island.id})

    const washer = await page.evaluate(() =>
      (window.__floorcraft as any).state.furniture.find((f: Furniture) => f.type === 'washer') as Furniture)
    const dryer = await add('dryer')
    await page.locator('#placeSurface').click()
    await clickPlan(washer.cx,washer.cy)
    expect((await furniture(page,dryer.id)).placement).toMatchObject({kind:'surface',hostId:washer.id})

    const pendant = await add('ceilingpendant')
    await page.locator('#fX').fill('7200')
    await page.locator('#fX').blur()
    await page.locator('#fY').fill('7800')
    await page.locator('#fY').blur()
    expect((await furniture(page,pendant.id)).placement?.kind).toBe('ceiling')
    const mirror = await add('mirrorcab')
    await page.locator('#placeWall').click()
    await ready3D(page)
    await expect(page.locator('#cancelPlacement')).toBeVisible()
    await page.evaluate(() => (window.View3D as any).testCamera([7800,3600,10800],[7600,950,7210]))
    const wall = await worldPoint(page,8200,1360,6610)
    await page.mouse.click(wall.x,wall.y)
    await expect(page.locator('#confirmPlacement')).toBeVisible()
    await page.locator('#confirmPlacement').click()
    expect((await furniture(page,mirror.id)).placement).toMatchObject({kind:'wall',wallId:expect.any(String)})
    expect((await bounds(page,desk.id)).top).toBe(925)
    expect((await bounds(page,monitor.id)).bottom).toBe(925)
    expect((await bounds(page,microwave.id)).bottom).toBe(890)
    expect((await bounds(page,dryer.id)).bottom).toBe(850)
    expect((await bounds(page,pendant.id)).top).toBe(3000)

    await page.keyboard.press('t')
    await expect(page.locator('#stage')).not.toHaveClass(/is3d/)
    await expect(page.locator('body')).not.toHaveClass(/busy/)
    await page.locator('#floorMore').click()
    await page.locator('[data-fa="dup"]').click()
    const copyLayout = await page.evaluate(() => (window.__floorcraft as any).state.furniture as Furniture[])
    const copyDryer = copyLayout.find(f => f.type === 'dryer')!
    const copyPendant = copyLayout.find(f => f.type === 'ceilingpendant')!
    const copyWasher = copyLayout.find(f => f.type === 'washer')!
    expect(copyDryer.placement).toMatchObject({kind:'surface',hostId:copyWasher.id})
    expect(copyWasher.id).not.toBe(washer.id)

    await page.locator('#floorMore').click()
    await page.locator('[data-fa="height"]').click()
    await page.locator('#editPromptInput').fill('3300')
    await page.locator('#editPromptOk').click()
    await expect(page.locator('.floor-tab.on')).toHaveAttribute('title',/3300 mm/)
    await enter3D()
    expect((await bounds(page,copyPendant.id)).top).toBe(3300)
    await page.evaluate(() => window.View3D!.setAllFloors(true))
    await ready3D(page)
    expect((await bounds(page,copyPendant.id)).top).toBe(6300)
    expect((await bounds(page,pendant.id)).top).toBe(3000)
  } finally {
    await app.close()
    rmSync(dir,{recursive:true,force:true})
  }
})

test('a wall faucet uses fixed axis names and can be positioned from the floor or ceiling', async () => {
  const dir = mkdtempSync(join(tmpdir(),'lihome-faucet-clearance-'))
  const app = await electron.launch({
    cwd:process.cwd(), args:process.platform === 'linux' ? ['--no-sandbox','.'] : ['.'],
    env:{...process.env,FLOORCRAFT_USER_DATA:dir,FLOORCRAFT_E2E:'editor'}
  })
  try {
    const page = await app.firstWindow()
    await page.waitForFunction(() => !!window.__floorcraft)
    await page.locator('#libSearch').fill('墙式水龙头')
    await page.locator('.item[data-type="wallfaucet"]').click()
    const faucet = await selected(page)
    await page.locator('#placeWall').click()
    await ready3D(page)
    await page.evaluate(() => (window.View3D as any).testCamera([7800,3600,10800],[7600,950,7210]))
    const wall = await worldPoint(page,8200,1350,6610)
    await page.mouse.click(wall.x,wall.y)
    await page.locator('#confirmPlacement').click()
    const z1 = page.locator('[data-mount-axis="Z1"]'), z2 = page.locator('[data-mount-axis="Z2"]')
    const ceiling = Number(await z1.inputValue())+Number(await z2.inputValue())+180
    await z1.fill('904')
    await z1.blur()
    await expect(z2).toHaveValue(String(ceiling-1084))
    await expect(page.locator('.wall-distance-3d[data-axis="Z1"]')).toHaveText('Z1 904 mm')
    await expect(page.locator('.wall-distance-3d[data-axis="Z2"]')).toHaveText(`Z2 ${ceiling-1084} mm`)
    await expect(page.locator('#panel label').filter({has:page.locator('[data-wall-distance="left"]')})).toHaveText('X1 (mm)')
    await expect(page.locator('#panel label').filter({has:page.locator('[data-wall-distance="top"]')})).toHaveText('Y1 (mm)')
    await z2.fill('1100')
    await z2.blur()
    const bottom = ceiling-1280
    await expect(z1).toHaveValue(String(bottom))
    expect((await furniture(page,faucet.id)).placement).toMatchObject({kind:'wall',bottom})
    expect((await bounds(page,faucet.id)).bottom).toBe(bottom)
    expect(Math.abs((await bounds(page,faucet.id)).top-bottom-180)).toBeLessThan(3)
    await z2.fill(String(ceiling+1))
    await z2.blur()
    await expect(z2).toHaveValue('1100')
    await expect(z1).toHaveValue(String(bottom))
  } finally {
    await app.close()
    rmSync(dir,{recursive:true,force:true})
  }
})

test('3D dragging orbits over an unselected object and moves it after a separate click', async () => {
  const dir = mkdtempSync(join(tmpdir(),'lihome-3d-select-drag-'))
  const app = await electron.launch({
    cwd:process.cwd(), args:process.platform === 'linux' ? ['--no-sandbox','.'] : ['.'],
    env:{...process.env,FLOORCRAFT_USER_DATA:dir,FLOORCRAFT_E2E:'editor'}
  })
  try {
    const page = await app.firstWindow()
    await page.waitForFunction(() => !!window.__floorcraft)
    const cabinet = await page.evaluate(() => (window.__floorcraft as any).state.furniture
      .find((f: Furniture) => f.type === 'tvstand') as Furniture)
    await page.locator('[data-view="3d"]').click()
    await ready3D(page)
    const setCamera = () => page.evaluate(([x,z]) =>
      (window.View3D as any).testCamera([x+650,3000,z+2400],[x,430,z]),[cabinet.cx,cabinet.cy])
    await setCamera()
    await page.keyboard.press('Escape')
    const selection = () => page.evaluate(() => (window.__floorcraft as any).ui.sel)
    expect(await selection()).toBeNull()
    const a = await worldPoint(page,cabinet.cx,430,cabinet.cy)
    const reference = () => worldPoint(page,cabinet.cx+1000,0,cabinet.cy+300)
    const beforeOrbit = await reference()
    await drag(page,a,{x:a.x+65,y:a.y+24})
    expect(await selection()).toBeNull()
    expect(await furniture(page,cabinet.id)).toMatchObject({cx:cabinet.cx,cy:cabinet.cy})
    await expect.poll(async () => {
      const p = await reference()
      return Math.hypot(p.x-beforeOrbit.x,p.y-beforeOrbit.y)
    }).toBeGreaterThan(10)

    await setCamera()
    const click = await worldPoint(page,cabinet.cx,430,cabinet.cy)
    await page.mouse.click(click.x,click.y)
    expect(await selection()).toMatchObject({kind:'furn',id:cabinet.id})
    expect(await furniture(page,cabinet.id)).toMatchObject({cx:cabinet.cx,cy:cabinet.cy})
    await drag(page,click,await worldPoint(page,cabinet.cx+850,0,cabinet.cy+550))
    const moved = await furniture(page,cabinet.id)
    expect(Math.hypot(moved.cx-cabinet.cx,moved.cy-cabinet.cy)).toBeGreaterThan(300)
    expect(await selection()).toMatchObject({kind:'furn',id:cabinet.id})
  } finally {
    await app.close()
    rmSync(dir,{recursive:true,force:true})
  }
})

test('3D furniture drag keeps all four wall clearances visible and updates their values', async () => {
  const dir = mkdtempSync(join(tmpdir(),'lihome-3d-drag-clearance-'))
  const app = await electron.launch({
    cwd:process.cwd(), args:process.platform === 'linux' ? ['--no-sandbox','.'] : ['.'],
    env:{...process.env,FLOORCRAFT_USER_DATA:dir,FLOORCRAFT_E2E:'editor'}
  })
  try {
    const page = await app.firstWindow()
    await page.waitForFunction(() => !!window.__floorcraft)
    await page.locator('#pjBack').click()
    await page.locator('#pjNewBtn').click()
    await page.locator('#pjConfirm').click()
    await page.locator('#archGuideRect').click()
    await page.locator('[data-libtab="furn"]').click()
    await page.locator('#libSearch').fill('双人床 1.8m')
    await page.locator('.item[data-type="bed"]').click()
    const bed = await selected(page)

    await page.locator('[data-view="3d"]').click()
    await ready3D(page)
    await page.evaluate(({cx,cy}) => (window.View3D as any).testCamera([cx+600,7600,cy+900],[cx,0,cy]), bed)
    const readout = page.locator('#drag-wall-clearances')
    const values = readout.locator('[data-axis]')
    await expect(readout).toBeHidden()
    const start = await worldPoint(page,bed.cx,470,bed.cy)
    await page.mouse.move(start.x,start.y)
    await page.mouse.down()

    const moveAndRead = async (x: number, z: number) => {
      const point = await worldPoint(page,x,0,z)
      await page.mouse.move(point.x,point.y,{steps:4})
      const {cx,cy,w,d} = await furniture(page,bed.id)
      const expected = [3880+cx-w/2,3880-cx-w/2,2880+cy-d/2,2880-cy-d/2]
      await expect(values).toHaveText(expected.map((value,index) =>
        `${['X1','X2','Y1','Y2'][index]} ${Math.round(value)} mm`))
      await expect(readout).toBeVisible()
      for (const axis of ['X1','X2','Y1','Y2']) {
        await expect(page.locator(`.wall-distance-3d[data-axis="${axis}"]:visible`)).toContainText('mm')
      }
      return cx
    }
    const firstX = await moveAndRead(580,330)
    expect(await moveAndRead(940,330)).toBeGreaterThan(firstX)
    await page.mouse.up()
    await expect(readout).toBeHidden()
  } finally {
    await app.close()
    rmSync(dir,{recursive:true,force:true})
  }
})

test('a raised microwave moves with the pointer and guides during a 3D drag', async () => {
  const dir = mkdtempSync(join(tmpdir(),'lihome-raised-drag-'))
  const app = await electron.launch({
    cwd:process.cwd(), args:process.platform === 'linux' ? ['--no-sandbox','.'] : ['.'],
    env:{...process.env,FLOORCRAFT_USER_DATA:dir,FLOORCRAFT_E2E:'editor'}
  })
  try {
    const page = await app.firstWindow()
    await page.waitForFunction(() => !!window.__floorcraft)
    await page.locator('#pjBack').click()
    await page.locator('#pjNewBtn').click()
    await page.locator('#pjConfirm').click()
    await page.locator('#archGuideRect').click()
    await page.locator('[data-libtab="furn"]').click()
    await page.locator('#libSearch').fill('微波炉')
    await page.locator('.item[data-type="microwave"]').click()
    await page.locator('#fFloorClearance').fill('1300')
    await page.locator('#fFloorClearance').blur()
    const microwave = await selected(page)
    const {cx,cy,id} = microwave

    // Verify the same free move in plan view before testing the live 3D model.
    await drag(page,await canvasPoint(page,cx,cy),await canvasPoint(page,cx-600,cy))
    const start = await selected(page)
    expect(start.cx).toBeLessThan(cx-500)
    expect(start.floorClearance).toBe(1300)

    await page.locator('[data-view="3d"]').click()
    await ready3D(page)
    await page.evaluate(({cx,cy}) =>
      (window.View3D as any).testCamera([cx+1600,6300,cy+3200],[cx+400,1000,cy]),start)
    const targetX = start.cx+900
    const from = await worldPoint(page,start.cx,1600,start.cy)
    const to = await worldPoint(page,targetX,1600,start.cy)
    const modelsAt = (x: number) => page.evaluate(([x,z]) =>
      (window.View3D as any).testFurnitureAlong([x,1750,z],[x,1250,z]) as string[],[x,start.cy])
    expect(await modelsAt(start.cx)).toContain(id)
    await page.mouse.move(from.x,from.y)
    await page.mouse.down()
    await page.mouse.move(to.x,to.y,{steps:8})
    await expect(page.locator('#drag-wall-clearances')).toBeVisible()
    await expect.poll(() => modelsAt(targetX)).toContain(id)
    expect(await modelsAt(start.cx)).not.toContain(id)
    expect((await furniture(page,id)).cx).toBeCloseTo(targetX,-2)
    expect(await bounds(page,id)).toEqual({bottom:1300,top:1600})
    await page.mouse.up()
    expect(await modelsAt(targetX)).toContain(id)
    expect((await furniture(page,id)).floorClearance).toBe(1300)
  } finally {
    await app.close()
    rmSync(dir,{recursive:true,force:true})
  }
})

test('offset countertop appliances, ceiling fixtures and IKEA furniture follow their visible 3D grab point', async () => {
  const dir = mkdtempSync(join(tmpdir(),'lihome-mounted-drag-'))
  const app = await electron.launch({
    cwd:process.cwd(), args:process.platform === 'linux' ? ['--no-sandbox','.'] : ['.'],
    env:{...process.env,FLOORCRAFT_USER_DATA:dir,FLOORCRAFT_E2E:'editor'}
  })
  try {
    const page = await app.firstWindow()
    await page.waitForFunction(() => !!window.__floorcraft)
    await page.locator('#pjBack').click()
    await page.locator('#pjNewBtn').click()
    await page.locator('#pjConfirm').click()
    await page.locator('#archGuideRect').click()
    const shelf = await page.evaluate(async () => {
      const { active } = await window.desktop!.assets.list()
      const record = active.find(record => record.packId === 'lihome.ikea' && record.item.id === 'kallax-2x2')
      if (!record || record.item.kind !== 'object') throw new Error('KALLAX model missing')
      const [w,d,height] = record.item.dimensions
      return {id:'kallax',type:'asset-'+record.ref,assetRef:record.ref,name:record.item.zh,
        cx:1950,cy:1550,w,d,height,rot:0,color:record.item.color,floorClearance:450}
    })
    const items: Furniture[] = [
      {id:'counter',type:'counter',name:'Counter',cx:-2000,cy:0,w:2200,d:900,rot:0,color:'#846d55'},
      {id:'fryer',type:'airfryer',name:'Air fryer',cx:-2450,cy:0,w:330,d:390,rot:0,color:'#758586',
        floorClearance:600,placement:{kind:'surface',hostId:'counter',x:-450,y:0,rot:0}},
      {id:'projector',type:'projector',name:'Projector',cx:800,cy:0,w:420,d:320,rot:0,color:'#919394',
        floorClearance:-650,placement:{kind:'ceiling'}},
      shelf
    ]
    await page.evaluate(furniture => {
      const editor = window.__floorcraft as any
      editor.state.furniture = furniture
      editor.renderAll()
    },items)
    await page.locator('[data-view="3d"]').click()
    await ready3D(page)

    for (const item of items.slice(1)){
      const {cx,cy,id} = item
      const before = await bounds(page,id)
      const targetX = cx+600
      await page.evaluate(({cx,cy}) =>
        (window.View3D as any).testCamera([cx+1600,6700,cy+3200],[cx+300,1100,cy]),item)
      const from = await worldPoint(page,cx,before.top,cy)
      const to = await worldPoint(page,targetX,before.top,cy)
      await page.mouse.click(from.x,from.y)
      expect((await selected(page)).id).toBe(id)
      await page.mouse.down()
      await page.mouse.move(to.x,to.y,{steps:8})
      await expect(page.locator('#drag-wall-clearances')).toBeVisible()
      await page.mouse.up()
      const moved = await furniture(page,id)
      expect(moved.cx).toBeCloseTo(targetX,-2)
      expect(moved.cy).toBeCloseTo(cy,-2)
      expect(moved.placement?.kind).toBe(item.placement?.kind)
      expect(moved.floorClearance).toBe(item.floorClearance)
      expect(await bounds(page,id)).toEqual(before)
    }
  } finally {
    await app.close()
    rmSync(dir,{recursive:true,force:true})
  }
})
