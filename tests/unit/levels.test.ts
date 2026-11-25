import { describe, expect, it } from 'vitest'
import { DEMO_PROJECT } from '../../src/renderer/core/shell'
import {
  addLevel,
  effectiveFloorHoles,
  recomputeElevations,
  removeLevel
} from '../../src/renderer/core/levels'

function project(){
  const p = structuredClone(DEMO_PROJECT)
  p.levels[0].shell.rooms = p.levels[0].shell.rooms.map((r) => ({ ...r }))
  return p
}

describe('floors', () => {
  it('adds a floor above and computes elevations', () => {
    const p = project()
    const level = addLevel(p, 'blank')
    expect(p.levels).toHaveLength(2)
    expect(p.activeLevelId).toBe(level.id)
    expect(p.levels[0].elevation).toBe(0)
    expect(p.levels[1].elevation).toBe(2800)
    p.levels[1].storeyHeight = 3200
    recomputeElevations(p)
    expect(p.levels[1].elevation).toBe(2800)
  })

  it('derives stairwell openings for the floor above', () => {
    const p = project()
    const upper = addLevel(p, 'blank')
    p.activeLevelId = p.levels[0].id
    p.levels[0].plan.furniture.push({
      id: 'stair1', type: 'stairs', name: '楼梯', cx: 1000, cy: 500, w: 1000, d: 3000, rot: 0, color: '#d9c3a3'
    })
    const holes = effectiveFloorHoles(p, upper.id)
    expect(holes).toHaveLength(1)
    expect(holes[0].rect).toEqual([500, -1000, 1500, 2000])
    expect(effectiveFloorHoles(p, p.levels[0].id)).toHaveLength(0)
  })

  it('keeps at least one floor and falls back to a remaining floor', () => {
    const p = project()
    const upper = addLevel(p, 'blank')
    expect(removeLevel(p, upper.id)).toBe(true)
    expect(p.levels).toHaveLength(1)
    expect(p.activeLevelId).toBe(p.levels[0].id)
    expect(removeLevel(p, p.levels[0].id)).toBe(false)
  })
})