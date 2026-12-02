import { DEFAULT_STOREY_HEIGHT, type Furniture, type FurniturePlacement, type Level, type Point, type ProjectDoc, type Rect, type WallSeg } from '../../shared/project'
import { arcInfo, normalAt, openingRange, pointAt, pointInPolygon, projectToWall, tangentAt, wallLength } from './wall-geometry'
import { modelHeights } from './catalog'
import { DEMO_WALL_RECTS } from './data'
import { effectiveFloorHoles } from './levels'

const countertopAppliances = new Set([
  'stove', 'microwave', 'coffeemachine', 'ricecooker', 'airfryer', 'counteroven',
  'dishwashercounter', 'inductionportable', 'ksinksingle'
])
const surfaceAccessories = new Set(['tv', 'soundbar', 'monitor', 'printer', 'tablelamp', 'humidifier'])
const laundryHosts = new Set(['washer', 'washerslim', 'washercombo'])
const kitchenHosts = new Set(['counter', 'island', 'cabinet', 'drawerbase', 'cart'])

const wallHeights: Record<string, number> = {
  wallcab: 700, hood: 650, mirrorcab: 700, towelrack: 450,
  acwall: 320, bathshelf: 30, potrack: 310,
  wallfaucet: 180, showerhead: 200, bibcock: 140, showermixer: 240
}
const wallTypes = new Set([
  'tv', 'wallcab', 'hood', 'sidehood', 'mirrorcab', 'towelrack', 'washerwall',
  'waterheater', 'waterheatergas', 'acwall', 'bathshelf', 'potrack', 'floatingcab',
  'floatingshelf', 'wallrails', 'pegboard', 'entryhooks', 'breakfastbar',
  'wallfaucet', 'showerhead', 'bibcock', 'showermixer'
])
const ceilingTypes = new Set(['ceilingpendant', 'projector', 'bathheater', 'accassette', 'islandhood', 'ceilingbeam'])

const topHeights: Record<string, number> = {
  tvstand: 500, nightstand: 500, floornightstand: modelHeights.get('floornightstand')! * 1000, desk: 745, cabinet: 850, coffeetable: 400,
  sidetable: 545, table: 750, roundtable: 750, counter: 860, island: 890,
  cart: 820, chest: 1200, standingdesk: 1120, cornerdesk: 750, sidecabinetdesk: modelHeights.get('sidecabinetdesk')! * 1000, drawerbase: 900,
  floatingcab: 460, floatingshelf: 50, wallcab: 700, washer: 850,
  washerslim: 850, washercombo: 850
}

const tableTypes = new Set([
  'desk', 'sidecabinetdesk', 'standingdesk', 'cornerdesk', 'table', 'roundtable', 'dropleaftable',
  'coffeetable', 'nesttables', 'sidetable', 'workbench', 'dresser', 'changingtable', 'sewingcab'
])
const cabinetWorktops: Record<string, number> = {
  sinkbase: 888.3, hobbase: 900, cornerbasecab: 900, narrowbase: 900, dishwasherbay: 900
}
const standardTableHeights: Record<string, number> = { dresser: 750, changingtable: 980 }

/** Unscaled desktop-model height in mm. Procedural meshes use these instead of the catalog. */
const legacyHeights: Record<string, number> = {
  bed: 1080, headlessbed: 820, sofa: 850, armchair: 850, cornersofa: 820,
  nightstand: 500, wardrobe: 2200, cabinet: 850, shoecab: 1025, chair: 860, bookshelf: 1800,
  baycushion: 700, tvstand: 500, rug: 14, counter: 860, stove: 40, ksink: 320, fridge: 1800,
  toilet: 796, vanity: 1960, shower: 2030, bathtub: 560, washer: 850, dryer: 850, crib: 1000,
  beanbag: 720, floorlamp: 1580, island: 890, barstool: 780, aircon: 1800, acwall: 320,
  dishwasher: 840, ovencol: 2100, purifier: 720, officechair: 1320, piano: 1280, treadmill: 1300,
  bunkbed: 1800, sofabed: 780, tatami: 440, bedbench: 500, chest: 1200, mirror: 1660,
  clothesrack: 1550, chaise: 650, screen: 1750, fireplace: 1060, pouf: 420, laddershelf: 1780,
  aquarium: 1240, grandfatherclock: 2000, magazinerack: 900, winecab: 1800, wallcab: 700,
  coffeemachine: 400, banquette: 970, cart: 820, highchair: 710, kitchenshelf: 1550, potrack: 310,
  mirrorcab: 700, towelrack: 450, showerbench: 460, squattoilet: 250, urinal: 550, mopsink: 850,
  bathheater: 150, bathshelf: 190, wallfaucet: 180, showerhead: 200, bibcock: 140, showermixer: 240,
  microwave: 300, oven: 600, hood: 650, ricecooker: 280,
  waterdispenser: 1160, dehumidifier: 660, fan: 1200, robotvacuum: 100, filecab: 1750, printer: 340,
  gamingchair: 1350, easel: 1600, dumbbellrack: 800, pooltable: 840, digitalpiano: 740
}
/** Catalog pieces whose mesh grows and shrinks with the storey, from a 2800 mm baseline. */
const storeyFitted = new Set(['switchbackstairs', 'spiralstairs', 'roundcolumn', 'slatpartition'])

export const canUseSurface = (type: string) => surfaceAccessories.has(type) || countertopAppliances.has(type) || type === 'dryer'
export const canUseWall = (type: string) => wallTypes.has(type)
export const usesCeiling = (type: string) => ceilingTypes.has(type)
export const requiresPlacement = (type: string) => type !== 'dryer' && type !== 'ksinksingle' && (canUseSurface(type) || canUseWall(type) || usesCeiling(type))
export function defaultTableHeight(type: string): number | undefined {
  if (!tableTypes.has(type)) return undefined
  // The larger nesting table's top sits at 99% of the catalog model height.
  return topHeights[type] ?? standardTableHeights[type] ?? (modelHeights.get(type)! * (type === 'nesttables' ? 990 : 1000))
}

export const usesWorktopHeight = (type: string) => tableTypes.has(type) || Object.hasOwn(topHeights, type) || Object.hasOwn(cabinetWorktops, type)

function variableHeight(f: Furniture): number | undefined {
  if (f.type === 'tv'){
    const screen = f.w * .5625
    return f.placement?.kind === 'wall' ? screen : screen + 70
  }
  if (f.type === 'waterheater') return 650 + Math.min(f.d / 2, 230)
  if (f.type === 'plant') return 900 + Math.min(f.w, f.d) * .8
  if (f.type === 'tablelamp') return 440 * Math.min(f.w, f.d) / 260
  if (f.type === 'yogamat') return Math.max(20, f.w * .06 + 6)
  return undefined
}

/** Height of the unscaled model. Worktops report the surface; other items report the body. */
export function defaultFurnitureHeight(f: Furniture, storeyHeight = DEFAULT_STOREY_HEIGHT): number {
  if (tableTypes.has(f.type)) return defaultTableHeight(f.type)!
  if (Object.hasOwn(cabinetWorktops, f.type)) return cabinetWorktops[f.type]
  const variable = variableHeight(f)
  if (variable !== undefined) return variable
  if (f.type === 'column' || f.type === 'stairs') return storeyHeight
  const legacy = legacyHeights[f.type]
  if (legacy !== undefined) return legacy
  const catalog = modelHeights.get(f.type)
  if (catalog !== undefined){
    const mm = Math.round(catalog * 1000)
    return storeyFitted.has(f.type) ? mm + storeyHeight - 2800 : mm
  }
  return 800
}

function editedHeight(f: Furniture): number | undefined {
  const { height } = f
  const min = usesWorktopHeight(f.type) ? 50 : 1
  return height !== undefined && Number.isFinite(height) && height >= min ? height : undefined
}

export function furnitureHeight(f: Furniture, storeyHeight = DEFAULT_STOREY_HEIGHT): number {
  return editedHeight(f) ?? defaultFurnitureHeight(f, storeyHeight)
}

export function tableHeight(f: Furniture): number | undefined {
  if (!tableTypes.has(f.type)) return undefined
  return furnitureHeight(f)
}

export function topHeight(f: Furniture): number | undefined {
  if (!Object.hasOwn(topHeights, f.type)) return undefined
  return furnitureHeight(f)
}

export function wallItemHeight(f: Furniture): number {
  const custom = editedHeight(f)
  if (custom !== undefined) return custom
  if (f.type === 'tv') return f.w * .5625
  if (f.type === 'waterheater') return 650 + Math.min(f.d/2,230)
  return Object.hasOwn(wallHeights,f.type) ? wallHeights[f.type] : (modelHeights.get(f.type) ?? .6) * 1000
}

export function ceilingItemHeight(item: Furniture | string): number {
  if (typeof item !== 'string'){
    const custom = editedHeight(item)
    if (custom !== undefined) return custom
  }
  const type = typeof item === 'string' ? item : item.type
  return type === 'bathheater' ? 150 : (modelHeights.get(type) ?? .24) * 1000
}

export function footprint(f: Furniture, kind: 'floor' | FurniturePlacement['kind'] | undefined = f.placement?.kind): Point {
  if (f.type === 'tv' && kind === 'surface') return [f.w, Math.max(f.d, 260)]
  return [f.w, f.d]
}

interface Pose { cx: number; cy: number; rot: number; base: number; kind: 'floor' | FurniturePlacement['kind'] }
type Relation = Extract<FurniturePlacement, { kind: 'surface' | 'wall' }>
type Recess = Extract<FurniturePlacement, { kind: 'recess' }>
export interface PlacementContext {
  walls: Map<string, WallSeg>
  openings: Level['shell']['openings']
  furniture: Map<string, Furniture>
  ceiling: number
  ceilingHoles: Rect[]
  rooms: Level['shell']['rooms']
}

/** Wall and recessed items store their height directly in placement.bottom. */
function withFloorClearance(f: Furniture, ctx: PlacementContext, pose: Pose): Pose {
  const offset = f.floorClearance
  if (offset === undefined || !Number.isFinite(offset) || offset === 0 ||
      pose.kind === 'wall' || pose.kind === 'recess') return pose
  const max = pose.kind === 'ceiling' ? ctx.ceiling - ceilingItemHeight(f)
    : pose.kind === 'surface' ? ctx.ceiling - furnitureHeight(f, ctx.ceiling) : Infinity
  const base = Math.max(0, Math.min(pose.base + offset, max))
  return base === pose.base ? pose : { ...pose, base }
}

export function placementContext(project: ProjectDoc, level: Level, plan = level.plan): PlacementContext {
  const { shell } = level
  const legacy = shell.template === 'demo' && !shell.edited
  const walls: WallSeg[] = legacy ? DEMO_WALL_RECTS.map<WallSeg>(([x0, y0, x1, y1, kind], i) => {
    const horizontal = x1 - x0 >= y1 - y0
    const midX = (x0 + x1) / 2, midY = (y0 + y1) / 2
    return {
      id: 'w' + i, a: horizontal ? [x0, midY] : [midX, y0], b: horizontal ? [x1, midY] : [midX, y1],
      thickness: horizontal ? y1 - y0 : x1 - x0, height: kind === 'low' ? 1000 : level.storeyHeight, kind
    }
  }).filter(w => !plan.demolished.includes(w.id)) : shell.walls
  const index = project.levels.findIndex(other => other.id === level.id)
  const above = index < 0 ? undefined : project.levels[index + 1]
  return {
    walls: new Map(walls.map(w => [w.id, w])), openings: shell.openings,
    furniture: new Map(plan.furniture.map(f => [f.id, f])), ceiling: level.storeyHeight,
    ceilingHoles: [...shell.floorHoles, ...(above ? effectiveFloorHoles(project, above.id) : [])].map(h => h.rect),
    rooms: shell.rooms
  }
}

const radians = (deg: number) => deg * Math.PI / 180
const degrees = (rad: number) => rad * 180 / Math.PI
const normAngle = (deg: number) => (deg % 360 + 360) % 360
function rotate(x: number, y: number, rot: number): Point {
  const c = Math.cos(radians(rot)), s = Math.sin(radians(rot))
  return [x * c - y * s, x * s + y * c]
}

function corners(x: number, y: number, w: number, d: number, rot: number): Point[] {
  return [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]].map(([u,v]) => {
    const [a,b] = rotate(u,v,rot)
    return [x+a,y+b]
  })
}

function compatible(f: Furniture, host: Furniture): boolean {
  if (f.id === host.id || topHeight(host) === undefined) return false
  if (f.type === 'dryer') return laundryHosts.has(host.type)
  if (laundryHosts.has(host.type)) return false
  return countertopAppliances.has(f.type) ? kitchenHosts.has(host.type) : surfaceAccessories.has(f.type)
}

function insideTop(host: Furniture, pts: Point[]): boolean {
  const w = host.w / 2, d = host.d / 2
  return pts.every(([x,y]) => {
    if (Math.abs(x) > w + 1 || Math.abs(y) > d + 1) return false
    if (host.type === 'roundtable' || host.type === 'sidetable') return Math.hypot(x,y) <= Math.min(w,d) + 1
    if (host.type === 'cornerdesk') return y <= -.14 * host.d || (host.mirrored ? -x : x) <= -.115 * host.w
    return true
  })
}

function verticalOverlap(a0: number, a1: number, b0: number, b1: number): boolean {
  return a0 < b1 && b0 < a1
}

function resolveWall(f: Furniture, p: Extract<Relation, { kind: 'wall' }>, ctx: PlacementContext): Pose | null {
  const wall = ctx.walls.get(p.wallId)
  if (!canUseWall(f.type) || !wall || arcInfo(wall) || (p.side !== 1 && p.side !== -1)) return null
  if (!Number.isFinite(p.t) || !Number.isFinite(p.bottom) || p.bottom < 0) return null
  const top = p.bottom + wallItemHeight(f)
  const halfSpan = (f.w/2 + 2) / wallLength(wall)
  if (p.t - halfSpan < 0 || p.t + halfSpan > 1 || top > Math.min(wall.height, ctx.ceiling)) return null
  for (const opening of ctx.openings){
    if (opening.wallId !== wall.id) continue
    const [lo, hi] = openingRange(wall, opening)
    const sill = opening.kind === 'window' ? opening.sill ?? 0 : 0
    const head = opening.kind === 'passage' && opening.fullHeight ? wall.height : opening.head ?? 2100
    if (verticalOverlap(p.t - halfSpan, p.t + halfSpan, lo, hi) && verticalOverlap(p.bottom, top, sill, head)) return null
  }
  const [x,y] = pointAt(wall, p.t), [nx,ny] = normalAt(wall, p.t)
  const gap = p.side * (wall.thickness / 2 + f.d / 2 + 2)
  const [tx,ty] = tangentAt(wall, p.t)
  return { cx:x + nx * gap, cy:y + ny * gap, rot:normAngle(degrees(Math.atan2(ty, tx)) + (p.side < 0 ? 180 : 0)), base:p.bottom, kind:'wall' }
}

export function wallPlacement(f: Furniture, ctx: PlacementContext, wallId: string, point: Point, side: 1 | -1, bottom: number): Relation | null {
  const wall = ctx.walls.get(wallId)
  if (!wall) return null
  const p = { kind:'wall', wallId, t:projectToWall(wall,point).t, side, bottom:Math.round(bottom) } as const
  return resolveWall(f, p, ctx) ? p : null
}

export const canRecess = (type: string) => !usesCeiling(type) && !['stairs','switchbackstairs','spiralstairs','column','roundcolumn','ceilingbeam','ksinksingle'].includes(type)

export function recessVolume(f: Furniture, ctx: PlacementContext) {
  const p = f.placement
  if (p?.kind !== 'recess' || !canRecess(f.type) || (p.side !== 1 && p.side !== -1)) return null
  const wall = ctx.walls.get(p.wallId)
  if (!wall || wall.kind !== 'n' || arcInfo(wall)) return null
  const depth = Math.min(f.d - 2,wall.thickness - 16)
  const length = wallLength(wall), half = (f.w + 24) / (2 * length)
  const t0 = p.t - half, t1 = p.t + half
  const bottom = p.bottom, top = bottom + (f.type === 'sinkbase'
    ? 1.22 * furnitureHeight(f,ctx.ceiling) : furnitureHeight(f,ctx.ceiling)) + 4
  if (![depth,t0,t1,bottom,top].every(Number.isFinite) || depth <= 4 || half <= 0 ||
      t0 * length < 10 || (1-t1) * length < 10 || bottom < 0 || top > Math.min(ctx.ceiling,wall.height)) return null
  for (const opening of ctx.openings){
    if (opening.wallId !== wall.id) continue
    const [a,b] = openingRange(wall,opening)
    if (verticalOverlap(t0,t1,a,b)) return null
  }
  return {wall,depth,t0,t1,bottom,top,side:p.side}
}

function recessAvailable(f: Furniture, ctx: PlacementContext, recess: NonNullable<ReturnType<typeof recessVolume>>): boolean {
  for (const other of ctx.furniture.values()){
    if (f.id === other.id || other.placement?.kind !== 'recess' || other.placement.wallId !== recess.wall.id) continue
    const volume = recessVolume(other,ctx)
    if (volume && verticalOverlap(recess.t0,recess.t1,volume.t0,volume.t1)) return false
  }
  return true
}

export function recessPlacement(f: Furniture, ctx: PlacementContext, wallId: string, point: Point, side: 1 | -1, bottom: number): Recess | null {
  const wall = ctx.walls.get(wallId)
  if (!wall) return null
  const placement: Recess = {kind:'recess',wallId,side,t:projectToWall(wall,point).t,bottom:Math.round(bottom)}
  return resolvedPlacement({...f,placement},ctx).kind === 'recess' ? placement : null
}

export function placementHeightFits(f: Furniture, height: number, ctx: PlacementContext): boolean {
  const item = {...f,height}
  const pose = resolvedPlacement(f,ctx)
  const next = {...ctx,furniture:new Map(ctx.furniture).set(f.id,item)}
  const moved = resolvedPlacement(item,next)
  if (pose.kind !== moved.kind || (moved.kind === 'surface' && moved.base + height > ctx.ceiling)) return false
  for (const child of ctx.furniture.values()){
    if (child.placement?.kind !== 'surface' || child.placement.hostId !== f.id) continue
    if (resolvedPlacement(child,ctx).kind !== 'surface') continue
    const placed = resolvedPlacement(child,next)
    if (placed.kind !== 'surface' || placed.base + furnitureHeight(child,ctx.ceiling) > ctx.ceiling) return false
  }
  return true
}

function overlapsHole(pts: Point[], [x0,y0,x1,y1]: Rect): boolean {
  const rectangle: Point[] = [[x0,y0],[x1,y0],[x1,y1],[x0,y1]]
  // Separating axes for the two rectangular footprints.
  const axes: Point[] = [[1,0],[0,1], [pts[1][0]-pts[0][0],pts[1][1]-pts[0][1]], [pts[2][0]-pts[1][0],pts[2][1]-pts[1][1]]]
  return axes.every(([x,y]) => {
    const a = pts.map(([u,v]) => u*x + v*y), b = rectangle.map(([u,v]) => u*x + v*y)
    return verticalOverlap(Math.min(...a),Math.max(...a),Math.min(...b),Math.max(...b))
  })
}

export function ceilingFits(f: Furniture, ctx: PlacementContext): boolean {
  if (f.type === 'ceilingbeam') return ceilingItemHeight(f) <= ctx.ceiling
  const pts = corners(f.cx,f.cy,f.w,f.d,f.rot)
  return ctx.ceiling >= ceilingItemHeight(f) && ctx.rooms.some(r => r.counted !== false &&
    [[f.cx,f.cy] as Point,...pts].every(pt => pointInPolygon(pt,r.poly))) && !ctx.ceilingHoles.some(h => overlapsHole(pts,h))
}

export function resolvedPlacement(f: Furniture, ctx: PlacementContext, ancestors = new Set<string>()): Pose {
  // Loose sinks retain the counter-height defaults used by older projects.
  const baseOnFloor = f.type === 'ksink' ? 862 : f.type === 'ksinksingle' ? 682 : 0
  const fallback: Pose = { cx:f.cx, cy:f.cy, rot:f.rot, base:baseOnFloor, kind:requiresPlacement(f.type) ? 'pending' : 'floor' }
  const p = f.placement
  if (!p) return withFloorClearance(f,ctx,usesCeiling(f.type) && ceilingFits(f,ctx)
    ? { ...fallback, base:ctx.ceiling - ceilingItemHeight(f), kind:'ceiling' } : fallback)
  const pending: Pose = { ...fallback, kind:'pending' }
  if (p.kind === 'recess'){
    const volume = recessVolume(f,ctx)
    if (!volume || !recessAvailable(f,ctx,volume)) return withFloorClearance(f,ctx,fallback)
    const {wall,depth,side} = volume
    const [x,y] = pointAt(wall,p.t), [nx,ny] = normalAt(wall,p.t)
    const [tx,ty] = tangentAt(wall,p.t)
    const offset = side * (wall.thickness/2 + f.d/2-depth+2)
    return {cx:x+nx*offset,cy:y+ny*offset,rot:normAngle(degrees(Math.atan2(ty,tx))+(side < 0 ? 180 : 0)),base:p.bottom,kind:'recess'}
  }
  if (!requiresPlacement(f.type) && !canUseSurface(f.type)) return withFloorClearance(f,ctx,fallback)
  if (p.kind === 'wall') return withFloorClearance(f,ctx,resolveWall(f,p,ctx) ?? pending)
  if (p.kind === 'ceiling') return withFloorClearance(f,ctx,usesCeiling(f.type) && ceilingFits(f,ctx)
    ? { ...fallback, base:ctx.ceiling - ceilingItemHeight(f), kind:'ceiling' } : pending)
  if (p.kind !== 'surface' || ancestors.has(f.id)) return withFloorClearance(f,ctx,pending)
  const host = ctx.furniture.get(p.hostId)
  if (!host || !compatible(f,host) || ![p.x,p.y,p.rot].every(Number.isFinite)) return withFloorClearance(f,ctx,pending)
  const [w,d] = footprint(f,'surface')
  const contactWidth = f.type === 'tv' ? w*.764 : w
  // A dryer uses the whole appliance as its base. A TV's screen can extend
  // past the support as long as both feet are completely on the surface.
  if (!insideTop(host,corners(p.x,p.y,contactWidth,d,p.rot))) return withFloorClearance(f,ctx,pending)
  const anchor = resolvedPlacement(host,ctx,new Set([...ancestors,f.id]))
  const base = anchor.base + topHeight(host)!
  if (anchor.kind === 'pending' || base >= ctx.ceiling) return withFloorClearance(f,ctx,pending)
  const [x,y] = rotate(p.x,p.y,anchor.rot)
  return withFloorClearance(f,ctx,{ cx:anchor.cx+x, cy:anchor.cy+y, rot:normAngle(anchor.rot+p.rot), base, kind:'surface' })
}

export function surfacePlacement(f: Furniture, ctx: PlacementContext, point: Point, hostId?: string): Relation | null {
  return surfaceTarget(f,ctx,point,hostId).placement
}

export function surfaceTarget(f: Furniture, ctx: PlacementContext, point: Point, hostId?: string) {
  const hosts = hostId ? [ctx.furniture.get(hostId)] : [...ctx.furniture.values()].reverse()
  let candidate: Relation | null = null, highest = -1, onSurface = false
  for (const host of hosts){
    if (!host || !compatible(f,host)) continue
    const anchor = resolvedPlacement(host,ctx)
    const [x,y] = rotate(point[0]-anchor.cx,point[1]-anchor.cy,-anchor.rot)
    if (anchor.kind === 'pending' || !insideTop(host,[[x,y]])) continue
    onSurface = true
    // New placements face the front of the support. When moving between
    // surfaces, keep any rotation the user applied after the first placement.
    const previous = f.placement?.kind === 'surface' ? f.placement.rot : 0
    const rot = f.type === 'tv' || f.type === 'dryer' ? 0 : previous
    const p = { kind:'surface', hostId:host.id, x:f.type === 'dryer' ? 0 : x, y:f.type === 'dryer' ? 0 : y, rot } as const
    const pose = resolvedPlacement({...f,placement:p},ctx)
    if (pose.kind === 'surface' && pose.base > highest){
      candidate = p
      highest = pose.base
    }
  }
  return {placement:candidate,onSurface}
}

export function reanchorDemoMounts(ctx: PlacementContext, next: PlacementContext): void {
  for (const f of ctx.furniture.values()){
    const p = f.placement
    if (p?.kind !== 'wall' || next.walls.has(p.wallId)) continue
    const old = ctx.walls.get(p.wallId)
    if (!old) continue
    const point = pointAt(old,p.t)
    const [nx,ny] = normalAt(old,p.t)
    for (const wall of next.walls.values()){
      const proj = projectToWall(wall,point)
      const [u,v] = normalAt(wall,proj.t)
      const dot = nx*u+ny*v
      if (proj.dist > 2 || Math.abs(dot) < .999 || Math.abs(wall.thickness-old.thickness) > 2) continue
      const placement = wallPlacement(f,next,wall.id,point,dot < 0 ? (p.side === 1 ? -1 : 1) : p.side,p.bottom)
      if (placement){ f.placement = placement; break }
    }
  }
}

/** Materialize a valid plan projection and retain the last position when its anchor disappears. */
export function reconcilePlacements(ctx: PlacementContext): void {
  // Use the nearby worktop for loose hobs and kitchen sinks that fit on it.
  for (const f of ctx.furniture.values()){
    if (['stove','ksinksingle'].includes(f.type) && !f.placement){
      const support = surfacePlacement(f,ctx,[f.cx,f.cy])
      if (support) f.placement = support
    }
  }
  const entries = [...ctx.furniture.values()].map(f => [f,resolvedPlacement(f,ctx)] as const)
  for (const [f, pose] of entries){
    if (pose.kind !== 'floor'){
      f.cx = pose.cx; f.cy = pose.cy; f.rot = pose.rot
      if (pose.kind === 'pending' || pose.kind === 'ceiling') f.placement = { kind:pose.kind }
    } else if (f.placement) delete f.placement
  }
}
