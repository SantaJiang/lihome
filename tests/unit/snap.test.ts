import { afterEach, describe, expect, it } from 'vitest'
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