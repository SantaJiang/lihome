import { test, expect, _electron as electron } from '@playwright/test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { emptyPlan, emptyShell, PROJECT_FORMAT, PROJECT_VERSION } from '../../src/shared/project'
import type { Point, ProjectPayload } from '../../src/shared/project'

test('oblique orbit fades several blocking walls, restores them and permits picking through them', async () => {
  const profile = mkdtempSync(join(tmpdir(),'lihome-occlusion-'))
  const shell = emptyShell({x:-3500,y:-4000,w:7000,h:8000})
  const z = [-3500,-500,1600,3500]
  shell.walls = z.map((y,i) => ({
    id:['rear','inner-a','inner-b','front'][i], a:[-3000,y], b:[3000,y], height:3000, thickness:160, kind:i === 0 || i === 3 ? 'e' : 'n'
  }))
  for (const x of [-3000,3000]) shell.walls.push({
    id:'side'+x, a:[x,z[0]], b:[x,z[3]], height:3000, thickness:160, kind:'e'
  })
  shell.rooms = [0,1,2].map(i => ({
    id:'room'+i, name:'Room '+i, mat:'wood',
    poly:[[-2920,z[i]+80],[2920,z[i]+80],[2920,z[i+1]-80],[-2920,z[i+1]-80]] as Point[]
  }))
  const plan = emptyPlan()
  plan.furniture.push({id:'bed',type:'bed',name:'Test bed',cx:0,cy:-2200,w:1800,d:2000,rot:0,color:'#a0bcd6'})
  const payload: ProjectPayload = {
    format:PROJECT_FORMAT, version:PROJECT_VERSION, activeLevelId:'occlusion-floor', worldOrigin:[0,0],
    levels:[{id:'occlusion-floor',name:'1F',elevation:0,storeyHeight:3000,shell,plan}]
  }
  const path = join(profile,'occlusion.json')
  writeFileSync(path,JSON.stringify(payload))
  const app = await electron.launch({
    args:process.platform === 'linux' ? ['--no-sandbox','.'] : ['.'],
    env:{...process.env,FLOORCRAFT_USER_DATA:profile,FLOORCRAFT_E2E:'editor'}
  })
  try {
    const page = await app.firstWindow()
    const errors: string[] = []
    page.on('pageerror',e => errors.push(e.message))
    await page.waitForFunction(() => !!window.__floorcraft)
    await app.evaluate(({BrowserWindow,dialog,Menu},file) => {
      dialog.showOpenDialog = async () => ({canceled:false,filePaths:[file]})
      const item = Menu.getApplicationMenu()?.items.flatMap(i => i.submenu?.items ?? []).find(i => i.label === '导入方案文件…')
      if (!item) throw new Error('Import command missing')
      item.click(item,BrowserWindow.getFocusedWindow()!,{} as Electron.KeyboardEvent)
    },path)
    await expect(page.locator('#gWalls [data-wall="front"]').first()).toBeVisible()
    await page.locator('[data-view="3d"]').click()
    await page.waitForFunction(() => !document.body.classList.contains('busy') && (window.View3D as any)?.testAnimationDone())
    const camera = (from: [number,number,number], to: [number,number,number]) =>
      page.evaluate(([from,to]) => (window.View3D as any).testCamera(from,to),[from,to])
    const faded = () => page.evaluate(() => (window.View3D as any).testWallOcclusion() as Record<string,number>)
    const opacity = async (id: string) => (await faded())['occlusion-floor:'+id] ?? 1

    await camera([0,4200,10000],[0,450,-1100])
    for (const id of ['front','inner-a','inner-b']) await expect.poll(() => opacity(id)).toBeLessThan(.39)
    expect(await opacity('rear')).toBe(1)
    const bed = await page.evaluate(() => (window.View3D as any).testProjection(0,500,-2050))
    await page.mouse.click(bed.x,bed.y)
    await expect(page.locator('#fName')).toHaveValue('Test bed')

    await camera([0,4200,-10000],[0,450,1000])
    await expect.poll(() => opacity('rear')).toBeLessThan(.39)
    await expect.poll(() => opacity('front')).toBe(1)
    const display = page.locator('#editorDisplay summary')
    await display.click()
    const toggle = page.locator('#wallOcclusionBtn')
    await expect(toggle).toHaveAttribute('aria-pressed','true')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed','false')
    await expect.poll(faded).toEqual({})
    await toggle.click()
    await expect.poll(() => opacity('rear')).toBeLessThan(.39)

    await camera([0,15000,0],[0,450,0])
    await expect.poll(faded).toEqual({})
    await camera([0,4200,10000],[0,450,-1100])
    await expect.poll(() => opacity('front')).toBeLessThan(.39)
    await display.click()
    await page.locator('[data-mode="walk"]').click()
    await expect.poll(faded).toEqual({})
    expect(errors).toEqual([])
  } finally {
    await app.close()
    rmSync(profile,{recursive:true,force:true})
  }
})
