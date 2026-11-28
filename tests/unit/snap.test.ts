import { afterEach, describe, expect, it } from 'vitest'
import { beginResize, resizeOutline } from '../../src/renderer/core/resize-snap'
import { snapMove } from '../../src/renderer/core/geometry'
import { replaceState, ui, view } from '../../src/renderer/core/state'
import { applyLevel, DEMO_PROJECT } from '../../src/renderer/core/shell'
import { emptyShell, type Furniture, type Level } from '../../src/shared/project'

const table: Furniture = { id: 'a', type: 'table', name: 'Table', cx: 0, cy: 0, w: 1000, d: 1000, rot: 0, color: '#ccc' }
const chair: Furniture = { id: 'b', type: 'chair', name: 'Chair', cx: 555, cy: 0, w: 100, d: 100, rot: 0, color: '#ccc' }

function testLevel(): Level {
  return {
    id: 'L-test',
    name: 'T',
    elevation: 0,
    storeyHeight: 2800,
    shell: emptyShell({ x: -4000, y: -3000, w: 8000, h: 6000 }),
    plan: { furniture: [table, chair], rooms: {}, demolished: [], measures: [] }
  }
}

afterEach(() => {
  delete (globalThis as any).window
  applyLevel(DEMO_PROJECT.levels[0])
  replaceState(DEMO_PROJECT.levels[0].plan)
})

describe('furniture snapping', () => {
  it('snaps to a neighbouring furniture edge on desktop', () => {
    const level = testLevel()
    applyLevel(level)
    replaceState(level.plan)
    ui.layers.wallSnap = true
    view.s = 1
    Object.defineProperty(globalThis, 'window', { value: { desktop: {} }, configurable: true })
    expect(snapMove(chair, 555, 0)).toEqual([550, 0])
  })

  it('keeps the original grid-only behaviour on the web/parity build', () => {
    const level = testLevel()
    applyLevel(level)
    replaceState(level.plan)
    ui.layers.wallSnap = true
    view.s = 1
    expect(snapMove(chair, 555, 0)).toEqual([560, 0])
  })
})

describe('resize snapping', () => {
  const box = {cx:0,cy:0,w:1000,d:1000,rot:0}
  const target = (cx: number,cy: number,blocks = true) => ({
    outline:resizeOutline({cx,cy,w:100,d:100,rot:0}),blocks
  })

  it('holds at first contact, then allows overlap without moving the fixed corner', () => {
    const resize = beginResize(box,[505,505],[false,false],[target(570,0)])
    expect(resize([522,505],1)).toMatchObject({cx:10,w:1020,d:1000,snaps:[{kind:'contact',side:1},undefined]})
    expect(resize([536,505],1).w).toBe(1020)
    expect(resize([544,505],1)).toMatchObject({cx:19.5,w:1039,snaps:[undefined,undefined]})
    expect(resize([545,505],1).w).toBe(1040)
  })

  it('aligns adjacent edges without an initial jump and lets Shift release the guide', () => {
    const resize = beginResize(box,[505,505],[false,false],[target(570,-565)])
    expect(resize([505,605],1)).toMatchObject({w:1000,d:1100})
    expect(resize([523,605],1)).toMatchObject({w:1020,snaps:[{kind:'alignment',side:1},undefined]})
    expect(resize([528,605],1,false)).toMatchObject({w:1023,snaps:[undefined,undefined]})
  })

  it('resolves contact on the negative edge of a rotated, center-anchored object', () => {
    const resize = beginResize({...box,rot:90},[-500,500],[true,true],[target(0,-565)])
    expect(resize([-500,512],1)).toMatchObject({cx:0,cy:0,w:1030,d:1000,snaps:[{kind:'contact',side:-1},undefined]})
    expect(resize([-500,534],1)).toMatchObject({cx:0,cy:0,w:1068,snaps:[undefined,undefined]})
  })

  it('keeps the depth of a thin object when only its width changes', () => {
    const resize = beginResize({...box,d:85},[505,45],[false,false],[])
    expect(resize([605,45],1)).toMatchObject({w:1100,d:85,cy:0})
  })
})
