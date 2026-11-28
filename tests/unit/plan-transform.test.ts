import { describe, expect, it } from 'vitest'
import { makeBlankProject, makeSampleProject } from '../../src/renderer/projects/factory'
import { DEMO_DOOR_DEFS, DEMO_SLIDE_DEFS, DEMO_WINDOW_RECTS } from '../../src/renderer/core/data'
import { addLevel } from '../../src/renderer/core/levels'
import { placementContext, resolvedPlacement } from '../../src/renderer/core/placement'
import { transformProject } from '../../src/renderer/core/plan-transform'
import { addWall } from '../../src/renderer/core/shell-edit'
import type { Furniture } from '../../src/shared/project'

describe('plan transforms', () => {
  it('keeps all sample openings on valid walls when converting the sample for a transform', () => {
    const project = makeSampleProject('Sample')
    transformProject(project,'mirrorVertical')
    const { shell } = project.levels[0]
    expect(shell.template).toBe('custom')
    expect(shell.openings).toHaveLength(DEMO_WINDOW_RECTS.length + DEMO_DOOR_DEFS.length + DEMO_SLIDE_DEFS.length)
    const ids = new Set(shell.walls.map(w => w.id))
    expect(shell.openings.every(o => ids.has(o.wallId))).toBe(true)
  })

  it('rotates all floors around the same origin and keeps wall attachments and openings aligned', () => {
    const project = makeBlankProject('Two floors')
    const lower = project.levels[0], upper = addLevel(project,'blank')
    const wall = addWall(lower.shell,[-1500,600],[1800,600])!
    const other = addWall(upper.shell,[-1500,600],[1800,600])!
    upper.shell.floorHoles.push({id:'hole',rect:[50,100,300,600]})
    lower.shell.openings.push({id:'door',wallId:wall.id,t:.25,width:800,kind:'door',hinge:'end',swing:1})
    const tv: Furniture = {
      id:'tv', type:'tv', name:'TV', cx:0, cy:0, w:600, d:80, rot:0, color:'#222',
      placement:{kind:'wall',wallId:wall.id,t:.75,side:1,bottom:800}
    }
    lower.plan.furniture.push(tv)
    const before = resolvedPlacement(tv,placementContext(project,lower))
    transformProject(project,'rotateRight')
    expect(wall.a).toEqual([-600,-1500])
    expect(other.a).toEqual(wall.a)
    expect(upper.shell.floorHoles[0].rect).toEqual([-600,50,-100,300])
    expect(lower.shell.openings[0]).toMatchObject({t:.25,hinge:'end',swing:1})
    expect(resolvedPlacement(tv,placementContext(project,lower))).toMatchObject({
      cx:-before.cy, cy:before.cx, rot:90, base:800, kind:'wall'
    })
  })

  it('mirrors curved walls and handed furniture, including an object attached to a corner desk', () => {
    const project = makeBlankProject('Mirror')
    const level = project.levels[0]
    const wall = addWall(level.shell,[100,200],[1000,200],{arcSagitta:240})!
    const desk: Furniture = {id:'desk',type:'cornerdesk',name:'Desk',cx:1200,cy:-200,w:1200,d:1200,rot:0,color:'#ddd'}
    const monitor: Furniture = {
      id:'monitor',type:'monitor',name:'Monitor',cx:800,cy:150,w:300,d:160,rot:15,color:'#ddd',
      placement:{kind:'surface',hostId:'desk',x:-400,y:350,rot:15}
    }
    level.plan.furniture.push(desk,monitor)
    transformProject(project,'mirrorHorizontal')
    expect(wall.a).toEqual([-100,200])
    expect(wall.arcSagitta).toBe(-240)
    expect(desk.mirrored).toBe(true)
    expect(resolvedPlacement(monitor,placementContext(project,level))).toMatchObject({
      cx:-800, cy:150, rot:345, kind:'surface'
    })
    transformProject(project,'mirrorHorizontal')
    expect(wall.arcSagitta).toBe(240)
    expect(desk.mirrored).toBeUndefined()
    expect(monitor.placement).toMatchObject({x:-400,y:350,rot:15})
  })
})
