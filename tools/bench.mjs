import { chromium, _electron as electron } from '@playwright/test'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = process.cwd()
const threeRoot = resolve(root, 'node_modules/three')
const servers = []

function serve(dir, port){
  const child = spawn(process.execPath, ['tools/serve.mjs', dir, String(port)], { cwd: root, stdio: 'ignore' })
  servers.push(child)
  return new Promise((res) => setTimeout(res, 500))
}

async function routeThree(page){
  await page.route('https://cdn.jsdelivr.net/npm/three@0.160.0/**', async (route) => {
    const rel = new URL(route.request().url()).pathname.replace('/npm/three@0.160.0/', '')
    const file = resolve(threeRoot, rel)
    if (!existsSync(file)) return route.fulfill({ status: 404, body: 'missing' })
    await route.fulfill({
      status: 200,
      path: file,
      headers: { 'content-type': rel.endsWith('.js') ? 'text/javascript' : 'application/octet-stream', 'access-control-allow-origin': '*' }
    })
  })
}

async function frames(page, ms, during){
  await page.evaluate(() => {
    window.__benchFrames = []
    let last = performance.now()
    const tick = (t) => {
      window.__benchFrames.push(t - last)
      last = t
      if (!window.__benchStop) requestAnimationFrame(tick)
    }
    window.__benchStop = false
    requestAnimationFrame(tick)
  })
  if (during) await during()
  await page.waitForTimeout(ms)
  return page.evaluate(() => {
    window.__benchStop = true
    const f = window.__benchFrames.slice(2)
    f.sort((a, b) => a - b)
    return { count: f.length, median: f[Math.floor(f.length / 2)], p95: f[Math.floor(f.length * .95)], max: f[f.length - 1] }
  })
}

async function measureWeb(browser, url, label){
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  await routeThree(page)
  const t0 = Date.now()
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('#gRooms .room')
  const ready = Date.now() - t0
  const drag = await frames(page, 700, async () => {
    await page.mouse.move(820, 500)
    await page.mouse.down()
    for (let i = 0; i < 30; i++){ await page.mouse.move(820 + i * 4, 500 + Math.sin(i / 5) * 30); await page.waitForTimeout(16) }
    await page.mouse.up()
  })
  await page.keyboard.press('t')
  await page.waitForFunction(() => document.querySelector('#stage')?.classList.contains('is3d'), null, { timeout: 15_000 })
  await page.waitForTimeout(2500)
  const orbit = await frames(page, 3000)
  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0]
    return { domContentLoaded: n?.domContentLoadedEventEnd, load: n?.loadEventEnd }
  })
  await page.close()
  return { label, readyMs: ready, drag, orbit, nav }
}

const out = { generatedAt: new Date().toISOString(), platform: process.platform, arch: process.arch }
try {
  await serve('out/web', 8030)
  await serve('reference', 8031)
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  out.web = []
  out.web.push(await measureWeb(browser, 'http://127.0.0.1:8031/index.html', 'reference'))
  out.web.push(await measureWeb(browser, 'http://127.0.0.1:8030/', 'floorcraft'))
  await browser.close()

  const dir = mkdtempSync(join(tmpdir(), 'floorcraft-bench-'))
  const t0 = Date.now()
  const app = await electron.launch({ args: ['.'], cwd: root, env: { ...process.env, FLOORCRAFT_USER_DATA: dir } })
  const page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await page.waitForSelector('#gRooms .room')
  out.electron = { startupMs: Date.now() - t0 }
  out.electron.plan2d = await frames(page, 1000)
  await page.keyboard.press('t')
  await page.waitForFunction(() => document.querySelector('#stage')?.classList.contains('is3d'), null, { timeout: 15_000 })
  await page.waitForTimeout(2500)
  out.electron.orbit = await frames(page, 3000)
  out.electron.memory = await app.evaluate(({ app }) => app.getAppMetrics().map((m) => ({ type: m.type, rssKb: m.memory?.workingSetSize })))
  await app.close()
  rmSync(dir, { recursive: true, force: true })
  writeFileSync('docs/performance.json', JSON.stringify(out, null, 2) + '\n')
  console.log(JSON.stringify(out, null, 2))
} finally {
  for (const s of servers) s.kill()
}