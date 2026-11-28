import { WALLS, WALL_IDS, WINS } from './data'
import { state, ui, view } from './state'
import type { Furniture, MeasurePoint, Rect } from './types'

/* ======================= 几何工具 ======================= */
export const area = (poly: [number, number][]): number =>
  Math.abs(poly.reduce((a, p, i) => { const q = poly[(i+1)%poly.length]; return a + p[0]*q[1] - q[0]*p[1]; }, 0)) / 2 / 1e6;
export const perim = (poly: [number, number][]): number =>
  poly.reduce((a, p, i) => { const q = poly[(i+1)%poly.length]; return a + Math.hypot(q[0]-p[0], q[1]-p[1]); }, 0) / 1000;
export const bbox = (poly: [number, number][]): [number, number, number, number] => {
  const xs = poly.map(p=>p[0]), ys = poly.map(p=>p[1]);
  return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
};
export function aabb(f: Furniture){ const a = f.rot*Math.PI/180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return {hw:f.w/2*c + f.d/2*s, hh:f.w/2*s + f.d/2*c}; }
export const fmt = (n: number, d=2): string => n.toFixed(d);
export const norm = (a: number): number => ((Math.round(a) % 360) + 360) % 360;
export function snapRects(): Rect[] {
  return WALLS.filter((w,i) => !state.demolished.includes(WALL_IDS[i] ?? 'w'+i))
    .map(w => [w[0], w[1], w[2], w[3]] as Rect)
    .concat(WINS);
}

/* ======================= 颜色 / 材质图案 ======================= */
export function hex2rgb(h: string): [number, number, number] { h = h.replace('#',''); if (h.length===3) h = h.split('').map(c=>c+c).join(''); const n = parseInt(h,16); return [(n>>16)&255,(n>>8)&255,n&255]; }
export function shade(h: string, k: number): string { const f = (v: number) => Math.max(0,Math.min(255,Math.round(k>1 ? v+(255-v)*(k-1)*2 : v*k))); return '#'+hex2rgb(h).map(v=>f(v).toString(16).padStart(2,'0')).join(''); }

/* ======================= 吸附 ======================= */
export const grid = (): number => 10;
export function snapMove(f: Furniture, cx: number, cy: number, free = false): [number, number]{
  const desktop = typeof window !== 'undefined' && !!window.desktop;
  const step = desktop ? 1 : grid();
  let nx = Math.round(cx/step)*step, ny = Math.round(cy/step)*step;
  if (free || !ui.layers.wallSnap) return [nx, ny];
  const {hw, hh} = aabb(f), tol = desktop ? Math.min(120,7/view.s) : 10/view.s;
  let bx = tol, by = tol;
  const apply = (r: Rect) => {
    if (!(r[3] < cy-hh-tol || r[1] > cy+hh+tol)) for (const ex of [r[0], r[2]]) for (const c of [ex+hw, ex-hw]) if (Math.abs(c-cx) < bx){ bx = Math.abs(c-cx); nx = c; }
    if (!(r[2] < cx-hw-tol || r[0] > cx+hw+tol)) for (const ey of [r[1], r[3]]) for (const c of [ey+hh, ey-hh]) if (Math.abs(c-cy) < by){ by = Math.abs(c-cy); ny = c; }
  };
  for (const r of snapRects()) apply(r);
  // Desktop-only: furniture also snaps to neighbouring furniture (tables/chairs, beds/nightstands).
  // Gated so the Web/parity build keeps the original wall+grid behaviour.
  if (desktop){
    for (const o of state.furniture){
      if (o.id === f.id) continue;
      const b = aabb(o);
      apply([o.cx-b.hw, o.cy-b.hh, o.cx+b.hw, o.cy+b.hh]);
      if (Math.abs(o.cx-cx) < bx && Math.abs(o.cy-cy) <= hh+b.hh+tol){ bx = Math.abs(o.cx-cx); nx = o.cx; }
      if (Math.abs(o.cy-cy) < by && Math.abs(o.cx-cx) <= hw+b.hw+tol){ by = Math.abs(o.cy-cy); ny = o.cy; }
    }
  }
  return [nx, ny];
}
export function snapPoint(p: MeasurePoint, shift?: boolean): MeasurePoint{
  let x = Math.round(p.x/10)*10, y = Math.round(p.y/10)*10;
  const tol = 8/view.s; let bx = tol, by = tol;
  for (const r of snapRects()){
    for (const ex of [r[0], r[2]]) if (Math.abs(ex-p.x) < bx){ bx = Math.abs(ex-p.x); x = ex; }
    for (const ey of [r[1], r[3]]) if (Math.abs(ey-p.y) < by){ by = Math.abs(ey-p.y); y = ey; }
  }
  if (shift && ui.mA){ if (Math.abs(x-ui.mA.x) > Math.abs(y-ui.mA.y)) y = ui.mA.y; else x = ui.mA.x; }
  return {x, y};
}
// 新放下的家具若压在墙 / 窗上，沿穿透较浅的方向推出来，刚好贴墙
export function pushOut(f: Furniture){
  for (let n = 0; n < 4; n++){
    let moved = false;
    for (const r of snapRects()){
      const {hw, hh} = aabb(f), ox = Math.min(f.cx+hw, r[2]) - Math.max(f.cx-hw, r[0]), oy = Math.min(f.cy+hh, r[3]) - Math.max(f.cy-hh, r[1]);
      if (ox <= 0 || oy <= 0) continue;
      if (ox < oy) f.cx = f.cx < (r[0]+r[2])/2 ? r[0]-hw : r[2]+hw;
      else f.cy = f.cy < (r[1]+r[3])/2 ? r[1]-hh : r[3]+hh;
      moved = true;
    }
    if (!moved) return;
  }
}
