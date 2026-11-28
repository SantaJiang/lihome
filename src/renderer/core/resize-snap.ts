import type { Point } from '../../shared/project'

interface ResizeTarget {
  outline: Point[]
  blocks: boolean
}

interface ResizeBox {
  cx: number
  cy: number
  rot: number
  w: number
  d: number
}

type Axis = 0 | 1
type SnapKind = 'alignment' | 'contact'
interface Snap {
  value: number
  kind: SnapKind
  side: 1 | -1
  target: number
}

export function resizeOutline({cx,cy,rot,w,d}: ResizeBox): Point[] {
  const angle = rot*Math.PI/180, c = Math.cos(angle), s = Math.sin(angle)
  return ([[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]] as Point[])
    .map(([x,y]) => [cx+x*c-y*s,cy+x*s+y*c])
}

/** Clip an outline to the span of the opposite edge before measuring first contact. */
function clipAt(outline: Point[], axis: Axis, edge: number, sign: number): Point[] {
  const result: Point[] = []
  for (let i = 0; i < outline.length; i++){
    const a = outline[i], b = outline[(i+1)%outline.length]
    const ap = sign*(a[axis]-edge), bp = sign*(b[axis]-edge)
    if (ap >= 0) result.push(a)
    if (ap*bp < 0){
      const t = ap/(ap-bp)
      result.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])
    }
  }
  return result
}

export function beginResize(box: ResizeBox, start: Point, centered: readonly [boolean,boolean], targets: ResizeTarget[]){
  const {cx,cy,w,d,rot} = box
  const angle = rot*Math.PI/180, c = Math.cos(angle), s = Math.sin(angle)
  const local = (x: number,y: number): Point => [x*c+y*s,-x*s+y*c]
  const factor: Point = [centered[0] ? 2 : 1,centered[1] ? 2 : 1]
  const origin: Point = [centered[0] ? 0 : -w/2,centered[1] ? 0 : -d/2]
  const obstacles = targets.map(({outline,blocks}) => ({
    blocks,
    points:outline.map(([x,y]) => {
      const [u,v] = local(x-cx,y-cy)
      return [u-origin[0],v-origin[1]] as Point
    })
  }))
  const minimum: Point = [Math.min(100,w),Math.min(100,d)]
  const previous: Point = [w,d]
  const held: [Snap | undefined,Snap | undefined] = [undefined,undefined]

  function candidates(axis: Axis, otherSize: number, nearby: number): Snap[] {
    const other = axis === 0 ? 1 : 0
    const lo = centered[other] ? -otherSize/2 : 0, hi = lo + otherSize
    const result: Snap[] = []
    for (const [target,{points,blocks}] of obstacles.entries()){
      const across = points.map(p => p[other])
      if (Math.max(...across) < lo-nearby || Math.min(...across) > hi+nearby) continue
      const projected = points.map(p => p[axis])
      const first = Math.min(...projected), last = Math.max(...projected)
      for (const edge of [first,last]){
        result.push({kind:'alignment',value:(centered[axis] ? Math.abs(edge) : edge)*factor[axis],
          side:centered[axis] && edge < 0 ? -1 : 1,target})
      }
      if (!blocks) continue
      const crossing = clipAt(clipAt(points,other,lo,1),other,hi,-1)
      if (crossing.length < 3 || Math.max(...crossing.map(p => p[other]))-Math.min(...crossing.map(p => p[other])) < .01) continue
      const extent = crossing.map(p => p[axis])
      const a = Math.min(...extent), b = Math.max(...extent)
      if (a > 0) result.push({kind:'contact',value:a*factor[axis],side:1,target})
      if (centered[axis] && b < 0) result.push({kind:'contact',value:-b*factor[axis],side:-1,target})
    }
    return result.filter(snap => snap.value >= minimum[axis])
  }

  return (point: Point, scale: number, enabled = true) => {
    const [dx,dy] = local(point[0]-start[0],point[1]-start[1])
    const raw: Point = [Math.max(minimum[0],w+dx*factor[0]),Math.max(minimum[1],d+dy*factor[1])]
    const size = ([0,1] as const).map(axis => {
      const value = raw[axis]
      const before = previous[axis]
      previous[axis] = value
      const enter = Math.max(3,Math.min(85,6/scale))*factor[axis]
      const release = Math.max(8,Math.min(200,14/scale))*factor[axis]
      if (!enabled){ held[axis] = undefined; return Math.round(value) }
      const options = candidates(axis,raw[1-axis],Math.min(700,32/scale))
      const active = held[axis]
      if (active && Math.abs(active.value-value) <= release &&
          options.some(o => o.kind === active.kind && Math.abs(o.value-active.value) < .5)) return Math.round(active.value)

      const contacts = options.filter(o => o.kind === 'contact' && before <= o.value+.5 && value >= before &&
        value >= o.value-enter && value <= o.value+release)
      const contact = contacts.sort((a,b) => a.value-b.value)[0]
      const alignment = options.filter(o => o.kind === 'alignment' && Math.abs(o.value-value) <= enter)
        .sort((a,b) => Math.abs(a.value-value)-Math.abs(b.value-value))[0]
      held[axis] = contact ?? alignment
      return Math.round(held[axis]?.value ?? value)
    })
    const mx = centered[0] ? 0 : (size[0]-w)/2, my = centered[1] ? 0 : (size[1]-d)/2
    return {
      cx:cx+mx*c-my*s, cy:cy+mx*s+my*c, w:size[0], d:size[1],
      snaps:held.map(snap => snap && {kind:snap.kind,side:snap.side})
    }
  }
}
