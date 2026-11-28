import { describe, expect, it } from 'vitest'
import { emptyShell } from '../../src/shared/project'
import {
  addFloorHole,
  addWall,
  bindWallEnds,
  detachWallEnd,
  moveJoint,
  moveWall,
  placeOpening,
  openingFromDrag,
  removeFloorHole,
  removeOpening,
  removeWall,
  setOpeningProps,
  setOpeningWidth,
  setWallHeight,
  setWallLength,
  setWallProps
} from '../../src/renderer/core/shell-edit'
import { wallCornerJoins, wallLength } from '../../src/renderer/core/wall-geometry'

function shell(){ return emptyShell({ x: -4000, y: -3000, w: 8000, h: 6000 }) }
function rect(){
  const s = shell()
  const a = addWall(s, [-3000, -2000], [3000, -2000], { thickness: 120, height: 2800 })
  const b = addWall(s, [3000, -2000], [3000, 2000], { thickness: 120, height: 2800 })
  const c = addWall(s, [3000, 2000], [-3000, 2000], { thickness: 120, height: 2800 })
  const d = addWall(s, [-3000, 2000], [-3000, -2000], { thickness: 120, height: 2800 })
  return { s, walls: [a, b, c, d] as NonNullable<(typeof a)>[] }
}

describe('shell editing', () => {
  it('adds walls with stable ids and rejects tiny walls', () => {
    const s = shell()
    const w = addWall(s, [0, 0], [2000, 0], { thickness: 240, height: 2800, kind: 'e' })!
    expect(w.id).toMatch(/^w-/)
    expect(w.thickness).toBe(240)
    expect(w.kind).toBe('e')
    expect(addWall(s, [0, 0], [50, 0])).toBeNull()
    expect(s.walls).toHaveLength(1)
  })

  it('places, clamps, resizes and removes openings', () => {
    const { s } = rect()
    const top = s.walls[0]
    const r = placeOpening(s, top.id, 'door', .5, 900)
    expect(r.opening).toBeTruthy()
    expect(r.opening!.head).toBe(2100)
    expect(placeOpening(s, top.id, 'door', .5, 900).error).toBe('overlap')
    const nearEnd = placeOpening(s, top.id, 'window', .01, 1200)
    expect(nearEnd.opening).toBeTruthy()
    expect(nearEnd.opening!.t).toBeGreaterThan(0.1)
    expect(setOpeningWidth(s, nearEnd.opening!.id, 2000)).toBe(true)
    expect(s.openings.find(o => o.id === nearEnd.opening!.id)!.width).toBe(2000)
    expect(removeOpening(s, r.opening!.id)).toBe(true)
    expect(s.openings).toHaveLength(1)
  })

  it('clamps opening heads to wall height', () => {
    const { s } = rect()
    const top = s.walls[0]
    const r = placeOpening(s, top.id, 'window', .5, 1200)!
    setWallHeight(s, top.id, 2000)
    const o = s.openings.find(x => x.id === r.opening!.id)!
    expect(o.head!).toBeLessThanOrEqual(1980)
    setOpeningProps(s, o.id, { entry: true })
    expect(o.entry).toBe(true)
  })

  it('moves walls and shared joints', () => {
    const { s, walls } = rect()
    moveJoint(s, walls[0].id, 'b', 100, 100)
    expect(s.walls[0].b).toEqual([3100, -1900])
    expect(s.walls[1].a).toEqual([3100, -1900])
    moveWall(s, walls[2].id, 0, 100)
    expect(s.walls[2].a[1]).toBe(2100)
    expect(s.walls[1].b[1]).toBe(2100) // shared corner follows
  })

  it('detaches a coincident endpoint and can bind it again after reopening', () => {
    const { s, walls: [top,right] } = rect()
    expect(detachWallEnd(s,top.id,'b')).toBe(true)
    expect(top.b).toEqual(right.a)
    expect(wallCornerJoins(s.walls)).toHaveLength(3)

    const reopened: typeof s = JSON.parse(JSON.stringify(s))
    const [first,second] = reopened.walls
    expect(moveJoint(reopened,first.id,'b',-250,0)).toBe(1)
    expect(second.a).toEqual([3000,-2000])
    expect(bindWallEnds(reopened,first.id,'b',second.id,'a')).toBe(true)
    expect(first.b).toEqual(second.a)
    expect(moveJoint(reopened,first.id,'b',0,100)).toBe(2)
    expect(second.a).toEqual([3000,-1900])
  })

  it('resizes a wall by chord length and moves the shared joint', () => {
    const { s, walls } = rect()
    const top = walls[0]
    expect(setWallLength(s, top.id, 5000)).toBe(true)
    expect(Math.hypot(top.b[0] - top.a[0], top.b[1] - top.a[1])).toBeCloseTo(5000, 3)
    expect(walls[1].a[0]).toBe(top.b[0])
    expect(setWallLength(s, top.id, 50)).toBe(true)
    expect(Math.hypot(top.b[0] - top.a[0], top.b[1] - top.a[1])).toBeCloseTo(100, 3)
  })

  it('supports sagitta and arc length', () => {
    const s = shell()
    const w = addWall(s, [0, 0], [2000, 0], { thickness: 120 })!
    setWallProps(s, w.id, { arcSagitta: 300 })
    expect(w.arcSagitta).toBe(300)
    expect(wallLength(w)).toBeGreaterThan(2000)
    setWallProps(s, w.id, { arcSagitta: 0 })
    expect(w.arcSagitta).toBeUndefined()
    expect(wallLength(w)).toBeCloseTo(2000, 5)
  })

  it('removes walls and their openings', () => {
    const { s } = rect()
    const top = s.walls[0]
    placeOpening(s, top.id, 'door', .5, 900)
    expect(removeWall(s, top.id)).toBe(true)
    expect(s.walls).toHaveLength(3)
    expect(s.openings).toHaveLength(0)
  })

  it('adds and removes floor holes', () => {
    const s = shell()
    addFloorHole(s, [0, 0, 1200, 800])
    expect(s.floorHoles).toHaveLength(1)
    const id = s.floorHoles[0].id
    removeFloorHole(s, id)
    expect(s.floorHoles).toHaveLength(0)
  })
})
it('measures dragged openings within the wall and preserves full-height passage semantics', () => {
  const s = shell()
  const w = addWall(s,[0,0],[4000,0],{height:3000})!
  const span = openingFromDrag(s,w,.65,.35)
  expect(span.width).toBeCloseTo(1200)
  expect(span.t).toBeCloseTo(.5)
  expect(openingFromDrag(s,w,.1,.1).error).toBe('drag-too-short')
  const o = placeOpening(s,w.id,'passage',span.t!,span.width!,{fullHeight:true}).opening!
  expect(openingFromDrag(s,w,.32,.60).error).toBe('overlap')
  expect(o.head).toBe(3000)
  setWallHeight(s,w.id,3200)
  expect(o.head).toBe(3200)
  const legacy = placeOpening(s,w.id,'passage',.15,500).opening!
  expect(legacy.head).toBe(2100)
})
