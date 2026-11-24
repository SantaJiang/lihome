import { expect, type Page, type Browser } from '@playwright/test'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { PNG } from 'pngjs'
import pixelmatch from 'pixelmatch'

export const APP_URL = 'http://127.0.0.1:8010/'
export const REF_URL = 'http://127.0.0.1:8011/index.html'
const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.160.0/'
const threeRoot = resolve(process.cwd(), 'node_modules/three')

const MIME: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8'
}

export interface Pair {
  ref: Page
  app: Page
  errors: string[]
}

export async function openPair(browser: Browser, opts: { viewport?: { width: number; height: number }; dpr?: number } = {}): Promise<Pair> {
  const viewport = opts.viewport ?? { width: 1440, height: 900 }
  const dpr = opts.dpr ?? 1
  const errors: string[] = []
  const open = async (url: string) => {
    const context = await browser.newContext({ viewport, deviceScaleFactor: dpr })
    const page = await context.newPage()
    page.on('pageerror', (e) => errors.push(`${url} pageerror: ${e.message}`))
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${url} console: ${m.text()}`) })
    await page.route(`${THREE_CDN}**`, async (route) => {
      const rel = new URL(route.request().url()).pathname.replace('/npm/three@0.160.0/', '')
      const file = resolve(threeRoot, rel)
      if (!existsSync(file)) return route.fulfill({ status: 404, body: 'missing' })
      await route.fulfill({
        status: 200,
        path: file,
        headers: {
          'content-type': MIME[rel.slice(rel.lastIndexOf('.'))] ?? 'application/octet-stream',
          'access-control-allow-origin': '*'
        }
      })
    })
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('#gRooms .room', { timeout: 15_000 })
    await page.waitForTimeout(250)
    return page
  }
  const ref = await open(REF_URL)
  const app = await open(APP_URL)
  return { ref, app, errors }
}

export async function closePair(pair: Pair){
  await pair.ref.context().close()
  await pair.app.context().close()
}

export const normalize = (s: string | null | undefined) =>
  String(s ?? '').replace(/\bf[a-z0-9]{7,}\b/g, 'FID')

export interface Snapshot {
  ls: string
  svg: string
  panel: string
  fab: string
  fabClass: string
  toast: string
  subtitle: string
  tip: string
  ratio: string
  sbText: string
  lang: string
  title: string
  bodyClass: string
  stageClass: string
}

export async function snapshot(page: Page): Promise<Snapshot> {
  const raw = await page.evaluate(() => ({
    ls: localStorage.getItem('huxing-design-v1'),
    svg: document.querySelector('#plan')?.outerHTML,
    panel: document.querySelector('#panel')?.innerHTML,
    fab: document.querySelector('#fab')?.innerHTML,
    fabClass: document.querySelector('#fab')?.className,
    toast: document.querySelector('#toast')?.textContent,
    subtitle: document.querySelector('#subtitle')?.textContent,
    tip: document.querySelector('#tip')?.textContent,
    ratio: document.querySelector('#ratio')?.textContent,
    sbText: document.querySelector('#sbText')?.textContent,
    lang: document.documentElement.lang,
    title: document.title,
    bodyClass: document.body.className,
    stageClass: document.querySelector('#stage')?.className
  }))
  return {
    ls: normalize(raw.ls),
    svg: normalize(raw.svg),
    panel: normalize(raw.panel),
    fab: normalize(raw.fab),
    fabClass: raw.fabClass ?? '',
    toast: raw.toast ?? '',
    subtitle: raw.subtitle ?? '',
    tip: raw.tip ?? '',
    ratio: raw.ratio ?? '',
    sbText: raw.sbText ?? '',
    lang: raw.lang ?? '',
    title: raw.title ?? '',
    bodyClass: raw.bodyClass ?? '',
    stageClass: raw.stageClass ?? ''
  }
}

export async function expectSnapshotEqual(pair: Pair, label: string){
  const a = await snapshot(pair.ref)
  const b = await snapshot(pair.app)
  for (const key of Object.keys(a) as (keyof Snapshot)[]){
    if (key === 'toast') continue // transient timing, asserted separately where relevant
    expect(b[key], `${label}: ${key}`).toBe(a[key])
  }
}

export async function waitStable(page: Page){
  await page.waitForTimeout(120)
}

export async function shotPair(pair: Pair): Promise<{ ref: Buffer; app: Buffer }>{
  return { ref: await pair.ref.screenshot({ timeout: 30_000 }), app: await pair.app.screenshot({ timeout: 30_000 }) }
}

export function pixelDiffRatio(a: Buffer, b: Buffer){
  const pa = PNG.sync.read(a)
  const pb = PNG.sync.read(b)
  expect(pb.width, 'screenshot width').toBe(pa.width)
  expect(pb.height, 'screenshot height').toBe(pa.height)
  const diff = new PNG({ width: pa.width, height: pa.height })
  const n = pixelmatch(pa.data, pb.data, diff.data, pa.width, pa.height, { threshold: 0.1 })
  return n / (pa.width * pa.height)
}

export async function toggle3D(page: Page){
  await page.keyboard.press('t')
  await page.waitForFunction(() => document.body.classList.contains('m3d') && document.querySelector('#stage')?.classList.contains('is3d'), null, { timeout: 15_000 })
  await page.waitForTimeout(2600)
}

export async function interact(page: Page, fn: (p: Page) => Promise<void>){
  await fn(page)
  await waitStable(page)
}
export async function domClick(page: Page, selector: string){
  await page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement | null
    if (!el) throw new Error(`missing element: ${sel}`)
    el.click()
  }, selector)
}

export async function addFromLibrary(page: Page, key: string){
  const item = page.locator(`.item[data-key="${key}"]`)
  await item.evaluate((el) => (el as HTMLElement).scrollIntoView({ block: 'center' }))
  const box = await item.boundingBox()
  if (!box) throw new Error(`no box for library item ${key}`)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForTimeout(60)
}

export async function selectRoom(page: Page, id: string){
  const pt = await page.evaluate((roomId) => {
    const el = document.querySelector(`.room[data-room="${roomId}"]`)
    if (!el) return null
    const b = el.getBoundingClientRect()
    for (let gy = 0.2; gy <= 0.8; gy += 0.1) for (let gx = 0.2; gx <= 0.8; gx += 0.1){
      const x = b.left + b.width * gx, y = b.top + b.height * gy
      if (document.elementFromPoint(x, y) === el) return { x, y }
    }
    return null
  }, id)
  if (!pt) throw new Error(`no visible point for room ${id}`)
  await page.mouse.click(pt.x, pt.y)
  await page.waitForTimeout(60)
}

export async function selectWall(page: Page){
  const pt = await page.evaluate(() => {
    for (const el of document.querySelectorAll('#gWalls .wall')){
      const fill = el.getAttribute('fill')
      if (fill !== '#a7a195' && fill !== '#e9e3d8' && fill !== 'rgba(198,91,58,.12)') continue
      const b = el.getBoundingClientRect()
      for (let gy = 0.2; gy <= 0.8; gy += 0.2) for (let gx = 0.2; gx <= 0.8; gx += 0.2){
        const x = b.left + b.width * gx, y = b.top + b.height * gy
        if (document.elementFromPoint(x, y) === el) return { x, y }
      }
    }
    return null
  })
  if (!pt) throw new Error('no visible non-bearing wall point')
  await page.mouse.click(pt.x, pt.y)
  await page.waitForTimeout(60)
}

export async function waitForDownload(page: Page){
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 20_000 }),
    page.evaluate(() => (document.querySelector('#exportJson') as HTMLElement)?.click())
  ])
  return download
}

export async function addFromLibraryIndex(page: Page, index: number){
  const item = page.locator('.item').nth(index)
  await item.evaluate((el) => (el as HTMLElement).scrollIntoView({ block: 'center' }))
  const box = await item.boundingBox()
  if (!box) throw new Error(`no box for library index ${index}`)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForTimeout(60)
}
