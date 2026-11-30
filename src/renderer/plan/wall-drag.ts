import type { Point, ShellDoc, WallEnd, WallSeg } from '../../shared/project'
import { wallEndpointsFit } from '../core/shell-edit'
import { wallEnds, wallJointEnds } from '../core/wall-geometry'

type Kind = 'wall-a' | 'wall-b' | 'wall-body' | 'wall-mid'
type Joint = { wall: WallSeg; end: WallEnd; original: Point }

export function wallDragKind(value: string | undefined): value is Kind {
  return value === 'wall-a' || value === 'wall-b' || value === 'wall-body' || value === 'wall-mid'
}

export class WallDrag {
  private readonly ends: Joint[][]
  private readonly curvature: number | undefined
  moved = false

  constructor(
    private readonly wall: WallSeg,
    walls: WallSeg[],
    private readonly kind: Kind,
    private readonly start: Pick<PointerEvent, 'clientX' | 'clientY'>,
    readonly before: string
  ) {
    const anchors: readonly WallEnd[] = kind === 'wall-a' ? ['a'] : kind === 'wall-b' ? ['b'] : kind === 'wall-body' ? wallEnds : []
    this.ends = anchors.map(end => wallJointEnds(walls,wall,end).map(joint => ({
      ...joint, original: [...joint.wall[joint.end]]
    })))
    this.curvature = wall.arcSagitta
  }

  cancel() {
    for (const {wall,end,original} of this.ends.flat()) wall[end] = original
    if (this.kind === 'wall-mid') this.wall.arcSagitta = this.curvature
  }

  move(shell: ShellDoc, point: Point, event: PointerEvent, scale: number, snap: boolean, threshold: number) {
    const dx = event.clientX - this.start.clientX, dy = event.clientY - this.start.clientY
    if (!this.moved && Math.hypot(dx,dy) < threshold) return false
    this.moved = true
    if (this.kind === 'wall-mid') {
      const { a,b } = this.wall
      const ax = b[0]-a[0], ay = b[1]-a[1], length = Math.hypot(ax,ay) || 1
      const mx = (a[0]+b[0])/2, my = (a[1]+b[1])/2
      const sagitta = Math.round(((point[0]-mx)*(-ay/length) + (point[1]-my)*(ax/length))/10)*10
      this.wall.arcSagitta = Math.abs(sagitta) < 5 ? undefined : sagitta
    } else {
      this.moveEnds(shell,dx/scale,dy/scale,scale,snap && !event.shiftKey)
    }
    return true
  }

  private moveEnds(shell: ShellDoc, dx: number, dy: number, scale: number, snap: boolean) {
    const moving = this.ends.flat()
    if (snap){
      let closest = Math.min(160,9/scale), offset: Point | null = null
      const movingWalls = new Set(moving.map(item => item.wall))
      for (const [start] of this.ends){
        if (!start) continue
        for (const wall of shell.walls){
          if (movingWalls.has(wall)) continue
          for (const end of wallEnds){
            const x = wall[end][0]-start.original[0]-dx, y = wall[end][1]-start.original[1]-dy
            const distance = Math.hypot(x,y)
            if (distance < closest){ closest = distance; offset = [x,y] }
          }
        }
      }
      if (offset){ dx += offset[0]; dy += offset[1] }
    }
    const updates = new Map<WallSeg, WallSeg>()
    for (const {wall,end,original} of moving){
      const next = updates.get(wall) ?? {...wall}
      next[end] = [Math.round(original[0]+dx),Math.round(original[1]+dy)]
      updates.set(wall,next)
    }
    if ([...updates.values()].every(wall => wallEndpointsFit(shell,wall))){
      for (const [wall,next] of updates){
        wall.a = next.a
        wall.b = next.b
      }
    }
  }
}
