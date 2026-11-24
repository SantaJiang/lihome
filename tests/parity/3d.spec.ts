import { test, expect } from '@playwright/test'
import { closePair, openPair, shotPair, pixelDiffRatio, domClick, type Pair } from './helpers'

let pair: Pair
test.beforeEach(async ({ browser }) => { pair = await openPair(browser) })
test.afterEach(async () => { await closePair(pair) })

async function enter3D(){
  await pair.ref.keyboard.press('t')
  await pair.app.keyboard.press('t')
  for (const p of [pair.ref, pair.app]){
    await p.waitForFunction(() => document.querySelector('#stage')?.classList.contains('is3d'), null, { timeout: 15_000 })
  }
  await pair.ref.waitForTimeout(3000)
  await pair.app.waitForTimeout(3000)
}

async function compare(label: string, delay = 700){
  await pair.ref.waitForTimeout(delay)
  await pair.app.waitForTimeout(delay)
  const shots = await shotPair(pair)
  expect(pixelDiffRatio(shots.ref, shots.app), label).toBeLessThan(0.0075)
}

test('3D toggles, camera presets, sunlight and room flight match', async () => {
  await enter3D()
  await compare('default iso')

  for (const p of [pair.ref, pair.app]) await domClick(p, '[data-cut="1.2"]')
  await compare('cut walls')

  for (const p of [pair.ref, pair.app]) await domClick(p, '#toggles3d [data-t="night"]')
  await compare('night')

  for (const p of [pair.ref, pair.app]) await p.evaluate(() => {
    const el = document.querySelector('#sun') as HTMLInputElement
    el.value = '17.5'
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await compare('sunset')

  for (const p of [pair.ref, pair.app]) await domClick(p, '#toggles3d [data-t="labels"]')
  await compare('labels off')
  for (const p of [pair.ref, pair.app]) await domClick(p, '#toggles3d [data-t="furn"]')
  await compare('furniture off')
  for (const p of [pair.ref, pair.app]) await domClick(p, '#toggles3d [data-t="furn"]')
  for (const p of [pair.ref, pair.app]) await domClick(p, '#toggles3d [data-t="labels"]')
  for (const p of [pair.ref, pair.app]) await domClick(p, '#toggles3d [data-t="night"]')

  for (const p of [pair.ref, pair.app]) await domClick(p, '#vTop')
  await compare('top view', 1500)
  for (const p of [pair.ref, pair.app]) await domClick(p, '#vIso')
  await compare('iso view', 1500)

  for (const p of [pair.ref, pair.app]) await domClick(p, '#roomList button[data-room="living"]')
  await compare('fly to living', 1400)

  for (const p of [pair.ref, pair.app]) await domClick(p, '#modes3d [data-mode="walk"]')
  await compare('walk mode entry', 800)
  for (const p of [pair.ref, pair.app]) await domClick(p, '#walkExit')
  await compare('walk mode exit', 1600)

  expect(await pair.app.locator('#roomList button').allTextContents()).toEqual(await pair.ref.locator('#roomList button').allTextContents())
  expect(pair.errors).toEqual([])
})