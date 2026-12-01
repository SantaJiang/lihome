export interface FurnitureDrawing {
  id?: string
  placement?: string
  transform: string
  content: string
}

const svgNamespace = 'http://www.w3.org/2000/svg'

/** Retain SVG groups between pointer events. Only changed shapes need parsing. */
export class FurnitureLayer {
  private drawings: { node: SVGGElement; drawing: FurnitureDrawing }[] = []
  private positions = new Map<string, number>()

  constructor(private readonly layer: SVGGElement) {}

  render(drawings: FurnitureDrawing[]) {
    this.positions.clear()
    drawings.forEach((drawing, index) => {
      if (drawing.id !== undefined) this.positions.set(drawing.id, index)
      this.draw(index, drawing)
    })
    while (this.drawings.length > drawings.length) this.drawings.pop()!.node.remove()
  }

  update(drawing: FurnitureDrawing) {
    const index = drawing.id === undefined ? undefined : this.positions.get(drawing.id)
    if (index === undefined) return false
    this.draw(index, drawing)
    return true
  }

  private draw(i: number, drawing: FurnitureDrawing) {
    const previous = this.drawings[i]
    const node = previous?.node ?? document.createElementNS(svgNamespace, 'g')
    if (!previous || previous.drawing.id !== drawing.id) {
      if (drawing.id !== undefined) {
        node.setAttribute('class', 'furn')
        node.dataset.fid = drawing.id
        node.removeAttribute('pointer-events')
        node.removeAttribute('opacity')
      } else {
        node.removeAttribute('class')
        delete node.dataset.fid
        node.setAttribute('pointer-events', 'none')
        node.setAttribute('opacity', '.56')
      }
    }
    if (previous?.drawing.placement !== drawing.placement) {
      if (drawing.placement === undefined) delete node.dataset.placement
      else node.dataset.placement = drawing.placement
    }
    if (previous?.drawing.transform !== drawing.transform) node.setAttribute('transform', drawing.transform)
    if (previous?.drawing.content !== drawing.content) node.innerHTML = drawing.content
    if (!previous) this.layer.append(node)
    this.drawings[i] = { node, drawing }
  }
}
