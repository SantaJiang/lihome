import { test, expect } from '@playwright/test'
import { closePair, openPair, expectSnapshotEqual, waitStable, addFromLibrary, selectRoom, selectWall, domClick, type Pair } from './helpers'

let pair: Pair
test.beforeEach(async ({ browser }) => { pair = await openPair(browser) })
test.afterEach(async () => { await closePair(pair) })

const actions: [string, (p: Pair['ref']) => Promise<void>][] = [
  ['add bed from library', async (p) => { await addFromLibrary(p, '0:0') }],
  ['rotate R', async (p) => { await p.keyboard.press('r') }],
  ['nudge right', async (p) => { await p.keyboard.press('ArrowRight') }],
  ['duplicate', async (p) => { await p.keyboard.press('Meta+d') }],
  ['delete', async (p) => { await p.keyboard.press('Delete') }],
  ['undo', async (p) => { await p.keyboard.press('Meta+z') }],
  ['redo', async (p) => { await p.keyboard.press('Meta+Shift+z') }],
  ['select living room', async (p) => { await selectRoom(p, 'living') }],
  ['set walnut floor', async (p) => { await domClick(p, '#panel [data-mat="walnut"]') }],
  ['rename living', async (p) => { await p.locator('#rName').fill('Living X'); await p.locator('#rName').press('Tab') }],
  ['back overview', async (p) => { await domClick(p, '#back') }],
  ['layer grid', async (p) => { await domClick(p, '#layers [data-layer="grid"]') }],
  ['layer bearing', async (p) => { await domClick(p, '#layers [data-layer="bearing"]') }],
  ['zoom 1:60', async (p) => { await domClick(p, '#s60') }],
  ['zoom 1:100', async (p) => { await domClick(p, '#s100') }],
  ['measure two clicks', async (p) => { await p.keyboard.press('m'); await p.mouse.click(600, 400); await p.mouse.click(820, 410) }],
  ['escape tool', async (p) => { await p.keyboard.press('Escape') }],
  ['demolish wall', async (p) => { await p.keyboard.press('x'); await selectWall(p) }],
  ['select tool', async (p) => { await p.keyboard.press('v') }],
  ['lang zht', async (p) => { await domClick(p, '#langSel [data-lang="zht"]') }],
  ['lang en', async (p) => { await domClick(p, '#langSel [data-lang="en"]') }],
  ['lang zh', async (p) => { await domClick(p, '#langSel [data-lang="zh"]') }],
  ['undo all', async (p) => { for (let i = 0; i < 12; i++) await p.keyboard.press('Meta+z') }],
  ['redo some', async (p) => { for (let i = 0; i < 3; i++) await p.keyboard.press('Meta+Shift+z') }]
]

test('scripted 2D interactions stay in lockstep', async () => {
  for (const [label, action] of actions){
    await action(pair.ref)
    await action(pair.app)
    await waitStable(pair.ref)
    await waitStable(pair.app)
    await expectSnapshotEqual(pair, label)
  }
  expect(pair.errors).toEqual([])
})