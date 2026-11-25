import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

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

test('every new furniture model builds in 2D and 3D', async () => {
  const ctx = await launch()
  try {
    const newKeys = [
      ...Array.from({ length: 8 }, (_, i) => `0:${12 + i}`),
      ...Array.from({ length: 8 }, (_, i) => `1:${14 + i}`),
      ...Array.from({ length: 8 }, (_, i) => `2:${11 + i}`),
      ...Array.from({ length: 8 }, (_, i) => `3:${8 + i}`),
      ...Array.from({ length: 8 }, (_, i) => `4:${9 + i}`),
      ...Array.from({ length: 8 }, (_, i) => `5:${6 + i}`)
    ]
    for (const key of newKeys){
      const item = ctx.page.locator(`.item[data-key="${key}"]`)
      await item.scrollIntoViewIfNeeded()
      await item.click()
      await ctx.page.waitForTimeout(40)
    }
    expect(await ctx.page.locator('#gFurn .furn').count()).toBe(46 + newKeys.length)
    await ctx.page.keyboard.press('t')
    await ctx.page.waitForFunction(() => document.querySelector('#stage')?.classList.contains('is3d'), null, { timeout: 20_000 })
    await ctx.page.waitForTimeout(3000)
    expect(await ctx.page.locator('#gFurn .furn').count()).toBe(94)
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(ctx.dir, { recursive: true, force: true })
  }
})

test('architecture palette places stairs and columns', async () => {
  const ctx = await launch()
  try {
    await ctx.page.locator('[data-libtab="arch"]').click()
    await ctx.page.waitForTimeout(300)
    expect(await ctx.page.locator('.arch-item').count()).toBe(12)
    const before = await ctx.page.locator('#gFurn .furn').count()
    await ctx.page.locator('#arch-stairs').click()
    await ctx.page.waitForTimeout(300)
    await ctx.page.locator('#arch-column').click()
    await ctx.page.waitForTimeout(300)
    expect(await ctx.page.locator('#gFurn .furn').count()).toBe(before + 2)
    await ctx.page.keyboard.press('t')
    await ctx.page.waitForFunction(() => document.querySelector('#stage')?.classList.contains('is3d'), null, { timeout: 20_000 })
    await ctx.page.waitForTimeout(2200)
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(ctx.dir, { recursive: true, force: true })
  }
})

test('desktop library exposes 108 items and new models render in 2D/3D', async () => {
  const ctx = await launch()
  try {
    expect(await ctx.page.locator('.item').count()).toBe(108)

    const before = await ctx.page.locator('#gFurn .furn').count()
    // bunk bed (bedroom additions start at index 12)
    await ctx.page.locator('.item[data-key="0:12"]').click()
    await ctx.page.waitForTimeout(200)
    expect(await ctx.page.locator('#gFurn .furn').count()).toBe(before + 1)
    // stairs (last category, index 0)
    await ctx.page.locator('.item[data-key="0:13"]').scrollIntoViewIfNeeded()
    await ctx.page.locator('.item[data-key="0:13"]').click()
    await ctx.page.waitForTimeout(200)
    expect(await ctx.page.locator('#gFurn .furn').count()).toBe(before + 2)

    await ctx.page.locator('#langSel [data-lang="en"]').click()
    await ctx.page.waitForTimeout(300)
    const labels = await ctx.page.locator('.item b').allTextContents()
    expect(labels).toContain('Bunk Bed')

    await ctx.page.keyboard.press('t')
    await ctx.page.waitForFunction(() => document.querySelector('#stage')?.classList.contains('is3d'), null, { timeout: 15_000 })
    await ctx.page.waitForTimeout(2500)
    expect(await ctx.page.evaluate(() => document.body.classList.contains('m3d'))).toBe(true)
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(ctx.dir, { recursive: true, force: true })
  }
})