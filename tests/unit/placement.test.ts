import { describe, expect, it } from 'vitest'
import { F } from '../../src/renderer/core/data'
import { duplicateLevel, makeLevel } from '../../src/renderer/core/levels'
import { placementContext, reconcilePlacements, resolvedPlacement, surfacePlacement, wallPlacement } from '../../src/renderer/core/placement'
import { emptyShell, type Level, type ProjectDoc, type WallSeg } from '../../src/shared/project'

const furniture = (type: string, x: number, y: number, w: number, d: number) => F(type,type,x,y,w,d,0,'#dadada')
function project(level: Level): ProjectDoc {
  return {
    format:'floorcraft-project', version:3, activeLevelId:level.id, levels:[level], worldOrigin:[0,0],
    meta:{id:'test-project',name:'Fixture',createdAt:0,updatedAt:0,levels:1,area:0,furnitureCount:0}
  }
}

describe('furniture placement', () => {
  it('keeps surface attachments in furniture coordinates and releases them at their last valid position', () => {
    const level = makeLevel('1F',emptyShell())
    const cabinet = furniture('tvstand',0,0,2400,400), tv = furniture('tv',-1000,200,1450,80)
    level.plan.furniture = [cabinet,tv]
    const ctx = placementContext(project(level),level)
    expect(resolvedPlacement(tv,ctx).kind).toBe('pending')
    expect(surfacePlacement(tv,ctx,[0,150])).toBeNull()
    tv.placement = surfacePlacement(tv,ctx,[200,-40])!
    reconcilePlacements(ctx)
    expect(resolvedPlacement(tv,ctx)).toMatchObject({cx:200,cy:-40,base:500,rot:0})
    cabinet.cx = 500
    cabinet.rot = 90
    reconcilePlacements(ctx)
    expect(resolvedPlacement(tv,ctx)).toMatchObject({cx:540,cy:200,base:500,rot:90})
    cabinet.w = 600
    reconcilePlacements(ctx)
    expect(tv).toMatchObject({cx:540,cy:200,placement:{kind:'pending'}})
  })

  it('resolves kitchen and laundry supports and remaps their references on a copied floor', () => {
    const level = makeLevel('1F',emptyShell())
    const washer = furniture('washer',0,0,600,600), dryer = furniture('dryer',1200,0,600,600)
    const island = furniture('island',-1500,0,1700,800), microwave = furniture('microwave',0,0,500,400)
    const desk = furniture('desk',1500,0,1200,600), monitor = furniture('monitor',0,0,615,220)
    desk.rot = 270
    level.plan.furniture = [washer,dryer,island,microwave,desk,monitor]
    const ctx = placementContext(project(level),level)
    expect(surfacePlacement(microwave,ctx,[1500,0])).toBeNull()
    dryer.placement = surfacePlacement(dryer,ctx,[12,-12])!
    microwave.placement = surfacePlacement(microwave,ctx,[-1500,0])!
    monitor.placement = surfacePlacement(monitor,ctx,[1500,0])!
    expect([dryer,microwave,monitor].map(f => resolvedPlacement(f,ctx).base)).toEqual([850,890,745])
    expect(resolvedPlacement(monitor,ctx).rot).toBe(270)
    const copy = duplicateLevel(level), [newWasher,newDryer] = copy.plan.furniture
    expect(newWasher.id).not.toEqual(washer.id)
    expect(newDryer.placement).toMatchObject({kind:'surface',hostId:newWasher.id,x:0,y:0})
    washer.d = 460
    reconcilePlacements(ctx)
    expect(dryer.placement).toEqual({kind:'pending'})
  })

  it('fits a wall mount on either face, excluding edges, invalid heights, arcs and openings', () => {
    const level = makeLevel('1F',emptyShell())
    const tv = furniture('tv',0,0,1450,80)
    const wall: WallSeg = {id:'wall',a:[0,0] as [number,number],b:[4200,0] as [number,number],thickness:200,height:2800,kind:'n' as const}
    level.plan.furniture = [tv]
    level.shell.walls.push(wall)
    level.shell.openings.push({id:'window',wallId:'wall',kind:'window',t:.75,width:1000,sill:900,head:2400})
    const ctx = placementContext(project(level),level)
    expect(wallPlacement(tv,ctx,'wall',[400,100],1,1000)).toBeNull()
    expect(wallPlacement(tv,ctx,'wall',[1150,100],1,2300)).toBeNull()
    expect(wallPlacement(tv,ctx,'wall',[2750,100],1,1000)).toBeNull()
    tv.placement = wallPlacement(tv,ctx,'wall',[1150,100],1,900)!
    expect(resolvedPlacement(tv,ctx)).toMatchObject({cx:1150,cy:142,rot:0,base:900})
    tv.placement = wallPlacement(tv,ctx,'wall',[1150,-100],-1,900)!
    expect(resolvedPlacement(tv,ctx)).toMatchObject({cx:1150,cy:-142,rot:180})
    wall.b = [4200,1200]
    expect(resolvedPlacement(tv,ctx).rot).toBeGreaterThan(180)
    wall.arcSagitta = 300
    expect(resolvedPlacement(tv,ctx).kind).toBe('pending')
  })

  it('uses the storey ceiling and refuses openings, including holes in the slab above', () => {
    const level = makeLevel('1F',emptyShell())
    const upper = makeLevel('2F',emptyShell())
    const lamp = furniture('ceilingpendant',0,0,400,400)
    level.plan.furniture = [lamp]
    level.shell.rooms.push({id:'room',name:'Room',mat:'wood',poly:[[-2000,-2000],[2000,-2000],[2000,2000],[-2000,2000]]})
    const doc = project(level)
    doc.levels.push(upper)
    expect(resolvedPlacement(lamp,placementContext(doc,level))).toMatchObject({base:2480,kind:'ceiling'})
    level.storeyHeight = 3300
    expect(resolvedPlacement(lamp,placementContext(doc,level))).toMatchObject({base:2780,kind:'ceiling'})
    upper.shell.floorHoles.push({id:'hole',rect:[150,-200,700,700]})
    expect(resolvedPlacement(lamp,placementContext(doc,level)).kind).toBe('pending')
  })
})
