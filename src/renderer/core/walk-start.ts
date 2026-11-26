import type { Level, Point, Rect } from '../../shared/project'
import { normalAt, pointAt, pointInPolygon, polygonArea, polygonCentroid } from './wall-geometry'

interface WalkStart { position: Point; target: Point }
type Blocked = (point: Point) => boolean

function bounds(points: Point[]): Rect {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const [x,y] of points){
    x0 = Math.min(x0,x); y0 = Math.min(y0,y)
    x1 = Math.max(x1,x); y1 = Math.max(y1,y)
  }
  return [x0,y0,x1,y1]
}

/** Compute both points in plan coordinates so they share the model's world origin. */
export function walkStart(level: Level, blocked: Blocked, holes: Rect[] = []): WalkStart {
  const { shell, plan } = level
  const rooms = shell.rooms.filter(room => room.counted !== false && room.poly.length >= 3)
  const canStand = (point: Point) => !blocked(point) && !holes.some(([x0,y0,x1,y1]) =>
    point[0] >= x0-220 && point[0] <= x1+220 && point[1] >= y0-220 && point[1] <= y1+220)
  const entry = shell.openings.find(opening => opening.entry && opening.kind === 'door')
  const wall = entry && shell.walls.find(candidate => candidate.id === entry.wallId)
  if (entry && wall){
    const [x,y] = pointAt(wall,entry.t), [nx,ny] = normalAt(wall,entry.t)
    for (const setback of [440,650,900]){
      for (const side of [1,-1]){
        const distance = wall.thickness/2+setback
        const position: Point = [x+side*nx*distance,y+side*ny*distance]
        const target: Point = [position[0]+side*nx*650,position[1]+side*ny*650]
        if (canStand(position) && rooms.some(room => pointInPolygon(position,room.poly) && pointInPolygon(target,room.poly))){
          return { position,target }
        }
      }
    }
  }

  rooms.sort((a,b) => polygonArea(b.poly)-polygonArea(a.poly))
  for (const room of rooms){
    const [x0,y0,x1,y1] = bounds(room.poly)
    const center = polygonCentroid(room.poly)
    const points: Point[] = [center]
    for (const x of [.15,.33,.5,.67,.85]) for (const y of [.15,.33,.5,.67,.85]){
      points.push([x0+(x1-x0)*x,y0+(y1-y0)*y])
    }
    const interior = points.filter(point => pointInPolygon(point,room.poly) && canStand(point))
    const distanceToCenter = (p: Point) => Math.hypot(p[0]-center[0],p[1]-center[1])
    const target = interior.reduce<Point | undefined>((nearest,point) =>
      !nearest || distanceToCenter(point) < distanceToCenter(nearest) ? point : nearest,undefined)
    if (!target) continue
    const along = (point: Point, fraction: number): Point => [
      point[0]+(target[0]-point[0])*fraction, point[1]+(target[1]-point[1])*fraction
    ]
    const position = interior.find(point => Math.hypot(point[0]-target[0],point[1]-target[1]) >= 450 &&
      [.25,.5,.75].every(fraction => pointInPolygon(along(point,fraction),room.poly) && !blocked(along(point,fraction))))
    return position ? { position,target } : { position:target,target:[target[0],target[1]+500] }
  }

  const points = shell.walls.flatMap(wall => [wall.a,pointAt(wall,.25),pointAt(wall,.5),pointAt(wall,.75),wall.b])
  if (!points.length) for (const f of plan.furniture){
    points.push([f.cx-f.w/2,f.cy-f.d/2],[f.cx+f.w/2,f.cy+f.d/2])
  }
  const {x,y,w,h} = shell.bounds
  const [x0,y0,x1,y1] = bounds(points.length ? points : [[x,y],[x+w,y+h]])
  const target: Point = [(x0+x1)/2,(y0+y1)/2]
  return { position:[target[0],y1+Math.max(1200,(x1-x0)*.48)],target }
}
