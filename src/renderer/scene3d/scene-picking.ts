import * as THREE from 'three'
import type { Furniture, Point } from '../../shared/project'
import type { GroundPoint, View3DAPI } from '../core/types'
import { recessPlacement, resolvedPlacement, surfacePlacement, topHeight, wallItemHeight, wallPlacement, type PlacementContext } from '../core/placement'
import { arcInfo, normalAt } from '../core/wall-geometry'
import { horizontalPlacement } from '../plan/furniture-drag'

export interface SceneDoor {
  pivot: THREE.Group
  a0: number
  a1: number
  cur: number
  open: boolean
}
interface StructureHit { kind: 'wall' | 'opening'; id: string }
interface PickHit {
  structure?: StructureHit
  door?: SceneDoor
  dist?: number
  room?: string
  fid?: string
  point?: THREE.Vector3
}
type PlacementMode = Parameters<View3DAPI['placementAt']>[3]
type PlacementResult = ReturnType<View3DAPI['placementAt']>
interface PickingHooks {
  active(): boolean
  orbiting(): boolean
  editable(): boolean
  showFurniture(): boolean
  placements(): PlacementContext
  elevation(): number
  origin(): Point
  isFaded(object: THREE.Object3D): boolean
}

export function visibleToPlacement(object: THREE.Object3D){
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (!o.visible) return false;
  return true;
}

export class ScenePicking {
  private ray = new THREE.Raycaster()
  private ptr = new THREE.Vector2()
  private ground0 = new THREE.Plane(new THREE.Vector3(0,1,0),0)

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly scene: THREE.Scene,
    private readonly furnG: THREE.Group,
    private readonly archUp: THREE.Group,
    private readonly archFloor: THREE.Group,
    private readonly glassMat: THREE.Material,
    private readonly hooks: PickingHooks
  ) {}

  pick(e?: Pick<MouseEvent,'clientX' | 'clientY'>): PickHit | null {
    if (!e) this.ptr.set(0, 0);
    else { const r = this.canvas.getBoundingClientRect(); this.ptr.set((e.clientX - r.left)/r.width*2 - 1, -(e.clientY - r.top)/r.height*2 + 1); }
    this.ray.setFromCamera(this.ptr, this.camera);
    const hits = this.ray.intersectObjects([...(this.hooks.showFurniture() ? [this.furnG] : []), this.archUp, this.archFloor], true);

    const editable = this.hooks.editable();
    let behind: StructureHit | null = null;
    for (const h of hits){
      let o: THREE.Object3D | null = h.object;
      if (window.desktop && !visibleToPlacement(o)) continue;
      const structure: StructureHit | null = editable ? (o.userData.openingId ? {kind:'opening',id:o.userData.openingId}
        : o.userData.mountWall ? {kind:'wall',id:o.userData.mountWall} : null) : null;
      if (window.desktop && this.hooks.isFaded(o)){ behind ||= structure; continue; }
      if (structure) return {structure};
      if (o instanceof THREE.Mesh && o.material === this.glassMat) continue;
      if (o.userData.door) return {door:o.userData.door, dist:h.distance};
      if (o.userData.room) return behind ? {structure:behind} : {room:o.userData.room};
      while (o && !o.userData.fid && o !== this.scene) o = o.parent;
      if (o?.userData.fid) return {fid:o.userData.fid, point:h.point};
      return null;                                     // 被墙体挡住
    }
    return behind ? {structure:behind} : null;
  }
  private placementRay(x: number,y: number){
    const r = this.canvas.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return false;
    this.ptr.set((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2);
    this.ray.setFromCamera(this.ptr,this.camera);
    return true;
  }

  furnitureRoot(object: THREE.Object3D){
    for (let o: THREE.Object3D | null = object; o && o !== this.furnG; o = o.parent) if (o.userData.fid) return o;
    return null;
  }

  placementAt(f: Furniture, x: number, y: number, mode: PlacementMode, grabHeight?: number, wallId?: string,
    drag?: {planeY:number;ox:number;oy:number}): PlacementResult {
    const invalid: PlacementResult = {furniture:null,error:'target'};
    if (!this.hooks.active() || !this.hooks.orbiting() || !this.placementRay(x,y)) return invalid;
    const ctx = this.hooks.placements();
    if (mode === 'ceiling' || mode === 'surface' && drag){
      const g = this.groundAt(x,y,drag?.planeY);
      if (!g) return invalid;
      return horizontalPlacement(f,ctx,[g.x-(drag?.ox ?? 0),g.y-(drag?.oy ?? 0)],mode);
    }
    const hits = this.ray.intersectObjects([this.furnG,this.archUp,this.archFloor],true);
    for (const hit of hits){
      const {object,point,face} = hit;
      if (!visibleToPlacement(object)) continue;
      const node = this.furnitureRoot(object);
      if (node?.userData.fid === f.id || node?.userData.pending) continue;
      // A ceiling seen from above is hidden by the planning camera. Actual walls
      // and glass still stop picking, including doors and window openings.
      if (object.userData.ceiling) continue;
      if (mode === 'surface' && this.hooks.isFaded(object)) continue;
      const [originX,originY] = this.hooks.origin();
      const pt: Point = [point.x*1000+originX,point.z*1000+originY];
      const height = (point.y-this.hooks.elevation())*1000;
      if (mode === 'surface' && node){
        const host = ctx.furniture.get(node.userData.fid);
        const top = host && topHeight(host);
        if (!host || top === undefined || !face) return invalid;
        const anchor = resolvedPlacement(host,ctx);
        const normal = face.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(object.matrixWorld));
        if (Math.abs(height-anchor.base-top) > 12 || normal.y < .8) return invalid;
        const placement = surfacePlacement(f,ctx,pt,host.id);
        return placement ? {furniture:{...f,placement}} : {furniture:null,error:'fit'};
      }
      if (mode === 'wall' || mode === 'recess'){
        const wall = ctx.walls.get(object.userData.mountWall);
        if (!wall || !face || (wallId && wall.id !== wallId)) return invalid;
        if (arcInfo(wall)) return {furniture:null,error:'arc'};
        const normal = face.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(object.matrixWorld));
        const [nx,ny] = normalAt(wall,0), side = normal.x*nx + normal.z*ny;
        if (Math.abs(side)<.95) return invalid;
        const mount = f.placement?.kind === 'recess' || f.placement?.kind === 'wall' ? f.placement : undefined;
        const bottom = mode === 'recess' ? mount?.bottom ?? 0
          : grabHeight === undefined ? Math.max(0,height-wallItemHeight(f)/2) : height-grabHeight;
        const place = mode === 'recess' ? recessPlacement : wallPlacement;
        const placement = place(f,ctx,wall.id,pt,side>0 ? 1 : -1,bottom);
        if (wallId && (placement?.kind === 'wall' || placement?.kind === 'recess' ? placement.side : undefined) !== mount?.side) return invalid;
        return placement ? {furniture:{...f,placement}} : {furniture:null,error:'fit'};
      }
      return invalid;
    }
    return invalid;
  }

  groundAt(x: number,y: number,planeY?: number): GroundPoint | null {
    if (!this.hooks.active()) return null;
    const r = this.canvas.getBoundingClientRect(), hit = new THREE.Vector3();
    this.ptr.set((x - r.left)/r.width*2 - 1, -(y - r.top)/r.height*2 + 1);
    this.ray.setFromCamera(this.ptr, this.camera);
    this.ground0.constant = -(planeY ?? this.hooks.elevation());
    if (!this.ray.ray.intersectPlane(this.ground0, hit) || hit.distanceTo(this.camera.position) > 60) return null;
    // 视线先碰到墙体（或飘窗台）时，落点取碰到的位置，而不是穿过墙落到看不见的墙后
    const wall = planeY === undefined && this.ray.intersectObjects([this.archUp, this.archFloor], true).find(h => (!(h.object instanceof THREE.Mesh) || h.object.material !== this.glassMat) && h.object.visible &&
      (!window.desktop || !this.hooks.isFaded(h.object)));
    if (wall && wall.distance < hit.distanceTo(this.camera.position) - .01) hit.set(wall.point.x, this.hooks.elevation(), wall.point.z);
    const px = (v: THREE.Vector3) => new THREE.Vector2(v.x*r.width/2, v.y*r.height/2), a = px(hit.clone().project(this.camera));
    const s = Math.max(a.distanceTo(px(hit.clone().add(new THREE.Vector3(1, 0, 0)).project(this.camera))),
                       a.distanceTo(px(hit.clone().add(new THREE.Vector3(0, 0, 1)).project(this.camera)))) / 1000;
    const [originX,originY] = this.hooks.origin();
    return {x:hit.x*1000 + originX, y:hit.z*1000 + originY, s};
  }
}
