import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = process.cwd()

async function launch(dir: string): Promise<{ app: ElectronApplication; page: Page; errors: string[] }> {
  const app = await electron.launch({
    args: process.platform === 'linux' ? ['--no-sandbox', '.'] : ['.'],
    cwd: root,
    env: { ...process.env, FLOORCRAFT_USER_DATA: dir }
  })
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  await page.waitForSelector('#pj, #pjChrome')
  return { app, page, errors }
}

function tmp(){ return mkdtempSync(join(tmpdir(), 'floorcraft-gallery-')) }

async function createFromTemplate(page: Page, template: 'blank' | 'sample'){
  await page.locator(`.pj-template[data-template="${template}"]`).click()
  await page.waitForSelector('#pjNameInput')
  await page.locator('#pjConfirm').click()
  await page.waitForSelector('#pjChrome')
  await page.waitForTimeout(600)
}

test('fresh install shows the welcome library, not a demo document', async () => {
  const dir = tmp()
  const ctx = await launch(dir)
  try {
    expect(await ctx.page.locator('.pj-card').count()).toBe(0)
    expect(await ctx.page.locator('.pj-template[data-template="blank"]').count()).toBe(1)
    expect(await ctx.page.locator('.pj-template[data-template="sample"]').count()).toBe(1)
    expect(await ctx.page.locator('#gRooms .room').count()).toBe(0)
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('blank project opens an empty editor, closes to the library, and reopens last', async () => {
  const dir = tmp()
  let ctx = await launch(dir)
  try {
    await createFromTemplate(ctx.page, 'blank')
    expect(await ctx.page.locator('#gWalls .wall').count()).toBe(0)
    expect(await ctx.page.locator('#gRooms .room').count()).toBe(0)
    expect(await ctx.page.locator('#gFurn .furn').count()).toBe(0)
    expect(await ctx.page.locator('#pjName').inputValue()).toContain('未命名户型')

    await ctx.page.locator('#pjBack').click()
    await ctx.page.waitForSelector('#pj')
    await ctx.page.waitForTimeout(500)
    expect(await ctx.page.locator('.pj-card').count()).toBe(1)
  } finally {
    await ctx.app.close()
  }

  // Restart auto-opens the last project.
  ctx = await launch(dir)
  try {
    await ctx.page.waitForSelector('#pjChrome')
    expect(await ctx.page.locator('#gWalls .wall').count()).toBe(0)
  } finally {
    await ctx.app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('sample project has 13 rooms and can be renamed, duplicated and deleted', async () => {
  const dir = tmp()
  const ctx = await launch(dir)
  try {
    await createFromTemplate(ctx.page, 'sample')
    expect(await ctx.page.locator('#gRooms .room').count()).toBe(13)
    expect(await ctx.page.locator('#gFurn .furn').count()).toBe(46)

    await ctx.page.locator('#pjBack').click()
    await ctx.page.waitForSelector('.pj-card')
    await ctx.page.waitForTimeout(800)

    // thumbnail written by the close flush
    const projectsDir = join(dir, 'projects')
    const ids = readdirSync(projectsDir).filter((n) => !n.startsWith('.'))
    expect(ids.length).toBe(1)
    expect(existsSync(join(projectsDir, ids[0], 'thumb.png'))).toBe(true)

    // rename
    await ctx.page.locator(`[data-act="rename"][data-id="${ids[0]}"]`).click()
    const nameInput = ctx.page.locator('#pjNameInput')
    await nameInput.fill('我的样板间')
    await ctx.page.locator('#pjConfirm').click()
    await ctx.page.waitForTimeout(500)
    expect(await ctx.page.locator('.pj-card b').first().textContent()).toContain('我的样板间')

    const search = ctx.page.locator('#pjSearch')
    await search.fill('样间')
    await expect(ctx.page.locator('.pj-card')).toHaveCount(0)
    await search.press('ArrowLeft')
    await ctx.page.keyboard.insertText('板')
    await expect(search).toHaveValue('样板间')
    await expect(search).toBeFocused()
    await expect(ctx.page.locator('.pj-card')).toHaveCount(1)
    await search.fill('')


    // duplicate
    await ctx.page.locator(`[data-act="dup"][data-id="${ids[0]}"]`).click()
    await ctx.page.waitForTimeout(600)
    expect(await ctx.page.locator('.pj-card').count()).toBe(2)

    // delete one copy
    const cards = ctx.page.locator('.pj-card')
    const delId = await cards.nth(1).getAttribute('data-open')
    await ctx.page.locator(`[data-act="del"][data-id="${delId}"]`).click()
    await ctx.page.locator('#pjConfirm').click()
    await ctx.page.waitForTimeout(600)
    expect(await ctx.page.locator('.pj-card').count()).toBe(1)

    // Language changed in the library must also reach the already-loaded editor.
    await ctx.page.locator('#pjLangs [data-lang="en"]').click()
    await ctx.page.waitForTimeout(500)
    expect(await ctx.page.evaluate(() => document.documentElement.lang)).toBe('en')
    await ctx.page.locator('.pj-card').first().click()
    await ctx.page.waitForSelector('#pjChrome')
    await ctx.page.waitForTimeout(600)
    expect(await ctx.page.evaluate(() => document.documentElement.lang)).toBe('en')
    expect(await ctx.page.locator('#gRooms .room').count()).toBe(13)
    expect(ctx.errors).toEqual([])
  } finally {
    await ctx.app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})