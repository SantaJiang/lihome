import { test, expect } from '@playwright/test'
import { closePair, openPair, expectSnapshotEqual, shotPair, pixelDiffRatio, type Pair } from './helpers'

let pair: Pair
test.beforeEach(async ({ browser }) => { pair = await openPair(browser) })
test.afterEach(async () => { await closePair(pair) })

test('default 2D plan is identical', { tag: '@smoke' }, async () => {
  await expectSnapshotEqual(pair, 'default')
  const shots = await shotPair(pair)
  expect(pixelDiffRatio(shots.ref, shots.app)).toBeLessThan(0.001)
  expect(pair.errors).toEqual([])
})

test('shared interactive elements match and walkthrough controls are present', async () => {
  await expect(pair.app.locator('#walkFullscreen')).toHaveText('全屏')
  await expect(pair.app.locator('#walkExit')).toHaveText(await pair.ref.locator('#walkExit').textContent() ?? '')
  const inventory = async (page: Pair['ref']) =>
    page.evaluate(() =>
      [...document.querySelectorAll('button, input, select, [data-en], [data-en-title], [data-tool], [data-layer], [data-view], [data-mode], [data-t], [data-cut], [data-lang], .item, #roomList button')]
        .filter(el => !el.closest('#walkFullscreen, #walkExit'))
        .map((el) => ({
          tag: el.tagName,
          id: (el as HTMLElement).id,
          cls: (el as HTMLElement).className,
          text: (el.textContent ?? '').replace(/\s+/g, ' ').trim(),
          data: Object.fromEntries(Object.entries((el as HTMLElement).dataset))
        }))
    )
  expect(await inventory(pair.app)).toEqual(await inventory(pair.ref))
})

test('default model counts and areas are identical', async () => {
  for (const page of [pair.ref, pair.app]){
    expect(await page.locator('#gRooms .room').count()).toBe(13)
    expect(await page.locator('#gFurn .furn').count()).toBe(46)
    expect(await page.locator('#gWalls .wall').count()).toBe(48)
    expect(await page.locator('.item').count()).toBe(60)
    expect(await page.locator('#subtitle').textContent()).toContain('87.18')
  }
})

test('3D default scene is pixel-identical', async () => {
  await pair.ref.keyboard.press('t')
  await pair.app.keyboard.press('t')
  await pair.ref.waitForFunction(() => document.querySelector('#stage')?.classList.contains('is3d'), null, { timeout: 15_000 })
  await pair.app.waitForFunction(() => document.querySelector('#stage')?.classList.contains('is3d'), null, { timeout: 15_000 })
  await pair.ref.waitForTimeout(3000)
  await pair.app.waitForTimeout(3000)
  const shots = await shotPair(pair)
  expect(pixelDiffRatio(shots.ref, shots.app)).toBeLessThan(0.0075)
  const roomList = async (page: Pair['ref']) => page.locator('#roomList button').allTextContents()
  expect(await roomList(pair.app)).toEqual(await roomList(pair.ref))
  expect(pair.errors).toEqual([])
})