/** Render the latest mouse position at most once per animation frame. */
export class PointerFrame {
  private pending?: PointerEvent
  private frame = 0

  constructor(private readonly update: (event: PointerEvent) => void, private readonly scheduleFrame = true) {}

  get queued(){ return this.pending !== undefined }

  queue(event: PointerEvent){
    this.pending = event
    if (this.scheduleFrame && !this.frame) this.frame = requestAnimationFrame(() => this.flush())
  }

  flush(pointerId?: number){
    const event = this.pending
    if (!event || (pointerId !== undefined && event.pointerId !== pointerId)) return
    if (this.frame) cancelAnimationFrame(this.frame)
    this.frame = 0
    this.pending = undefined
    this.update(event)
  }
}
