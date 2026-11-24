import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import pixelmatch from 'pixelmatch'
import { closePair, openPair, expectSnapshotEqual, normalize, waitStable, addFromLibrary, domClick, waitForDownload, type Pair } from './helpers'

let pair: Pair
test.beforeEach(async ({ browser }) => { pair = await openPair(browser) })
test.afterEach(async () => { await closePair(pair) })

test('exported JSON is identical and imports identically', async () => {
  for (const p of [pair.ref, pair.app]){
    await addFromLibrary(p, '2:4')
    await p.keyboard.press('r')
  }
  await waitStable(pair.ref); await waitStable(pair.app)

  const getDownload = async (page: Pair['ref']) => {
    const download = await waitForDownload(page)
    const path = await download.path()
    return JSON.parse(readFileSync(path!, 'utf8'))
  }
  const a = await getDownload(pair.ref)
  const b = await getDownload(pair.app)
  expect(normalize(JSON.stringify(b))).toBe(normalize(JSON.stringify(a)))

  const imported = JSON.stringify({ ...a, furniture: a.furniture.slice(0, 5) })
  for (const p of [pair.ref, pair.app]){
    await p.locator('#fileIn').setInputFiles({
      name: 'plan.json',
      mimeType: 'application/json',
      buffer: Buffer.from(imported)
    })
  }
  await waitStable(pair.ref); await waitStable(pair.app)
  await expectSnapshotEqual(pair, 'import')
  expect(await pair.app.locator('#toast').textContent()).toBe(await pair.ref.locator('#toast').textContent())
})

test('reset and clear layout match', async () => {
  for (const p of [pair.ref, pair.app]){
    p.on('dialog', (d) => void d.accept())
    await addFromLibrary(p, '1:0')
    await domClick(p, '#reset')
  }
  await waitStable(pair.ref); await waitStable(pair.app)
  await expectSnapshotEqual(pair, 'reset')

  for (const p of [pair.ref, pair.app]) await domClick(p, '#clearAll')
  await waitStable(pair.ref); await waitStable(pair.app)
  await expectSnapshotEqual(pair, 'clear')
})

test('2D PNG export is pixel-identical', async () => {
  const downloadPng = async (page: Pair['ref']) => {
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 30_000 }),
      page.evaluate(() => (document.querySelector('#exportPng') as HTMLElement)?.click())
    ])
    return readFileSync((await download.path())!)
  }
  const a = PNG.sync.read(await downloadPng(pair.ref))
  const b = PNG.sync.read(await downloadPng(pair.app))
  expect(b.width).toBe(a.width)
  expect(b.height).toBe(a.height)
  const diff = new PNG({ width: a.width, height: a.height })
  const n = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 })
  expect(n / (a.width * a.height)).toBeLessThan(0.001)
})