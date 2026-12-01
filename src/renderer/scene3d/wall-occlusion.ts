import { Box3, Raycaster, Vector3 } from 'three'
import type { Intersection, Material, Mesh, Object3D, PerspectiveCamera, Quaternion } from 'three'
import type { Level, Point, RoomDef } from '../../shared/project'
import { pointInPolygon, polygonCentroid } from '../core/wall-geometry'

interface Sample { point: Vector3; center: boolean }
type WallMaterial = Material | Material[]
type WallMesh = Mesh & { userData: { occlusionWalls: string[]; occlusionJoin?: boolean } }
interface Part {
  mesh: WallMesh
  ids: string[]
  bounds: Box3
  original: WallMaterial
  shadows: boolean
  faded?: WallMaterial
}

function roomSamples(room: RoomDef): { point: Point; center: boolean }[] {
  const px = room.poly.map(p => p[0]), py = room.poly.map(p => p[1])
  const x = Math.min(...px), y = Math.min(...py)
  const w = Math.max(...px)-x, h = Math.max(...py)-y
  const points: Point[] = []
  for (const u of [.25,.5,.75]) for (const v of [.25,.5,.75]){
    const point: Point = [x+w*u,y+h*v]
    if (pointInPolygon(point,room.poly)) points.push(point)
  }
  const center = polygonCentroid(room.poly)
  if (pointInPolygon(center,room.poly)) points.unshift(center)
  const distinct: Point[] = []
  for (const point of points) if (distinct.every(p => Math.hypot(p[0]-point[0],p[1]-point[1]) > 180)) distinct.push(point)
  return distinct.map((point,i) => ({point,center:i === 0}))
}

export function occlusionSamples(level: Level, origin: Point, elevation: number): Sample[] {
  const rooms = level.shell.rooms.filter(r => r.counted !== false && r.poly.length >= 3)
  const samples = rooms.flatMap(roomSamples)
  if (!samples.length){
    const {x,y,w,h} = level.shell.bounds
    for (const u of [.25,.5,.75]) for (const v of [.25,.5,.75]){
      samples.push({point:[x+w*u,y+h*v],center:u === .5 && v === .5})
    }
  }
  return samples.map(({point:[x,y],center}) => ({
    point:new Vector3((x-origin[0])/1000,elevation+.38,(y-origin[1])/1000), center
  }))
}

const mapMaterials = (materials: WallMaterial, fn: (m: Material) => Material): WallMaterial =>
  Array.isArray(materials) ? materials.map(fn) : fn(materials)
const eachMaterial = (materials: WallMaterial, fn: (m: Material) => void) =>
  (Array.isArray(materials) ? materials : [materials]).forEach(fn)

export class WallOcclusion {
  private blockers: Part[] = []
  private parts = new Map<string, Part[]>()
  private samples: Sample[] = []
  private current = new Map<string, number>()
  private target = new Map<string, number>()
  private ray = new Raycaster()
  private point = new Vector3()
  private hits: Intersection[] = []
  private eye = new Vector3()
  private rotation?: Quaternion
  private aspect = 0
  private nextScan = 0
  private fading = false
  private shadowsChanged = 0

  get shadowRevision(){ return this.shadowsChanged }

  setModel(groups: { root: Object3D; levelId: string; samples: Sample[] }[]) {
    this.clear()
    for (const {root,levelId,samples} of groups){
      root.updateWorldMatrix(true,true)
      root.traverse(node => {
        const mesh = node as WallMesh
        if (!mesh.isMesh || !mesh.userData.occlusionWalls?.length) return
        mesh.geometry.computeBoundingBox()
        const bounds = mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld)
        const ids = mesh.userData.occlusionWalls.map(id => levelId + ':' + id)
        const part = {mesh,ids,bounds,original:mesh.material,shadows:mesh.castShadow}
        for (const id of ids){
          const related = this.parts.get(id) ?? []
          related.push(part)
          this.parts.set(id,related)
        }
        if (!mesh.userData.occlusionJoin) this.blockers.push(part)
      })
      this.samples.push(...samples)
    }
  }

  private scan(camera: PerspectiveCamera){
    camera.updateMatrixWorld()
    const ranked: { sample: Sample; rank: number; central: boolean }[] = []
    for (const sample of this.samples){
      this.point.copy(sample.point).project(camera)
      const {x,y,z} = this.point
      if (Math.abs(x) > .92 || Math.abs(y) > .9 || z < -1 || z > 1) continue
      ranked.push({sample,rank:x*x+y*y+(sample.center ? 0 : .09),central:sample.center || (Math.abs(x)<.29 && Math.abs(y)<.32)})
    }
    ranked.sort((a,b) => a.rank-b.rank)
    const votes = new Map<string,{ count:number; central:boolean; opacity:number }>()
    for (const {sample,central} of ranked.slice(0,24)){
      this.point.subVectors(sample.point,camera.position)
      const distance = this.point.length()
      if (distance <= .06) continue
      this.ray.far = distance-.06
      this.ray.set(camera.position,this.point.multiplyScalar(1/distance))
      const blocking = new Map<string,number>()
      for (const part of this.blockers){
        if (!part.mesh.visible || !this.ray.ray.intersectBox(part.bounds,this.point) ||
            this.point.distanceToSquared(camera.position) > distance*distance) continue
        this.hits.length = 0
        this.ray.intersectObject(part.mesh,false,this.hits)
        if (!this.hits.length) continue
        const id = part.ids[0]
        blocking.set(id,Math.min(blocking.get(id) ?? Infinity,this.hits[0].distance))
      }
      const layers = [...blocking].sort((a,b) => a[1]-b[1])
      if (!layers.length) continue
      // Bound cumulative opacity so looking through several walls still reveals the room.
      const limit = 1-Math.pow(.48,1/layers.length)
      layers.forEach(([id],i) => {
        const opacity = Math.min(i === 0 ? .24 : .34,limit)
        const vote = votes.get(id) ?? {count:0,central:false,opacity:1}
        vote.count++
        vote.central ||= central
        vote.opacity = Math.min(vote.opacity,opacity)
        votes.set(id,vote)
      })
    }
    this.target = new Map([...votes].filter(([,v]) => v.central || v.count > 1).map(([id,v]) => [id,v.opacity]))
  }

  update(camera: PerspectiveCamera, dt: number, now: number){
    if (now >= this.nextScan && (
      !this.rotation || this.aspect !== camera.aspect || camera.position.distanceToSquared(this.eye) > .000025 ||
      1-Math.abs(camera.quaternion.dot(this.rotation)) > .0000005
    )){
      this.scan(camera)
      this.eye.copy(camera.position)
      this.rotation = camera.quaternion.clone()
      this.aspect = camera.aspect
      this.nextScan = now + 55
    } else if (!this.fading) return false
    this.fading = false
    const touched = new Set<Part>()
    for (const id of new Set([...this.current.keys(),...this.target.keys()])){
      const before = this.current.get(id) ?? 1, target = this.target.get(id) ?? 1
      if (before === target) continue
      let opacity = target + (before-target)*Math.exp(-dt*(target < before ? 14 : 8))
      if (Math.abs(opacity-target) < .008) opacity = target
      if (opacity !== target) this.fading = true
      if (opacity === before) continue
      if (opacity === 1) this.current.delete(id)
      else this.current.set(id,opacity)
      for (const part of this.parts.get(id) ?? []) touched.add(part)
    }
    for (const part of touched){
      const opacity = Math.min(...part.ids.map(id => this.current.get(id) ?? 1))
      if (opacity === 1){ this.restorePart(part); continue }
      part.faded ??= mapMaterials(part.original,m => {
        const fade = m.clone()
        fade.transparent = true
        fade.depthWrite = false
        return fade
      })
      eachMaterial(part.faded,m => { m.opacity = opacity })
      part.mesh.material = part.faded
      if (part.mesh.castShadow){
        part.mesh.castShadow = false
        this.shadowsChanged++
      }
    }
    return touched.size > 0
  }

  private restorePart(part: Part){
    part.mesh.material = part.original
    if (part.mesh.castShadow !== part.shadows){
      part.mesh.castShadow = part.shadows
      this.shadowsChanged++
    }
  }

  restore(){
    const changed = this.current.size > 0
    for (const id of this.current.keys()) for (const part of this.parts.get(id) ?? []) this.restorePart(part)
    this.target.clear()
    this.current.clear()
    this.rotation = undefined
    this.nextScan = 0
    this.fading = false
    return changed
  }

  clear(){
    this.restore()
    for (const part of new Set([...this.parts.values()].flat())){
      if (part.faded) eachMaterial(part.faded,m => m.dispose())
    }
    this.blockers = []
    this.parts.clear()
    this.samples = []
  }

  isFaded(mesh: Object3D): boolean {
    const material = (mesh as Mesh).material
    return !!(mesh.userData.occlusionWalls && material && (Array.isArray(material) ? material[0] : material).opacity < .65)
  }

  /** Opacity by floor and wall id, used by the desktop regression tests. */
  values(): Record<string, number> {
    return Object.fromEntries(this.current)
  }
}
