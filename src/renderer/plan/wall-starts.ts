import type { Point, WallEnd, WallSeg } from '../../shared/project'
import { esc } from '../core/html'
import { tr } from '../core/i18n'
import { normalAt, pointAt, projectToWall, wallEnds, wallLength } from '../core/wall-geometry'

/** Place the handle on an exposed wall face, while drawing from its actual endpoint. */
function handlePoint(wall: WallSeg, end: WallEnd, setback: number, neighbours: WallSeg[]): Point {
  const distance = Math.min(.35, setback / Math.max(1,wallLength(wall)))
  const t = end === 'a' ? distance : 1 - distance
  const [x,y] = pointAt(wall,t), [nx,ny] = normalAt(wall,t), half = wall.thickness / 2
  const positive: Point = [x+nx*half,y+ny*half], negative: Point = [x-nx*half,y-ny*half]
  const clearance = (p: Point) => Math.min(...neighbours.filter(w => w !== wall)
    .map(w => projectToWall(w,p).dist - w.thickness / 2))
  return clearance(negative) > clearance(positive) ? negative : positive
}

export function wallStartsSVG(walls: WallSeg[], k: number, coarse: boolean, selectedId?: string): string {
  const joints = new Map<string, WallSeg[]>()
  for (const wall of walls) for (const end of wallEnds){
    const key = wall[end].join(',')
    const neighbours = joints.get(key) ?? []
    neighbours.push(wall)
    joints.set(key,neighbours)
  }
  const shown = new Set<string>()
  let svg = ''
  const r = (coarse ? 8 : 6) * k, hit = (coarse ? 13 : 8) * k, halfPlus = r * .44
  for (const wall of walls){
    if (selectedId !== undefined && wall.id !== selectedId) continue
    for (const end of wallEnds){
      const key = wall[end].join(',')
      if (shown.has(key)) continue
      shown.add(key)
      const [x,y] = handlePoint(wall,end,(coarse ? 20 : 16)*k,joints.get(key)!)
      svg += `<g class="wall-start" data-wall-start="${esc(wall.id)}" data-wall-end="${end}" transform="translate(${x} ${y})">
        <title>${tr('从墙端拖出新墙','Drag from this endpoint to draw a wall')}</title>
        <circle r="${hit}" fill="transparent"/>
        <circle r="${r}" fill="#fff" stroke="#2f5d62" stroke-width="1.5" vector-effect="non-scaling-stroke" pointer-events="none"/>
        <path d="M${-halfPlus} 0h${2*halfPlus} M0 ${-halfPlus}v${2*halfPlus}" stroke="#2f5d62" stroke-width="1.5"
          stroke-linecap="round" vector-effect="non-scaling-stroke" pointer-events="none"/>
      </g>`
    }
  }
  return svg
}
