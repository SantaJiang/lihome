import type { Level, Point, ProjectDoc, Rect } from '../../shared/project'
import { placementContext, reanchorDemoMounts } from './placement'
import { convertLegacyShell } from './shell'

const transforms = {
  mirrorHorizontal: [-1, 0, 0, 1, 0, true],
  mirrorVertical: [1, 0, 0, -1, 180, true],
  rotateLeft: [0, 1, -1, 0, 270, false],
  rotateRight: [0, -1, 1, 0, 90, false],
  rotateHalf: [-1, 0, 0, -1, 180, false]
} as const

export type PlanTransform = keyof typeof transforms

export const usesLegacyShell = ({ shell }: Level): boolean => shell.template === 'demo' && !shell.edited

/** Apply a single transform about the same origin on every floor. */
export function transformProject(project: ProjectDoc, transform: PlanTransform) {
  const [a,b,c,d,turn,mirror] = transforms[transform]
  const [ox,oy] = project.worldOrigin
  const point = ([x,y]: Point): Point => [
    ox + a * (x - ox) + b * (y - oy),
    oy + c * (x - ox) + d * (y - oy)
  ]
  const rect = ([x0,y0,x1,y1]: Rect): Rect => {
    const [x,y] = point([x0,y0]), [u,v] = point([x1,y1])
    return [Math.min(x,u),Math.min(y,v),Math.max(x,u),Math.max(y,v)]
  }
  const angle = (degrees: number) => ((degrees % 360) + 360) % 360

  for (const level of project.levels){
    const { plan } = level
    if (usesLegacyShell(level)){
      const before = placementContext(project,level)
      level.shell = convertLegacyShell(level.storeyHeight,{ demolished:plan.demolished, preserveOpenings:true })
      reanchorDemoMounts(before,placementContext(project,level))
      plan.demolished = []
    }
    const { shell } = level
    for (const wall of shell.walls){
      wall.a = point(wall.a)
      wall.b = point(wall.b)
      if (mirror && wall.arcSagitta !== undefined) wall.arcSagitta = -wall.arcSagitta
    }
    if (mirror){
      for (const opening of shell.openings){
        if (opening.kind === 'door') opening.swing = opening.swing === -1 ? 1 : -1
      }
    }
    shell.rooms = shell.rooms.map(room => {
      const poly = room.poly.map(point)
      if (mirror) poly.reverse()
      return { ...room, poly, ...(room.at ? { at:point(room.at) } : {}) }
    })
    for (const hole of shell.floorHoles) hole.rect = rect(hole.rect)
    for (const lintel of shell.extraLintels ?? []) lintel.rect = rect(lintel.rect)
    const { x,y,w,h } = shell.bounds
    const [left,top,right,bottom] = rect([x,y,x+w,y+h])
    shell.bounds = { x:left, y:top, w:right-left, h:bottom-top }

    for (const furniture of plan.furniture){
      [furniture.cx,furniture.cy] = point([furniture.cx,furniture.cy])
      furniture.rot = angle(turn + (mirror ? -furniture.rot : furniture.rot))
      if (!mirror) continue
      if (furniture.mirrored) delete furniture.mirrored
      else furniture.mirrored = true
      const p = furniture.placement
      if (p?.kind === 'surface'){
        p.x = -p.x
        p.rot = angle(-p.rot)
      } else if (p?.kind === 'wall' || p?.kind === 'recess'){
        p.side = p.side === 1 ? -1 : 1
      }
    }
    for (const measure of plan.measures){
      const [ax,ay] = point([measure.a.x,measure.a.y]), [bx,by] = point([measure.b.x,measure.b.y])
      measure.a = { x:ax, y:ay }
      measure.b = { x:bx, y:by }
    }
  }
}
