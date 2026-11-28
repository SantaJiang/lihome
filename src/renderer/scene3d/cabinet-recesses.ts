import {
  Box3, BufferGeometry, Float32BufferAttribute, Matrix3, Matrix4, Mesh, Vector3
} from 'three'
import type { Group } from 'three'
import { OBB } from 'three/addons/math/OBB.js'

type Bounds = readonly [number, number, number]
type Model = { model: Group; width: number; depth: number; height: number }
type Vertex = { point: Vector3; attributes: number[] }
type Plane = (point: Vector3) => number
const components = ['getX','getY','getZ','getW'] as const

function clip(vertices: Vertex[], plane: Plane, inside: boolean) {
  const result: Vertex[] = []
  for (let i = 0; i < vertices.length; i++){
    const a = vertices[i], b = vertices[(i+1)%vertices.length]
    const da = plane(a.point), db = plane(b.point)
    if (inside ? da >= 0 : da < 0) result.push(a)
    if ((da >= 0) !== (db >= 0)){
      const t = da/(da-db)
      result.push({point:a.point.clone().lerp(b.point,t),
        attributes:a.attributes.map((value,j) => value+t*(b.attributes[j]-value))})
    }
  }
  return result
}

function carveMesh(mesh: Mesh, toBay: Matrix4, min: Bounds, max: Bounds) {
  const geometry = mesh.geometry
  geometry.computeBoundingBox()
  const bounds = geometry.boundingBox?.clone().applyMatrix4(toBay)
  if (!bounds || bounds.isEmpty() || bounds.max.x <= min[0] || bounds.min.x >= max[0] ||
      bounds.max.y <= min[1] || bounds.min.y >= max[1] || bounds.max.z <= min[2] || bounds.min.z >= max[2]) return

  const planes: Plane[] = [p => p.x-min[0], p => max[0]-p.x, p => p.y-min[1], p => max[1]-p.y, p => p.z-min[2], p => max[2]-p.z]
  const attributes = Object.entries(geometry.attributes)
  const position = geometry.getAttribute('position')
  const {index} = geometry
  const values = attributes.map(() => [] as number[])
  const groups = Array.isArray(mesh.material) ? geometry.groups :
    [{start:0,count:index?.count ?? position.count,materialIndex:0}]
  const result = new BufferGeometry()
  let output = 0, changed = false
  for (const {start,count,materialIndex} of groups){
    const groupStart = output
    for (let i = start; i < start+count; i += 3){
      const triangle = [i,i+1,i+2].map(offset => {
        const vertex = index ? index.getX(offset) : offset
        return {
          point:new Vector3().fromBufferAttribute(position,vertex).applyMatrix4(toBay),
          attributes:attributes.flatMap(([,attribute]) => Array.from({length:attribute.itemSize},(_,j) =>
            attribute[components[j]](vertex)))
        }
      })
      const outside: Vertex[][] = []
      let remainder = triangle
      for (const plane of planes){
        const part = clip(remainder,plane,false)
        if (part.length >= 3) outside.push(part)
        remainder = clip(remainder,plane,true)
        if (remainder.length < 3) break
      }
      if (remainder.length >= 3) changed = true
      for (const poly of remainder.length >= 3 ? outside : [triangle]){
        for (let j = 1; j < poly.length-1; j++){
          for (const vertex of [poly[0],poly[j],poly[j+1]]){
            let offset = 0
            attributes.forEach(([,attribute],attr) => {
              values[attr].push(...vertex.attributes.slice(offset,offset+attribute.itemSize))
              offset += attribute.itemSize
            })
            output++
          }
        }
      }
    }
    if (output > groupStart && Array.isArray(mesh.material)) result.addGroup(groupStart,output-groupStart,materialIndex)
  }
  if (!changed) return
  attributes.forEach(([name,attribute],i) => result.setAttribute(name,new Float32BufferAttribute(values[i],attribute.itemSize)))
  mesh.geometry = result
  geometry.dispose()
}

function footprintBounds({model,width,depth}: Model, bottom: number,top: number) {
  const rotation = new Matrix3().setFromMatrix4(new Matrix4().makeRotationY(model.rotation.y))
  return new OBB(new Vector3(model.position.x,(bottom+top)/2,model.position.z),
    new Vector3(width/2,(top-bottom)/2,depth/2),rotation)
}

/** Remove cabinet panels inside a bay. Appliance meshes and the bay liner remain independent. */
export function carveCabinetRecesses(cabinets: Model[], bays: Model[]) {
  for (const bay of bays){
    bay.model.updateMatrixWorld(true)
    const toBay = bay.model.matrixWorld.clone().invert()
    const base = bay.model.position.y, top = base+bay.height*bay.model.scale.y
    const occupied = footprintBounds(bay,base,top)
    const min = [-bay.width/2-.001,-.001,-bay.depth/2-.001] as const
    const max = [bay.width/2+.001,bay.height+.001,Infinity] as const
    for (const cabinet of cabinets){
      cabinet.model.updateMatrixWorld(true)
      const bounds = new Box3().setFromObject(cabinet.model)
      if (bounds.isEmpty() || top <= bounds.min.y || base >= bounds.max.y ||
          !occupied.intersectsOBB(footprintBounds(cabinet,bounds.min.y,bounds.max.y))) continue
      cabinet.model.traverse(object => {
        if (object instanceof Mesh) carveMesh(object,new Matrix4().multiplyMatrices(toBay,object.matrixWorld),min,max)
      })
    }
  }
}


/** Make a cut only in the sink's supporting worktop, beneath its rim. */
export function carveSinkOpening(host: Group, sink: Group, width: number, depth: number, drop: number) {
  sink.updateMatrixWorld(true)
  host.updateMatrixWorld(true)
  const toSink = sink.matrixWorld.clone().invert()
  host.traverse(object => {
    if (object instanceof Mesh) carveMesh(object,new Matrix4().multiplyMatrices(toSink,object.matrixWorld),
      [-width/2,-drop+.003,-depth/2],[width/2,Infinity,depth/2])
  })
}
