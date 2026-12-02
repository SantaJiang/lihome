import { describe, expect, it } from 'vitest'
import { architectureObjects } from '../../src/renderer/core/catalog'
import { ALL_LIB, F } from '../../src/renderer/core/data'
import { duplicateLevel, makeLevel } from '../../src/renderer/core/levels'
import { canUseWall, furnitureHeight, placementContext, placementHeightFits, recessPlacement, recessVolume, reconcilePlacements, resolvedPlacement, surfacePlacement, topHeight, wallItemHeight, wallPlacement } from '../../src/renderer/core/placement'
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

  it('gives every furniture item a height, including fixtures that are not tables', () => {
    const types = new Set<string>([...ALL_LIB.map(item => item[0]), ...architectureObjects.keys()])
    const missing = [...types].filter(type => {
      const sample = ALL_LIB.find(item => item[0] === type) ?? architectureObjects.get(type)!
      return !(furnitureHeight(furniture(type, 0, 0, sample[2], sample[3])) >= 10)
    })
    expect(missing).toEqual([])
    expect(furnitureHeight(furniture('toilet', 0, 0, 400, 700))).toBe(796)
    expect(furnitureHeight(furniture('wardrobe', 0, 0, 2000, 600))).toBe(2200)
    expect(furnitureHeight(furniture('counter', 0, 0, 1600, 600))).toBe(860)
    expect(furnitureHeight(furniture('slidewardrobe', 0, 0, 1800, 630))).toBe(2200)
    expect(furnitureHeight(furniture('desk', 0, 0, 1200, 600))).toBe(745)
    expect(furnitureHeight(furniture('column', 0, 0, 300, 300), 2700)).toBe(2700)
    const wardrobe = furniture('wardrobe', 0, 0, 2000, 600)
    wardrobe.height = 2400
    expect(furnitureHeight(wardrobe)).toBe(2400)
    expect(topHeight(wardrobe)).toBeUndefined()
    const desk = furniture('desk', 0, 0, 1200, 600)
    desk.height = 10
    expect(furnitureHeight(desk)).toBe(745)
  })

  it('moves items stacked on a counter when the counter height changes', () => {
    const level = makeLevel('1F', emptyShell())
    const counter = furniture('counter', 0, 0, 1600, 600)
    const stove = furniture('stove', 0, 0, 750, 450)
    counter.height = 940
    level.plan.furniture = [counter, stove]
    const ctx = placementContext(project(level), level)
    stove.placement = surfacePlacement(stove, ctx, [0, 0])!
    expect(topHeight(counter)).toBe(940)
    expect(resolvedPlacement(stove, ctx).base).toBe(940)
    const cab = furniture('wallcab', 0, 0, 1000, 350)
    expect(wallItemHeight(cab)).toBe(700)
    cab.height = 800
    expect(wallItemHeight(cab)).toBe(800)
    for (const [type, height] of [['wallfaucet', 180], ['showerhead', 200], ['bibcock', 140], ['showermixer', 240]] as const) {
      const tap = furniture(type, 0, 0, 160, 200)
      expect(canUseWall(type)).toBe(true)
      expect(wallItemHeight(tap)).toBe(height)
      expect(furnitureHeight(tap)).toBe(height)
    }
  })

  it('applies clearance to furniture and appliances while wall mounts use their own bottom', () => {
    const level = makeLevel('1F',emptyShell())
    const fridge = furniture('fridgebottom',0,0,700,700)
    const wardrobe = furniture('wardrobe',1400,0,1800,630)
    const counter = furniture('counter',-1400,0,1600,600)
    const microwave = furniture('microwave',-1400,0,500,400)
    const wall: WallSeg = {id:'wall',a:[0,1400] as [number,number],b:[4200,1400] as [number,number],thickness:200,height:2800,kind:'n' as const}
    level.plan.furniture = [fridge,wardrobe,counter,microwave]
    level.shell.walls.push(wall)
    const ctx = placementContext(project(level),level)
    microwave.placement = surfacePlacement(microwave,ctx,[-1400,0])!
    expect(resolvedPlacement(fridge,ctx).base).toBe(0)
    expect(resolvedPlacement(microwave,ctx).base).toBe(860)

    fridge.floorClearance = 240
    wardrobe.floorClearance = 240
    microwave.floorClearance = 150
    expect(resolvedPlacement(fridge,ctx)).toMatchObject({kind:'floor',base:240})
    expect(resolvedPlacement(wardrobe,ctx).base).toBe(240)
    expect(resolvedPlacement(microwave,ctx)).toMatchObject({kind:'surface',base:1010})
    counter.floorClearance = 180
    expect(resolvedPlacement(microwave,ctx)).toMatchObject({kind:'surface',base:1190})
    microwave.placement = {kind:'pending'}
    expect(resolvedPlacement(microwave,ctx)).toMatchObject({kind:'pending',base:150})

    const tv = furniture('tv',1150,100,1450,80)
    level.plan.furniture.push(tv)
    const mounted = placementContext(project(level),level)
    tv.placement = wallPlacement(tv,mounted,'wall',[1150,100],1,900)!
    tv.floorClearance = 300
    expect(resolvedPlacement(tv,mounted)).toMatchObject({kind:'wall',base:900})
  })
})


it('recesses furniture into a straight partition with a backing and rejects overlaps', () => {
  const level = makeLevel('1F',emptyShell())
  const f = furniture('builtinwardrobe',0,0,1200,560)
  const wall: WallSeg = {id:'partition',kind:'n',a:[0,0],b:[4500,0],height:2800,thickness:200}
  level.shell.walls.push(wall)
  level.shell.openings.push({id:'window',wallId:wall.id,kind:'window',t:.75,width:1000,sill:900,head:2400})
  level.plan.furniture.push(f)
  const ctx = placementContext(project(level),level)
  expect(recessPlacement(f,ctx,wall.id,[3400,100],1,0)).toBeNull()
  f.placement = recessPlacement(f,ctx,wall.id,[1450,100],1,0)!
  expect(recessVolume(f,ctx)).toMatchObject({depth:184,bottom:0,top:2244})
  expect(resolvedPlacement(f,ctx)).toMatchObject({kind:'recess',cx:1450,cy:198,base:0,rot:0})
  expect(placementHeightFits(f,2750,ctx)).toBe(true)
  expect(placementHeightFits(f,2850,ctx)).toBe(false)
  const second = furniture('applianceniche',0,0,800,500)
  expect(recessPlacement(second,ctx,wall.id,[1450,-100],-1,0)).toBeNull()
  wall.kind = 'b'
  expect(resolvedPlacement(f,ctx).kind).toBe('floor')
})
