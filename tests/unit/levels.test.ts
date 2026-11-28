import { describe, expect, it } from 'vitest'
import { docFromImport, importedProject, makeBlankProject, makeSampleProject, projectFileOf } from '../../src/renderer/projects/factory'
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

it('exports the active floor as a portable project and retains openings derived from stairs below', () => {
  const p = makeBlankProject('Two floors')
  const lower = p.levels[0]
  lower.plan.furniture.push({id:'stairs',type:'stairs',name:'Stairs',cx:500,cy:-200,w:1000,d:3000,rot:90,color:'#aaa'})
  const upper = addLevel(p,'blank')
  upper.storeyHeight = 3250
  const before = structuredClone(p)
  const whole = projectFileOf(p)
  const floor = projectFileOf(p,'floor')
  expect(whole.levels).toEqual(before.levels)
  expect(floor.name).toBe('Two floors - 2F')
  expect(floor.levels).toHaveLength(1)
  expect(floor.activeLevelId).toBe(upper.id)
  expect(floor.levels[0]).toMatchObject({id:upper.id,elevation:0,storeyHeight:3250})
  expect(floor.levels[0].shell.floorHoles).toEqual(effectiveFloorHoles(p,upper.id))
  expect(p).toEqual(before)
  const importedFloor = docFromImport(JSON.stringify(floor),'ignored.json')
  expect(importedFloor.doc?.meta.name).toBe('Two floors - 2F')
  expect(importedFloor.doc?.levels).toEqual(floor.levels)
  expect(importedProject(importedFloor.doc!,'floor').meta.name).toBe('Two floors - 2F')
  const importedAll = docFromImport(JSON.stringify(whole),'ignored.json').doc!
  expect(importedAll.meta.name).toBe('Two floors')
  expect(importedAll.levels).toHaveLength(2)
  const activeOnly = importedProject(importedAll,'floor')
  expect(activeOnly.levels).toEqual(floor.levels)
  expect(activeOnly.meta.name).toBe('Two floors - 2F')
  const nameless = { ...whole }
  delete (nameless as { name?: string }).name
  expect(docFromImport(JSON.stringify(nameless),'Saved name').doc?.meta.name).toBe('Saved name')
})
