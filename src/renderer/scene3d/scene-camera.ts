import { MathUtils, PerspectiveCamera, Spherical, Vector3 } from 'three'
import type { Point, RoomDef } from '../../shared/project'
import type { ViewState } from '../core/types'

interface CameraPose { t: Vector3; p: Vector3 }
interface Animation { t0: number; duration: number; update(t: number): void; finish(): void }
interface Flight { t0: number; duration: number; from: CameraPose; to: CameraPose }

export const ease = (t: number) => t < .5 ? 4*t*t*t : 1 - (-2*t + 2)**3/2
export const clamp01 = (t: number) => Math.max(0, Math.min(1,t))
export const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve,ms))
export const pose = (t: Vector3, p: Vector3): CameraPose => ({t,p})
export const isoWhole = () => pose(new Vector3(),new Vector3(5.5,15.5,10))
export const topWhole = () => pose(new Vector3(),new Vector3(0,19,1e-4))

export function isoFrom(plan: CameraPose) {
  const distance = MathUtils.clamp(plan.p.y,5,30)
  const direction = new Vector3(.3,.82,.49).normalize()
  return pose(plan.t.clone(),plan.t.clone().addScaledVector(direction,distance))
}

export class SceneCamera {
  private animation: Animation | null = null
  private flight: Flight | null = null

  constructor(private readonly camera: PerspectiveCamera, private readonly target: Vector3) {}

  get animating() { return this.animation !== null }
  get flying() { return this.flight !== null }

  fromPlan(view: ViewState, width: number, height: number, [originX,originY]: Point) {
    const x = view.x0+width/2/view.s, y = view.y0+height/2/view.s
    const distance = height/view.s/1000/2/Math.tan(this.camera.fov/2*Math.PI/180)
    const t = new Vector3((x-originX)/1000,0,(y-originY)/1000)
    return pose(t,new Vector3(t.x,distance,t.z+1e-4))
  }

  current() { return pose(this.target.clone(),this.camera.position.clone()) }

  set({p,t}: CameraPose) {
    this.camera.position.copy(p)
    this.target.copy(t)
    this.camera.lookAt(t)
  }

  tween(a: CameraPose, b: CameraPose, progress: number) {
    const target = a.t.clone().lerp(b.t,progress)
    const sa = new Spherical().setFromVector3(a.p.clone().sub(a.t))
    const sb = new Spherical().setFromVector3(b.p.clone().sub(b.t))
    const turn = Math.atan2(Math.sin(sb.theta-sa.theta),Math.cos(sb.theta-sa.theta))
    const spherical = new Spherical(sa.radius+(sb.radius-sa.radius)*progress,sa.phi+(sb.phi-sa.phi)*progress,sa.theta+turn*progress)
    this.set(pose(target,target.clone().add(new Vector3().setFromSpherical(spherical))))
  }

  animate(duration: number, update: (t: number) => void) {
    return new Promise<void>(finish => { this.animation = { t0:performance.now(), duration, update, finish } })
  }

  flyTo(to: CameraPose, duration = 900) {
    this.flight = { t0:performance.now(), duration, from:this.current(), to }
  }

  stopFlight() { this.flight = null }

  flyToRoom(room: RoomDef, [originX,originY]: Point, elevation: number) {
    const xs = room.poly.map(p => p[0]), ys = room.poly.map(p => p[1])
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
    const target = new Vector3(((minX+maxX)/2-originX)/1000,elevation+.6,((minY+maxY)/2-originY)/1000)
    const size = Math.max(maxX-minX,maxY-minY)/1000
    const direction = this.camera.position.clone().sub(this.target).setY(0)
    if (direction.lengthSq() < .01) direction.set(.6,0,.8)
    direction.normalize()
    const distance = size*1.3+2.2
    this.flyTo(pose(target,new Vector3(target.x+direction.x*distance*.7,distance*1.05,target.z+direction.z*distance*.7)))
  }

  update(now: number) {
    const animation = this.animation
    if (animation) {
      const progress = clamp01((now-animation.t0)/animation.duration)
      animation.update(progress)
      if (progress >= 1){ this.animation = null; animation.finish() }
      return true
    }
    const flight = this.flight
    if (!flight) return false
    const progress = clamp01((now-flight.t0)/flight.duration)
    this.tween(flight.from,flight.to,ease(progress))
    if (progress >= 1) this.flight = null
    return true
  }
}
