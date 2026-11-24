import { test, expect } from '@playwright/test'
import { closePair, openPair, expectSnapshotEqual, waitStable, addFromLibraryIndex, selectRoom, domClick, type Pair } from './helpers'

let pair: Pair
test.beforeEach(async ({ browser }) => { pair = await openPair(browser) })
test.afterEach(async () => { await closePair(pair) })

function rng(seed: number){
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const actions: ((p: Pair['ref'], r: number) => Promise<void>)[] = [
  async (p, r) => { await addFromLibraryIndex(p, Math.floor(r * 60)) },
  async (p) => { await p.keyboard.press('r') },
  async (p) => { await p.keyboard.press('ArrowRight') },
  async (p) => { await p.keyboard.press('Meta+d') },
  async (p) => { await p.keyboard.press('Delete') },
  async (p) => { await p.keyboard.press('Meta+z') },
  async (p) => { await p.keyboard.press('Meta+Shift+z') },
  async (p, r) => { await domClick(p, `#layers [data-layer="${['grid', 'bearing', 'labels', 'furn', 'dims'][Math.floor(r * 5)]}"]`) },
  async (p, r) => { await domClick(p, r < .5 ? '#zoomIn' : '#zoomOut') },
  async (p, r) => { await p.keyboard.press('m'); await p.mouse.click(500 + r * 300, 350 + r * 200); await p.mouse.click(700 + r * 200, 450 + r * 150); await p.keyboard.press('v') },
  async (p, r) => { await selectRoom(p, ['living', 'kitchen', 'master', 'child'][Math.floor(r * 4)]) },
  async (p, r) => { const sel = `#panel [data-mat="${['wood', 'walnut', 'tile800', 'marble'][Math.floor(r * 4)]}"]`; if (await p.locator(sel).count()) await domClick(p, sel) },
  async (p) => { await p.keyboard.press('Escape') },
  async (p, r) => { await domClick(p, `#langSel [data-lang="${['zh', 'zht', 'en'][Math.floor(r * 3)]}"]`) }
]

for (const seed of [11, 29]){
  test(`seeded differential fuzz seed ${seed}`, async () => {
    const random = rng(seed)
    for (let i = 0; i < 30; i++){
      const r = random()
      const action = actions[Math.floor(random() * actions.length)]
      await action(pair.ref, r)
      await action(pair.app, r)
      await waitStable(pair.ref)
      await waitStable(pair.app)
      await expectSnapshotEqual(pair, `seed ${seed} step ${i}`)
    }
    expect(pair.errors).toEqual([])
  })
}