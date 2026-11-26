import { describe, expect, it } from 'vitest'
import {
  arcInfo,
  openingRange,
  pointAt,
  polygonArea,
  projectToWall,
  sampleWallPoints,
  tangentAt,
  wallLength,
  wallCornerJoins,
  wallSegmentOutline
} from '../../src/renderer/core/wall-geometry'
import type { WallSeg } from '../../src/shared/project'

const straight = (): WallSeg => ({ id: 'w1', a: [0, 0], b: [1000, 0], thickness: 120, height: 2800, kind: 'n' })
const arc = (): WallSeg => ({ ...straight(), arcSagitta: 200 })

describe('wall geometry', () => {
  it('measures straight and diagonal walls', () => {
    expect(wallLength(straight())).toBeCloseTo(1000, 6)
    const diag: WallSeg = { ...straight(), b: [600, 800] }
    expect(wallLength(diag)).toBeCloseTo(1000, 6)
    expect(pointAt(diag, .5)).toEqual([300, 400])
    expect(tangentAt(diag, .5)).toEqual([0.6, 0.8])
  })

  it('solves a circular arc from sagitta', () => {
    const a = arcInfo(arc())!
    expect(a.r).toBeCloseTo(725, 6)
    expect(a.cx).toBeCloseTo(500, 6)
    expect(a.cy).toBeCloseTo(-525, 6)
    expect(a.length).toBeGreaterThan(1050)
    expect(a.length).toBeLessThan(1150)
    const mid = pointAt(arc(), .5)
    expect(mid[0]).toBeCloseTo(500, 4)
    expect(mid[1]).toBeCloseTo(200, 4)
  })

  it('samples and outlines walls', () => {
    const pts = sampleWallPoints(arc(), 25)
    expect(pts.length).toBeGreaterThan(10)
    expect(pts[0]).toEqual([0, 0])
    expect(pts[pts.length - 1]).toEqual([1000, 0])
    const poly = wallSegmentOutline(arc(), .25, .75)
    expect(poly.length).toBeGreaterThan(6)
    expect(polygonArea(poly)).toBeGreaterThan(1000)
  })

  it('fills all four outside corners of a rectangle and keeps wall endpoints intact', () => {
    const corners: WallSeg['a'][] = [[0,0],[1000,0],[1000,800],[0,800]]
    const walls = corners.map((a,i) => ({ ...straight(), id:'w'+i,a,b:corners[(i+1)%4] }))
    const joins = wallCornerJoins(walls)
    expect(joins).toHaveLength(4)
    expect(joins.every(join => polygonArea(join.outline) === 3600)).toBe(true)
    expect(joins.flatMap(join => join.outline)).toEqual(expect.arrayContaining([
      [-60,-60],[1060,-60],[1060,860],[-60,860]
    ]))
    expect(wallCornerJoins([straight(),{ ...straight(),id:'w2',a:[1000,0],b:[2000,0] }])).toEqual([])
  })

  it('projects points and computes opening ranges', () => {
    const hit = projectToWall(straight(), [500, 80])
    expect(hit.t).toBeCloseTo(.5, 4)
    expect(hit.dist).toBeCloseTo(80, 4)
    const [t0, t1] = openingRange(straight(), {
      id: 'o', wallId: 'w1', t: .5, width: 200, kind: 'door'
    })
    expect(t0).toBeCloseTo(.4, 6)
    expect(t1).toBeCloseTo(.6, 6)
  })
})