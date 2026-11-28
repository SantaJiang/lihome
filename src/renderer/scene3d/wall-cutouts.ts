import { ShapeUtils, Vector2 } from 'three'
import type { Point } from '../../shared/project'

export interface FurnitureCut {
  center: Point
  angle: number
  /** Bounds in the object's local coordinates. The front faces positive depth. */
  left: number
  right: number
  back: number
  front: number
  bottom: number
  top: number
}

interface WallPiece {
  outline: Point[]
  bottom: number
  top: number
}

type Edge = (p: Point) => number

const area = (points: Point[]) => Math.abs(points.reduce((sum, [x,y], i) => {
  const [qx,qy] = points[(i+1)%points.length]
  return sum + x*qy-y*qx
}, 0)) / 2

const meaningful = (points: Point[]) => points.length >= 3 && area(points) > 1

function clip(points: Point[], edge: Edge, sign = 1): Point[] {
  const out: Point[] = []
  for (let i = 0; i < points.length; i++){
    const a = points[i], b = points[(i+1)%points.length]
    const da = sign*edge(a), db = sign*edge(b)
    if (da >= 0) out.push(a)
    if (da*db < 0){
      const t = da/(da-db)
      out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])
    }
  }
  return out
}

function subtract(polygon: Point[], edges: Edge[]) {
  let inside = polygon
  const outside: Point[][] = []
  for (const edge of edges){
    const remainder = clip(inside,edge,-1)
    if (meaningful(remainder)) outside.push(remainder)
    inside = clip(inside,edge)
    if (!meaningful(inside)) return [polygon]
  }
  return outside
}

/** Subtract the occupied volumes, opening each cavity toward the object's front. */
export function cutWall(outline: Point[], bottom: number, top: number, furniture: FurnitureCut[]): WallPiece[] | null {
  const cuts = furniture.flatMap(f => {
    if (f.top <= bottom || f.bottom >= top) return []
    const [x,y] = f.center, c = Math.cos(f.angle), s = Math.sin(f.angle)
    const across: Edge = ([px,py]) => (px-x)*c+(py-y)*s
    const depth: Edge = ([px,py]) => (py-y)*c-(px-x)*s
    const sides: Edge[] = [p => across(p)-f.left,p => f.right-across(p),p => depth(p)-f.back]
    const intersection = [...sides,(p: Point) => f.front-depth(p)].reduce((poly,edge) => clip(poly,edge),outline)
    if (!meaningful(intersection)) return []
    // Only extend to the front after confirming the object really intersects this wall.
    return [{edges:sides,bottom:Math.max(bottom,f.bottom),top:Math.min(top,f.top)}]
  })
  if (!cuts.length) return null
  const bands = [...new Set([bottom,top,...cuts.flatMap(c => [c.bottom,c.top])])].sort((a,b) => a-b)
  // Convex wall parts can be split into disconnected pieces by successive cuts.
  const turns = outline.map(([x,y],i) => {
    const [qx,qy] = outline[(i+1)%outline.length], [rx,ry] = outline[(i+2)%outline.length]
    return (qx-x)*(ry-qy)-(qy-y)*(rx-qx)
  })
  const convex = turns.every(v => v >= 0) || turns.every(v => v <= 0)
  const cells = convex ? [outline]
    : ShapeUtils.triangulateShape(outline.map(p => new Vector2(...p)),[]).map(face => face.map(i => outline[i]))
  return bands.slice(0,-1).flatMap((lo,i) => {
    const hi = bands[i+1], active = cuts.filter(c => c.bottom < hi && c.top > lo)
    const pieces = active.reduce((polygons,c) => polygons.flatMap(poly => subtract(poly,c.edges)),active.length ? cells : [outline])
    return pieces.map(poly => ({outline:poly,bottom:lo,top:hi}))
  })
}
