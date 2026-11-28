import { describe, expect, it } from 'vitest'
import type { Furniture } from '../../src/shared/project'
import { makeBlankProject } from '../../src/renderer/projects/factory'
import { placementContext, resolvedPlacement } from '../../src/renderer/core/placement'
import { addWall } from '../../src/renderer/core/shell-edit'
import { wallOutline } from '../../src/renderer/core/wall-geometry'
import { canEditWallDistance, moveByWallDistance, placedWallDistances } from '../../src/renderer/core/wall-distances'

const item = (id: string,type: string, cx: number,cy: number,w: number,d: number): Furniture =>
  ({ id,type,name:type,cx,cy,w,d,rot:0,color:'#aaa' })

function room(){
  const project = makeBlankProject('Distances'), level = project.levels[0]
  const top = addWall(level.shell,[-3000,-2000],[3000,-2000])!
  addWall(level.shell,[3000,-2000],[3000,2000])
  addWall(level.shell,[3000,2000],[-3000,2000])
  return {project,level,top,walls:level.shell.walls.map(wallOutline)}
}

describe('furniture wall distances', () => {
  it('omits a missing wall and adjusts a surface item while keeping its host', () => {
    const {project,level,walls} = room()
    const cabinet = item('host','desk',2000,500,1400,600)
    const monitor = item('display','monitor',2050,500,300,160)
    monitor.placement = {kind:'surface',hostId:cabinet.id,x:50,y:0,rot:0}
    level.plan.furniture.push(cabinet,monitor)
    const ctx = placementContext(project,level)
    expect(placedWallDistances(monitor,walls,ctx).map(m => m.direction)).toEqual(['right','top','bottom'])
    const moved = moveByWallDistance(monitor,'right',690,walls,ctx)!
    expect(moved.placement).toMatchObject({kind:'surface',hostId:cabinet.id,x:100,y:0})
    expect(resolvedPlacement(moved,ctx).cx).toBe(2100)
    expect(moveByWallDistance(monitor,'right',100,walls,ctx)).toBeNull()
  })

  it('keeps a mounted item on its wall while allowing distances along the wall to change', () => {
    const {project,level,top,walls} = room()
    const tv = item('tv','tv',0,0,600,100)
    tv.placement = {kind:'wall',wallId:top.id,side:1,t:.5,bottom:850}
    level.plan.furniture.push(tv)
    const ctx = placementContext(project,level)
    const mountGap = placedWallDistances(tv,walls,ctx).find(m => m.direction === 'top')!
    expect(mountGap.distance).toBe(2)
    expect(canEditWallDistance(tv,mountGap,ctx)).toBe(false)
    const moved = moveByWallDistance(tv,'right',2500,walls,ctx)!
    expect(moved.placement).toMatchObject({kind:'wall',wallId:top.id,side:1,bottom:850})
    expect(resolvedPlacement(moved,ctx).cx).toBeCloseTo(140)
  })
})
