import type { ViewState } from '../core/types'

type Coordinates = Pick<MouseEvent, 'clientX' | 'clientY'>

export class PlanPinch {
  private touches = new Map<number, Coordinates>()
  private pinch?: { distance: number; scale: number; x: number; y: number }

  constructor(private readonly svg: SVGSVGElement, private readonly view: ViewState) {}

  get active() { return !!this.pinch }

  start(event: PointerEvent, cancelSinglePointer: () => void) {
    if (event.pointerType === 'mouse') return
    this.touches.set(event.pointerId, event)
    this.svg.setPointerCapture(event.pointerId)
    if (this.touches.size < 2) return
    cancelSinglePointer()
    const { distance, x, y } = this.midpoint()
    const { x0, y0, s } = this.view
    this.pinch = { distance, scale: s, x: x0 + x/s, y: y0 + y/s }
  }

  move(event: PointerEvent) {
    if (this.touches.has(event.pointerId)) this.touches.set(event.pointerId, event)
    if (!this.pinch || this.touches.size < 2) return false
    const { distance, x, y } = this.midpoint()
    const scale = Math.max(.012, Math.min(2, this.pinch.scale * distance / this.pinch.distance))
    this.view.s = scale
    this.view.x0 = this.pinch.x - x/scale
    this.view.y0 = this.pinch.y - y/scale
    return true
  }

  end(event: PointerEvent) {
    this.touches.delete(event.pointerId)
    const active = this.active
    if (this.touches.size < 2) this.pinch = undefined
    return active
  }

  private midpoint() {
    const [a,b] = this.touches.values()
    const { left, top } = this.svg.getBoundingClientRect()
    return {
      distance: Math.max(1, Math.hypot(b.clientX-a.clientX, b.clientY-a.clientY)),
      x: (a.clientX+b.clientX)/2 - left,
      y: (a.clientY+b.clientY)/2 - top
    }
  }
}
