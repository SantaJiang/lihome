import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, LineBasicMaterial, LineSegments } from 'three'
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import type { WallDistance } from '../core/wall-distances'

export class DragWallGuides {
  readonly group = new Group()
  private readonly vertices = new BufferAttribute(new Float32Array(4*6*3),3).setUsage(DynamicDrawUsage)
  private readonly lines = new LineSegments(
    new BufferGeometry().setAttribute('position',this.vertices),
    new LineBasicMaterial({color:0x27636b,depthTest:false,depthWrite:false,transparent:true})
  )
  private readonly labels = Array.from({length:4},() => {
    const el = document.createElement('div')
    el.className = 'wall-distance-3d'
    return new CSS2DObject(el)
  })

  constructor() {
    this.lines.frustumCulled = false
    this.lines.renderOrder = 20
    this.group.add(this.lines,...this.labels)
    this.clear()
  }

  show(distances: WallDistance[], y: number, originX: number, originY: number) {
    const x = (v: number) => (v-originX)/1000
    const z = (v: number) => (v-originY)/1000
    let vertex = 0
    const add = (a: number,b: number,c: number,d: number) => {
      this.vertices.setXYZ(vertex++,x(a),y,z(b))
      this.vertices.setXYZ(vertex++,x(c),y,z(d))
    }
    for (const [i,label] of this.labels.entries()){
      const distance = distances[i]
      label.visible = !!distance
      if (!distance) continue
      const {from:[x1,y1],to:[x2,y2],axis} = distance
      const dx = axis === 1 ? 55 : 0, dy = axis === 0 ? 55 : 0
      add(x1,y1,x2,y2)
      add(x1-dx,y1-dy,x1+dx,y1+dy)
      add(x2-dx,y2-dy,x2+dx,y2+dy)
      label.position.set(x((x1+x2)/2),y+.095,z((y1+y2)/2))
      label.element.dataset.direction = distance.direction
      label.element.textContent = `${Math.round(distance.distance)} mm`
    }
    this.lines.visible = vertex > 0
    this.group.visible = vertex > 0
    this.lines.geometry.setDrawRange(0,vertex)
    this.vertices.needsUpdate = true
  }

  clear() {
    this.group.visible = false
    this.lines.visible = false
    for (const label of this.labels) label.visible = false
  }
}
