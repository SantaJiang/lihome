import { test, expect } from '@playwright/test'
import { closePair, openPair, snapshot, normalize, type Pair } from './helpers'

let pair: Pair
test.beforeEach(async ({ browser }) => { pair = await openPair(browser) })
test.afterEach(async () => { await closePair(pair) })

async function switchLang(page: Pair['ref'], lang: 'zh' | 'zht' | 'en'){
  await page.locator(`#langSel [data-lang="${lang}"]`).click()
  await page.waitForTimeout(120)
}

for (const lang of ['zht', 'en', 'zh'] as const){
  test(`language ${lang} matches exactly`, async () => {
    await switchLang(pair.ref, lang)
    await switchLang(pair.app, lang)
    const a = await snapshot(pair.ref)
    const b = await snapshot(pair.app)
    for (const key of ['ls', 'svg', 'panel', 'fab', 'subtitle', 'tip', 'ratio', 'sbText', 'lang', 'title'] as const){
      expect(b[key], key).toBe(a[key])
    }
    expect(await pair.app.locator('#tip').textContent()).toBe(await pair.ref.locator('#tip').textContent())
    expect(await pair.app.locator('#langSel .on').getAttribute('data-lang')).toBe(lang)
    expect(normalize(await pair.app.locator('body').innerText())).toBe(normalize(await pair.ref.locator('body').innerText()))
  })
}

test('traditional conversion and English names match', async () => {
  await switchLang(pair.ref, 'zht')
  await switchLang(pair.app, 'zht')
  expect(await pair.app.locator('#panel').innerText()).toBe(await pair.ref.locator('#panel').innerText())
  await switchLang(pair.ref, 'en')
  await switchLang(pair.app, 'en')
  expect(await pair.app.locator('#panel').innerText()).toBe(await pair.ref.locator('#panel').innerText())
  expect(await pair.app.locator('#tip').textContent()).toBe(await pair.ref.locator('#tip').textContent())
})