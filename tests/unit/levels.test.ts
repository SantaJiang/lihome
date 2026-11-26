import { describe, expect, it } from 'vitest'
import { docFromImport, makeBlankProject, makeSampleProject } from '../../src/renderer/projects/factory'
import { DEMO_PROJECT, convertLegacyShell } from '../../src/renderer/core/shell'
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
    expect(level.storeyHeight).toBe(3000)
    p.levels[1].storeyHeight = 3200
    recomputeElevations(p)
    expect(p.levels[1].elevation).toBe(2800)
  })

  it('creates residential projects at 3000 mm and preserves explicitly saved heights', () => {
    const sample = makeSampleProject('Sample')
    const blank = makeBlankProject('Blank')
    expect(sample.levels[0].storeyHeight).toBe(3000)
    expect(blank.levels[0].storeyHeight).toBe(3000)
    const upper = addLevel(blank, 'blank')
    expect(upper.elevation).toBe(3000)
    expect(upper.storeyHeight).toBe(3000)
    expect(convertLegacyShell(3000).walls.every(wall => wall.height === (wall.kind === 'low' ? 1000 : 3000))).toBe(true)
    blank.levels[0].storeyHeight = 2850
    expect(docFromImport(JSON.stringify(blank), 'Saved').doc?.levels[0].storeyHeight).toBe(2850)
  })

  it.each(['stairs', 'switchbackstairs', 'spiralstairs'])('derives an opening above %s', (type) => {
    const p = project()
    const upper = addLevel(p, 'blank')
    p.activeLevelId = p.levels[0].id
    p.levels[0].plan.furniture.push({
      id: 'stair1', type, name: '楼梯', cx: 1000, cy: 500, w: 1000, d: 3000, rot: 0, color: '#d9c3a3'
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