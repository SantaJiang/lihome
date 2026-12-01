/** Render the latest mouse position at most once per animation frame. */
export class PointerFrame {
  private pending?: PointerEvent
  private frame = 0

  constructor(private readonly update: (event: PointerEvent) => void) {}

  queue(event: PointerEvent){
    this.pending = event
    if (!this.frame) this.frame = requestAnimationFrame(() => this.flush())
  }

  flush(pointerId?: number){
    const event = this.pending
    if (!event || (pointerId !== undefined && event.pointerId !== pointerId)) return
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.pending = undefined
    this.update(event)
  }
}
