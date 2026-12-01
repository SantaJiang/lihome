import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, LineBasicMaterial, LineSegments } from 'three'
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { tr } from '../core/i18n'
import { wallAxisLabel, wallDirections, type MountClearances, type WallDistance } from '../core/wall-distances'

export class DragWallGuides {
  readonly group = new Group()
  readonly labelGroup = new Group()
  private readonly vertices = new BufferAttribute(new Float32Array(6*6*3),3).setUsage(DynamicDrawUsage)
  private readonly lines = new LineSegments(
    new BufferGeometry().setAttribute('position',this.vertices),
    new LineBasicMaterial({color:0x27636b,depthTest:false,depthWrite:false,transparent:true})
  )
  private readonly labels = Array.from({length:6},() => {
    const el = document.createElement('div')
    el.className = 'wall-distance-3d'
    const label = new CSS2DObject(el)
    label.renderOrder = 20
    return label
  })

  private readonly readout = document.createElement('div')
  private readonly values = wallDirections.map(direction => {
    const item = document.createElement('span')
    const name = document.createElement('b')
    const value = document.createElement('span')
    name.textContent = wallAxisLabel[direction]
    item.dataset.direction = direction
    item.dataset.axis = wallAxisLabel[direction]
    item.append(name,' ',value)
    this.readout.append(item)
    return value
  })

  constructor(host: HTMLElement) {
    this.readout.id = 'drag-wall-clearances'
    this.readout.setAttribute('role','group')
    host.append(this.readout)
    this.lines.frustumCulled = false
    this.lines.renderOrder = 20
    this.group.add(this.lines)
    this.labelGroup.add(...this.labels)
    this.clear()
  }

  show(distances: WallDistance[], y: number, originX: number, originY: number, vertical?: MountClearances | null, floorY = 0, dragging = false) {
    if (dragging && this.readout.hidden) this.readout.setAttribute('aria-label',tr('拖动时的四周墙距','Wall clearances during drag'))
    this.readout.hidden = !dragging
    if (dragging){
      for (const [i,direction] of wallDirections.entries()){
        const distance = distances.find(item => item.direction === direction)
        const text = distance ? `${Math.round(distance.distance)} mm` : '—'
        if (this.values[i].textContent !== text) this.values[i].textContent = text
      }
    }
    const x = (v: number) => (v-originX)/1000
    const z = (v: number) => (v-originY)/1000
    let vertex = 0
    const add = (a: number,b: number,c: number,d: number) => {
      this.vertices.setXYZ(vertex++,x(a),y,z(b))
      this.vertices.setXYZ(vertex++,x(c),y,z(d))
    }
    for (const [i,label] of this.labels.entries()){
      const distance = i < 4 ? distances[i] : undefined
      label.visible = !!distance
      if (!distance) continue
      const {from:[x1,y1],to:[x2,y2],axis} = distance
      const dx = axis === 1 ? 55 : 0, dy = axis === 0 ? 55 : 0
      add(x1,y1,x2,y2)
      add(x1-dx,y1-dy,x1+dx,y1+dy)
      add(x2-dx,y2-dy,x2+dx,y2+dy)
      label.position.set(x((x1+x2)/2),y+.095,z((y1+y2)/2))
      label.element.dataset.direction = distance.direction
      label.element.dataset.axis = wallAxisLabel[distance.direction]
      label.element.textContent = `${wallAxisLabel[distance.direction]} ${Math.round(distance.distance)} mm`
    }
    if (vertical){
      const bx = x(vertical.point[0]), bz = z(vertical.point[1]);
      const ranges = [[0,vertical.bottom],[vertical.top,vertical.ceiling]];
      for (const [i,[from,to]] of ranges.entries()){
        if (to-from < .5) continue;
        const label = this.labels[i+4], axis = i === 0 ? 'Z1' : 'Z2';
        const y1 = floorY+from/1000, y2 = floorY+to/1000;
        this.vertices.setXYZ(vertex++,bx,y1,bz);
        this.vertices.setXYZ(vertex++,bx,y2,bz);
        for (const h of [y1,y2]){
          this.vertices.setXYZ(vertex++,bx-.04,h,bz-.04);
          this.vertices.setXYZ(vertex++,bx+.04,h,bz+.04);
        }
        label.position.set(bx,(y1+y2)/2,bz);
        label.element.dataset.axis = axis;
        label.element.textContent = `${axis} ${Math.round(to-from)} mm`;
        label.visible = true;
      }
    }
    this.lines.visible = vertex > 0
    this.group.visible = vertex > 0
    this.lines.geometry.setDrawRange(0,vertex)
    this.vertices.needsUpdate = true
  }

  clear() {
    this.readout.hidden = true
    this.group.visible = false
    this.lines.visible = false
    for (const label of this.labels) label.visible = false
  }
}
