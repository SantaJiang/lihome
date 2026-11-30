import * as THREE from 'three'
import type { Point, Rect, ShellDoc, WallSeg } from '../../shared/project'
import { openingGeometry, openingsByWall, pointAt as samplePoint, pointInPolygon, solidWallIntervals, wallCornerJoins, wallLength, wallSegmentOutline } from '../core/wall-geometry'
import { cutWall, type FurnitureCut } from './wall-cutouts'

type WallMaterial = THREE.Material | THREE.Material[]
type Collider = [minX: number, minZ: number, maxX: number, maxZ: number]
interface StructureMaterials {
  cap: THREE.Material
  wall: THREE.Material
  door: THREE.Material
  glass: THREE.Material
}

/** Constructs wall and slab geometry in the project's shared coordinate system. */
export class StructureGeometry {
  constructor(private readonly origin: Point) {}

  private x(x: number) { return (x - this.origin[0]) / 1000 }
  private z(y: number) { return (y - this.origin[1]) / 1000 }

  shapeOf(poly: readonly Point[], flip = false){
    const shape = new THREE.Shape();
    poly.forEach(([x,y], i) => shape[i ? 'lineTo' : 'moveTo'](this.x(x), flip ? this.z(y) : -this.z(y)));
    return shape;
  }

  private extrudeWallInterval(w: WallSeg, t0: number, t1: number, y0: number, y1: number, material: WallMaterial, target: THREE.Group, cuts: FurnitureCut[] = [], mountWall = true){
    if (t1 - t0 < 1e-5 || y1 - y0 <= .002) return;
    return this.extrudeWallOutline(wallSegmentOutline(w,t0,t1),y0,y1,material,target,mountWall ? w.id : undefined,undefined,cuts);
  }

  extrudeWallCutouts(poly: Point[], y0: number, y1: number, material: WallMaterial, target: THREE.Group, wallId: string | undefined, joiningWalls: string[] | undefined, cuts: FurnitureCut[]){
    const pieces = cuts.length && cutWall(poly,y0*1000,y1*1000,cuts);
    if (!pieces) return false;
    for (const {outline,bottom,top} of pieces){
      this.extrudeWallOutline(outline,bottom/1000,top/1000,material,target,wallId,joiningWalls);
    }
    return true;
  }

  private extrudeWallOutline(poly: Point[], y0: number, y1: number, material: WallMaterial, target: THREE.Group, wallId: string | undefined, joiningWalls: string[] | undefined, cuts: FurnitureCut[] = []): THREE.Mesh | undefined {
    if (y1-y0 <= .002) return;
    if (this.extrudeWallCutouts(poly,y0,y1,material,target,wallId,joiningWalls,cuts)) return;
    const geo = new THREE.ExtrudeGeometry(this.shapeOf(poly), { depth: y1 - y0, bevelEnabled: false });
    geo.rotateX(-Math.PI/2);
    geo.translate(0, y0, 0);
    const m = new THREE.Mesh(geo, material);
    m.castShadow = m.receiveShadow = true;
    if (wallId){
      m.userData.mountWall = wallId;
      m.userData.occlusionWalls = [wallId];
    } else if (joiningWalls){
      m.userData.occlusionWalls = joiningWalls;
      m.userData.occlusionJoin = true;
    }
    target.add(m);
    return m;
  }

  addFloorHoles(shape: THREE.Shape, roomPoly: Point[], holes: { rect: Rect }[], flip = false){
    for (const h of holes){
      const [x0, y0, x1, y1] = h.rect;
      if (!pointInPolygon([(x0 + x1) / 2, (y0 + y1) / 2], roomPoly)) continue;
      const path = new THREE.Path();
      const z0 = (flip ? 1 : -1)*this.z(y0), z1 = (flip ? 1 : -1)*this.z(y1);
      path.moveTo(this.x(x1), z0);
      path.lineTo(this.x(x0), z0);
      path.lineTo(this.x(x0), z1);
      path.lineTo(this.x(x1), z1);
      path.closePath();
      shape.holes.push(path);
    }
  }

  buildCustom(shell: ShellDoc, target: THREE.Group, cut: number, cuts: FurnitureCut[],
    { cap, wall, door, glass }: StructureMaterials, colliders?: Collider[]) {
    const wallMats = [cap, wall];
    const openings = openingsByWall(shell.openings);
    for (const w of shell.walls){
      const top = Math.min(w.height / 1000, cut);
      const ops = openings.get(w.id) ?? [];
      for (const [t0,t1] of solidWallIntervals(w,ops)) this.extrudeWallInterval(w,t0,t1,0,top,wallMats,target,cuts);
      for (const o of ops){
        const g = openingGeometry(w, o);
        const head = o.kind === 'passage' && o.fullHeight ? top : Math.min((o.head ?? 2100) / 1000, top);
        const sill = Math.min((o.sill ?? 0) / 1000, head);
        if (top > head + .002) this.extrudeWallInterval(w, g.t0, g.t1, head, top, wallMats, target,cuts);
        const thin = { ...w, thickness: 24 };
        let panel;
        if (o.kind === 'window'){
          if (sill > .002) this.extrudeWallInterval(w, g.t0, g.t1, 0, sill, wallMats, target,cuts);
          panel = this.extrudeWallInterval(thin,g.t0,g.t1,sill,head,glass,target,[],false);
        } else if (o.kind === 'slide'){
          panel = this.extrudeWallInterval(thin,g.t0,g.t1,0,head,glass,target,[],false);
        } else if (o.kind === 'door' && o.leaf !== false){
          panel = this.extrudeWallInterval(thin,g.t0,g.t1,0,head,door,target);
        }
        if (panel) panel.userData.openingId = o.id;
      }
      if (colliders){
        const pad = Math.max(.12, w.thickness / 1000 / 2);
        for (const [start,end] of solidWallIntervals(w,ops.filter(o => o.kind === 'passage' && o.fullHeight))){
          const n = Math.max(1,Math.ceil((end-start)*wallLength(w)/180));
          let a = samplePoint(w,start);
          for (let i=1;i<=n;i++){
            const b = samplePoint(w,start+(end-start)*i/n);
            colliders.push([Math.min(this.x(a[0]),this.x(b[0]))-pad, Math.min(this.z(a[1]),this.z(b[1]))-pad,
              Math.max(this.x(a[0]),this.x(b[0]))+pad, Math.max(this.z(a[1]),this.z(b[1]))+pad]);
            a = b;
          }
        }
      }
    }
    for (const {walls,outline} of wallCornerJoins(shell.walls)){
      const top = Math.min(cut,walls[0].height/1000,walls[1].height/1000);
      this.extrudeWallOutline(outline,0,top,wallMats,target,undefined,walls.map(w => w.id),cuts);
    }
  }
}
