// Run `pnpm build` first. Pass an alternate built checkout to compare it.
import { _electron as electron } from '@playwright/test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const target = resolve(process.argv[2] ?? '.')
const profile = await mkdtemp(join(tmpdir(), 'lihome-editor-bench-'))
const errors = []
const quantile = (samples, fraction) => [...samples].sort((a, b) => a - b)[Math.ceil(samples.length * fraction) - 1]
const summary = samples => ({ p50: quantile(samples, .5), p95: quantile(samples, .95), max: Math.max(...samples) })

try {
  const started = performance.now()
  const app = await electron.launch({
    cwd: target,
    args: process.platform === 'linux' ? ['--no-sandbox', '.'] : ['.'],
    env: { ...process.env, FLOORCRAFT_USER_DATA: profile, FLOORCRAFT_E2E: 'editor' }
  })
  try {
    const page = await app.firstWindow()
    page.on('pageerror', error => errors.push(error.message))
    await page.locator('#gRooms .room').first().waitFor()
    const startupMs = performance.now() - started
    await page.locator('#libSearch').fill('沙发')
    await page.waitForTimeout(1500)
    const search = await page.evaluate(() => {
      const search = document.querySelector('#libSearch')
      const timings = []
      for (const value of ['沙发', '沙', 'sofa', 's', '', '沙发', 's', 'sofa', '']) {
        search.value = value
        const before = performance.now()
        search.dispatchEvent(new Event('input', { bubbles: true }))
        document.querySelector('#libItems').getBoundingClientRect()
        timings.push(performance.now() - before)
      }
      return timings
    })
    await page.locator('#libSearch').fill('沙发')
    const scene = await page.evaluate(() => {
      const samples = new Map()
      const countCall = proto => {
        for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
          const draw = proto[name]
          if (!draw) continue
          proto[name] = function (...args) {
            if (this.canvas.parentElement?.id === 'view3d') samples.set(this, (samples.get(this) ?? 0) + 1)
            return draw.apply(this, args)
          }
        }
      }
      countCall(WebGL2RenderingContext.prototype)
      countCall(WebGLRenderingContext.prototype)
      window.benchDraws = () => [...samples.values()].reduce((total, count) => total + count, 0)
      return window.__floorcraft.state.furniture.length
    })
    async function sampleTransition(){
      await page.evaluate(() => {
        const stage = document.querySelector('#stage')
        const intervals = []
        let last = null
        window.benchTransition = new Promise(resolve => {
          function sample(now){
            if (stage.classList.contains('animating') && !window.View3D.testAnimationDone()){
              if (last !== null) intervals.push(now - last)
              last = now
            } else if (last !== null){
              resolve(intervals)
              return
            }
            requestAnimationFrame(sample)
          }
          requestAnimationFrame(sample)
        })
      })
    }
    async function transitionStats(){
      const intervals = await page.evaluate(() => window.benchTransition)
      return { samples:intervals.length, over25Ms:intervals.filter(ms => ms > 25).length, ...summary(intervals) }
    }
    await sampleTransition()
    const enterStart = performance.now()
    await page.locator('#viewSeg [data-view="3d"]').click()
    await page.waitForFunction(() => document.querySelector('#stage').classList.contains('is3d'))
    const first3DMs = performance.now() - enterStart
    await page.waitForFunction(() => window.View3D.testAnimationDone() && !document.body.classList.contains('busy'))
    const first3DInteractiveMs = performance.now() - enterStart
    const enterMotionFrameMs = await transitionStats()
    const frameSamples = async (motion, frames = 90) => page.evaluate(async ({ motion, frames }) => {
      const samples = [], begin = window.benchDraws()
      let last = await new Promise(requestAnimationFrame)
      const canvas = document.querySelector('#view3d canvas')
      for (let i = 0; i < frames; i++) {
        if (motion === 'orbit') canvas.dispatchEvent(new WheelEvent('wheel', {
          deltaY: i % 12 < 6 ? 12 : -12, bubbles: true, cancelable: true
        }))
        if (motion === 'rotate') window.View3D.testCamera(
          [8500 + Math.sin(i / 20) * 1500, 6000, 11500], [6000, 1500, 6500])
        const now = await new Promise(requestAnimationFrame)
        samples.push(now - last)
        last = now
      }
      return { samples, drawCalls: window.benchDraws() - begin }
    }, { motion, frames })
    const orbit = await frameSamples('orbit')
    const rotating = await frameSamples('rotate')
    await page.waitForTimeout(650)
    const idle = await frameSamples('idle', 60)

    const dragStart = await page.evaluate(() => {
      const item = window.__floorcraft.state.furniture.find(f => f.type === 'sofa')
      window.select({kind:'furn',id:item.id})
      window.View3D.testCamera([item.cx+600,7600,item.cy+900],[item.cx,0,item.cy])
      return window.View3D.testProjection(item.cx,550,item.cy)
    })
    await page.waitForTimeout(250)
    await page.mouse.move(dragStart.x,dragStart.y)
    await page.mouse.down()
    const drag3D = await page.evaluate(async start => {
      const canvas = document.querySelector('#view3d canvas')
      const sofa = window.__floorcraft.state.furniture.find(f => f.type === 'sofa')
      const originalX = sofa.cx
      const frame = () => new Promise(requestAnimationFrame)
      let missedFirstFrame = 0
      const samples = 12
      for (let i = 0; i < samples; i++){
        await frame()
        const before = window.benchDraws()
        canvas.dispatchEvent(new PointerEvent('pointermove', {
          pointerId:1, pointerType:'mouse', clientX:start.x+12+(i%2)*10, clientY:start.y, shiftKey:true
        }))
        await frame()
        if (window.benchDraws() === before) missedFirstFrame++
        await frame()
      }
      if (sofa.cx === originalX) throw new Error('Benchmark did not move the 3D furniture')
      const beforeRelease = performance.now()
      canvas.dispatchEvent(new PointerEvent('pointerup', {pointerId:1,pointerType:'mouse'}))
      return { samples, missedFirstFrame, releaseWorkMs:performance.now()-beforeRelease }
    },dragStart)
    await page.mouse.up()


    await page.locator('#modes3d [data-mode="walk"]').click()
    await page.locator('#walkOverlay').click()
    await page.waitForFunction(() => document.pointerLockElement || document.querySelector('#joy').style.display === 'block')
    const segments = []
    for (const key of ['w', 's']){
      await page.keyboard.down(key)
      try { segments.push(await frameSamples('walk', 35)) }
      finally { await page.keyboard.up(key) }
    }
    const walkSamples = segments.flatMap(segment => segment.samples)
    const walkCalls = segments.reduce((total, segment) => total + segment.drawCalls, 0)
    if (!walkCalls) throw new Error('Benchmark did not move in walk mode')
    await page.locator('#walkExit').evaluate(button => button.click())
    await page.waitForFunction(() => window.View3D.testAnimationDone())

    await sampleTransition()
    const exitStart = performance.now()
    await page.locator('#viewSeg [data-view="2d"]').click()
    await page.waitForFunction(() => !document.querySelector('#stage').classList.contains('is3d') && !document.body.classList.contains('busy'))
    const exit3DInteractiveMs = performance.now() - exitStart
    const exitMotionFrameMs = await transitionStats()
    const enterAgain = performance.now()
    await page.locator('#viewSeg [data-view="3d"]').click()
    await page.waitForFunction(() => document.querySelector('#stage').classList.contains('is3d'))
    const repeat3DMs = performance.now() - enterAgain
    await page.waitForFunction(() => window.View3D.testAnimationDone() && !document.body.classList.contains('busy'))
    await page.locator('#viewSeg [data-view="2d"]').click()
    await page.waitForFunction(() => !document.querySelector('#stage').classList.contains('is3d') && !document.body.classList.contains('busy'))

    const drag = await page.evaluate(async () => {
      const api = window.__floorcraft
      const furniture = api.state.furniture.find(item => item.type === 'sofa')
      const original = { ...furniture }
      const initialCount = api.state.furniture.length
      for (let i = 0; i < 600; i++){
        api.state.furniture.push({ ...original, id: 'bench-' + i, cx: -7000 - i * 120, cy: -5000 })
      }
      api.renderAll()
      const svg = document.querySelector('#plan')
      const item = document.querySelector('[data-fid="' + furniture.id + '"]')
      const { x, y } = api.toScreen(original.cx, original.cy)
      // Synthetic pointer IDs cannot be captured by Chromium.
      const capture = svg.setPointerCapture
      svg.setPointerCapture = () => {}
      item.dispatchEvent(new PointerEvent('pointerdown', { bubbles:true, button:0, pointerId:1, pointerType:'mouse', clientX:x, clientY:y }))
      const samples = [], frameIntervals = []
      let animationWork = 0
      const scheduleFrame = window.requestAnimationFrame
      window.requestAnimationFrame = callback => scheduleFrame.call(window, timestamp => {
        const start = performance.now()
        try { callback(timestamp) } finally { animationWork += performance.now() - start }
      })
      const nextFrame = () => new Promise(resolve => scheduleFrame.call(window,resolve))
      let last = await nextFrame()
      for (let i = 0; i < 60; i++){
        animationWork = 0
        const before = performance.now()
        for (let j = 0; j < 8; j++){
          svg.dispatchEvent(new PointerEvent('pointermove', {
            pointerId:1, pointerType:'mouse', clientX:x + 12 + (i * 8 + j) / 8, clientY:y + Math.sin(i / 7) * 12
          }))
        }
        const dispatchWork = performance.now() - before
        const now = await nextFrame()
        samples.push(dispatchWork + animationWork)
        frameIntervals.push(now - last)
        last = now
      }
      const moved = furniture.cx !== original.cx
      svg.dispatchEvent(new PointerEvent('pointercancel', {pointerId:1, pointerType:'mouse'}))
      svg.setPointerCapture = capture
      window.requestAnimationFrame = scheduleFrame
      api.state.furniture.splice(initialCount)
      if (!moved) throw new Error('Benchmark did not drag furniture')
      return { frameIntervals, samples }
    })
    const report = { target, startupMs, first3DMs, first3DInteractiveMs, repeat3DMs, exit3DInteractiveMs, enterMotionFrameMs, exitMotionFrameMs, drag3D, sceneFurniture: scene, librarySearchMs: summary(search),
      orbitFrameMs: summary(orbit.samples), orbitCallsPerSample: orbit.drawCalls / orbit.samples.length,
      rotationFrameMs: summary(rotating.samples), rotationCallsPerSample: rotating.drawCalls / rotating.samples.length,
      walkFrameMs: summary(walkSamples), walkCallsPerSample: walkCalls / walkSamples.length,
      idleDrawCalls: idle.drawCalls, dragBurstFrameMs: summary(drag.frameIntervals), dragWorkMs: summary(drag.samples), errors }
    console.log(JSON.stringify(report, null, 2))
    if (errors.length) process.exitCode = 1
  } finally {
    await app.close()
  }
} finally {
  await rm(profile, { recursive: true, force: true })
}
