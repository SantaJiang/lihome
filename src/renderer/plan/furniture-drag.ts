import type { Furniture, MeasurePoint, Point } from '../../shared/project'
import { snapMove } from '../core/geometry'
import { canUseSurface, ceilingFits, surfaceTarget, usesCeiling, type PlacementContext } from '../core/placement'
import type { beginResize } from '../core/resize-snap'

type Start = { sx: number; sy: number; moved: boolean }
type FurnitureStart = Start & { before: string; id: string; initial: Furniture }
type Resize = ReturnType<typeof beginResize>
export type PlacementTarget = 'wall' | 'recess' | 'ceiling' | 'surface'
type TargetError = 'target' | 'fit' | 'arc'
type Target = { furniture: Furniture | null; error?: TargetError }

export function furnitureMoveTarget(f: Furniture): PlacementTarget | null {
  const kind = f.placement?.kind
  if (kind === 'wall' || kind === 'recess' || kind === 'surface' || kind === 'ceiling') return kind
  // An explicit lift positions an unsupported item in free space.
  if ((f.floorClearance ?? 0) > 0) return null
  if (usesCeiling(f.type)) return 'ceiling'
  return canUseSurface(f.type) ? 'surface' : null
}

export function horizontalPlacement(f: Furniture, ctx: PlacementContext, point: Point, mode: 'surface' | 'ceiling'): Target {
  if (mode === 'ceiling'){
    const candidate: Furniture = {...f,cx:point[0],cy:point[1],placement:{kind:'ceiling'}}
    return ceilingFits(candidate,ctx) ? {furniture:candidate} : {furniture:null,error:'fit'}
  }
  const {placement,onSurface} = surfaceTarget(f,ctx,point)
  return {furniture:placement ? {...f,placement} : null,error:onSurface ? 'fit' : 'target'}
}

export type MoveFurnitureDrag = FurnitureStart & {
  kind: 'move'
  ox: number
  oy: number
  targetMode?: PlacementTarget | null
  allowFreePlacement: boolean
  independent: boolean
  copy: boolean
  copyItem?: Furniture
  candidate?: Furniture | null
  error?: TargetError
  guide?: Furniture
  wallOutlines?: Point[][]
}
type ResizeFurnitureDrag = FurnitureStart & {
  kind: 'size'
  resize?: Resize
  centered?: boolean
  snaps?: ReturnType<Resize>['snaps']
}
type RotateFurnitureDrag = FurnitureStart & { kind: 'rot' }
export type FurnitureDrag = MoveFurnitureDrag | ResizeFurnitureDrag | RotateFurnitureDrag
export type CanvasDrag = FurnitureDrag | Start & ({ kind: 'measure' } | { kind: 'pan'; x0: number; y0: number; room?: string })

interface DragTools {
  desktop: boolean
  scale: number
  wallSnap: boolean
  clone(furniture: Furniture): Furniture
  rotate(furniture: Furniture, angle: number): void
  outlines(): Point[][]
  findTarget(furniture: Furniture, point: MeasurePoint, drag: MoveFurnitureDrag): Target
}

export function updateFurnitureDrag(
  drag: FurnitureDrag, furniture: Furniture, point: MeasurePoint, free: boolean, tools: DragTools
) {
  if (!drag.moved && drag.kind === 'move' && drag.copy) drag.copyItem = tools.clone(furniture)
  const item = drag.kind === 'move' ? drag.copyItem ?? furniture : furniture
  drag.moved = true
  if (drag.kind === 'move') {
    const x = point.x-drag.ox, y = point.y-drag.oy
    drag.guide = {...item,cx:x,cy:y}
    if (tools.desktop && !drag.wallOutlines) drag.wallOutlines = tools.outlines()
    if (drag.targetMode){
      const { furniture, error } = tools.findTarget(item,point,drag)
      drag.candidate = furniture
      drag.error = error
    }
    if (!drag.targetMode || (!drag.candidate && drag.allowFreePlacement)){
      [item.cx,item.cy] = snapMove(item,x,y,free)
      drag.guide = item
    }
    return drag.candidate
  }
  if (drag.kind === 'rot') {
    const angle = Math.atan2(point.y-item.cy,point.x-item.cx)*180/Math.PI+90
    tools.rotate(item,free ? angle : Math.round(angle/15)*15)
    return
  }
  if (drag.resize) {
    const {cx,cy,w,d,snaps} = drag.resize([point.x,point.y],tools.scale,tools.wallSnap && !free)
    if (!drag.centered){ item.cx = cx; item.cy = cy }
    item.w = w; item.d = d
    drag.snaps = snaps
    return
  }
  const angle = item.rot*Math.PI/180, c = Math.cos(angle), s = Math.sin(angle)
  const dx = point.x-item.cx, dy = point.y-item.cy
  const lx = dx*c+dy*s, ly = -dx*s+dy*c
  const ax = -item.w/2, ay = -item.d/2
  const w = Math.max(100,Math.round((lx-ax)/10)*10), d = Math.max(100,Math.round((ly-ay)/10)*10)
  const mx = ax+w/2, my = ay+d/2
  const kind = item.placement?.kind
  if (!tools.desktop || (kind !== 'surface' && kind !== 'wall')) {
    item.cx += mx*c-my*s
    item.cy += mx*s+my*c
  }
  item.w = w; item.d = d
}
