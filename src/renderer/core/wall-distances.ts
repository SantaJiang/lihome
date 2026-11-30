import type { Furniture, Point } from '../../shared/project'
import { ceilingFits, footprint, furnitureHeight, recessPlacement, resolvedPlacement, surfacePlacement, wallPlacement } from './placement'
import type { PlacementContext } from './placement'
import { pointAt, tangentAt } from './wall-geometry'

export const wallDirections = ['left','right','top','bottom'] as const
export type WallDirection = typeof wallDirections[number]
export const wallAxisLabel = {left:'X1',right:'X2',top:'Y1',bottom:'Y2'} as const

export type MountAxis = 'Z1' | 'Z2'
export interface MountClearances {
  point: Point
  bottom: number
  top: number
  ceiling: number
}

export function mountClearances(f: Furniture, ctx: PlacementContext): MountClearances | null {
  const pose = resolvedPlacement(f,ctx)
  if (pose.kind !== 'wall' && pose.kind !== 'recess') return null
  return {point:[pose.cx,pose.cy],bottom:pose.base,top:pose.base+furnitureHeight(f,ctx.ceiling),ceiling:ctx.ceiling}
}

export function moveByMountClearance(f: Furniture, axis: MountAxis, target: number, ctx: PlacementContext) {
  const p = f.placement
  if (!Number.isFinite(target) || target < 0 || (p?.kind !== 'wall' && p?.kind !== 'recess')) return null
  const guides = mountClearances(f,ctx), wall = ctx.walls.get(p.wallId)
  if (!guides || !wall) return null
  const height = guides.top-guides.bottom
  const bottom = Math.round(axis === 'Z1' ? target : guides.ceiling-height-target)
  if (bottom < 0 || bottom+height > guides.ceiling+.5) return null
  const place = p.kind === 'wall' ? wallPlacement : recessPlacement
  return place(f,ctx,p.wallId,pointAt(wall,p.t),p.side,bottom)
}

type Footprint = Pick<Furniture,'cx' | 'cy' | 'w' | 'd' | 'rot'>

export interface WallDistance {
  direction: WallDirection
  from: Point
  to: Point
  distance: number
  axis: 0 | 1
  sign: -1 | 1
  slope: number
}

function crossSection(polygon: Point[], center: Point, axis: 0 | 1) {
  const across = 1-axis
  const hits: { offset:number; slope:number }[] = []
  for (let i = 0; i < polygon.length; i++){
    const a = polygon[i], b = polygon[(i+1)%polygon.length]
    if ((a[across] > center[across]) === (b[across] > center[across])) continue
    const slope = (b[axis]-a[axis])/(b[across]-a[across])
    hits.push({offset:a[axis]+(center[across]-a[across])*slope-center[axis],slope})
  }
  return hits
}

function measureDistances(center: Point, walls: Point[][],
  edgeDistance: (axis: 0 | 1, sign: -1 | 1) => number, includeOverlap = false): WallDistance[] {
  const result: WallDistance[] = []
  for (const axis of [0,1] as const){
    const hits = walls.flatMap(polygon => crossSection(polygon,center,axis))
    for (const sign of [-1,1] as const){
      const reach = edgeDistance(axis,sign)
      if (!Number.isFinite(reach)) continue
      let nearest = Infinity, slope = 0
      for (const hit of hits){
        const gap = hit.offset*sign
        if (gap >= 0 && gap < nearest){ nearest = gap; slope = hit.slope }
      }
      if (!Number.isFinite(nearest) || (!includeOverlap && nearest < reach-.5)) continue
      const from: Point = [...center], to: Point = [...center]
      from[axis] += sign*(includeOverlap ? Math.min(nearest,reach) : reach)
      to[axis] += sign*nearest
      result.push({
        direction:wallDirections[axis*2+(sign === 1 ? 1 : 0)], axis, sign, from, to, slope,
        distance:Math.max(0,nearest-reach)
      })
    }
  }
  return result
}

export function outlineWallDistances(center: Point, outline: Point[], walls: Point[][]): WallDistance[] {
  const sections = ([0,1] as const).map(axis => crossSection(outline,center,axis))
  return measureDistances(center,walls,(axis,sign) => {
    const offsets = sections[axis].map(hit => sign*hit.offset).filter(v => v >= 0)
    return Math.min(...offsets)
  })
}

export function furnitureWallDistances(f: Footprint, walls: Point[][], includeOverlap = false): WallDistance[] {
  const angle = f.rot * Math.PI/180
  const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle))
  const reach = [Math.min(f.w/2/c,f.d/2/s), Math.min(f.w/2/s,f.d/2/c)]
  return measureDistances([f.cx,f.cy],walls,axis => reach[axis],includeOverlap)
}

export function placedWallDistances(f: Furniture, walls: Point[][], ctx: PlacementContext, includeOverlap = false): WallDistance[] {
  const pose = resolvedPlacement(f,ctx)
  const [w,d] = footprint(f,pose.kind)
  return furnitureWallDistances({...pose,w,d},walls,includeOverlap)
}

function distanceMotion(f: Furniture, measure: WallDistance, ctx: PlacementContext) {
  const p = f.placement
  if (p?.kind === 'surface' && f.type === 'dryer') return null
  const axis = measure.axis
  let direction: Point = axis === 0 ? [1,0] : [0,1]
  if (p?.kind === 'wall' || p?.kind === 'recess'){
    const wall = ctx.walls.get(p.wallId)
    if (!wall) return null
    direction = tangentAt(wall,p.t)
  }
  const rate = measure.sign*(measure.slope*direction[1-axis]-direction[axis])
  return Math.abs(rate) < .0001 ? null : {direction,rate}
}

export const canEditWallDistance = (f: Furniture, measure: WallDistance, ctx: PlacementContext): boolean =>
  distanceMotion(f,measure,ctx) !== null

export function moveByWallDistance(f: Furniture, direction: WallDirection, target: number, walls: Point[][], ctx: PlacementContext): Furniture | null {
  if (!Number.isFinite(target) || target < 0) return null
  const measurements = placedWallDistances(f,walls,ctx)
  const measure = measurements.find(m => m.direction === direction)
  const motion = measure && distanceMotion(f,measure,ctx)
  if (!measure || !motion) return null
  const delta = (target-measure.distance)/motion.rate
  const [dx,dy] = motion.direction.map(v => v*delta)
  const offset = [dx,dy]
  if (measurements.some(m => m.distance + m.sign*(m.slope*offset[1-m.axis]-offset[m.axis]) < -.5)) return null
  const pose = resolvedPlacement(f,ctx)
  const next: Furniture = {...f,cx:pose.cx+dx,cy:pose.cy+dy}
  const anchor = f.placement
  if (anchor?.kind === 'wall' || anchor?.kind === 'recess'){
    const place = anchor.kind === 'recess' ? recessPlacement : wallPlacement
    const placement = place(next,ctx,anchor.wallId,[next.cx,next.cy],anchor.side,anchor.bottom)
    if (!placement) return null
    next.placement = placement
  } else if (anchor?.kind === 'surface'){
    const placement = surfacePlacement(next,ctx,[next.cx,next.cy],anchor.hostId)
    if (!placement) return null
    next.placement = placement
  } else if (pose.kind === 'ceiling' || anchor?.kind === 'ceiling'){
    next.placement = {kind:'ceiling'}
    if (!ceilingFits(next,ctx)) return null
  }
  const actual = placedWallDistances(next,walls,ctx).find(m => m.direction === direction)
  return actual && Math.abs(actual.distance-target) < .51 ? next : null
}
