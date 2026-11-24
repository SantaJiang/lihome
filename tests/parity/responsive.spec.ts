import { test, expect } from '@playwright/test'
import { closePair, openPair, shotPair, pixelDiffRatio, type Pair } from './helpers'

let pair: Pair
test.beforeEach(async ({ browser }) => { pair = await openPair(browser, { viewport: { width: 900, height: 900 } }) })
test.afterEach(async () => { await closePair(pair) })

async function uiState(page: Pair['ref']){
  return page.evaluate(() => ({
    app: document.querySelector('.app')?.className,
    lib: document.querySelector('aside.lib')?.className,
    panel: document.querySelector('aside.right')?.className,
    stage: document.querySelector('#stage')?.className,
    tgLib: document.querySelector('#tgLib')?.className,
    tgPanel: document.querySelector('#tgPanel')?.className
  }))
}

test('narrow-screen drawers behave identically', async () => {
  expect(await uiState(pair.app)).toEqual(await uiState(pair.ref))

  for (const page of [pair.ref, pair.app]) await page.locator('#tgLib').click()
  expect(await uiState(pair.app)).toEqual(await uiState(pair.ref))

  for (const page of [pair.ref, pair.app]) await page.locator('#tgPanel').click()
  expect(await uiState(pair.app)).toEqual(await uiState(pair.ref))

  for (const page of [pair.ref, pair.app]) await page.keyboard.press(']')
  expect(await uiState(pair.app)).toEqual(await uiState(pair.ref))

  await pair.ref.waitForTimeout(600)
  await pair.app.waitForTimeout(600)
  const shots = await shotPair(pair)
  expect(pixelDiffRatio(shots.ref, shots.app)).toBeLessThan(0.001)
})