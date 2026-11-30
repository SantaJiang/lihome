import type { Point, Rect, ShellDoc, WallKind } from '../../shared/project'
import type { Door, Slide, Wall } from '../core/types'
import { normalAt, openingGeometry, openingsByWall, pointAt, solidWallIntervals, wallCornerJoins, wallSegmentOutline } from '../core/wall-geometry'

export const ptsAttr = (points: Point[]): string => points.map(([x,y]) => `${x},${y}`).join(' ')

function wallFill(kind: WallKind, bearing: boolean): string {
  return kind==='b' ? (bearing ? '#b8412c' : '#26241f') : kind==='low' ? '#e9e3d8' : kind==='e' ? '#8f897d' : '#a7a195';
}

export function customWallsSVG(shell: ShellDoc, bearing: boolean){
  let s = '';
  const openings = openingsByWall(shell.openings);
  for (const w of shell.walls){
    for (const [t0, t1] of solidWallIntervals(w, openings.get(w.id))){
      if (t1 - t0 < 1e-5) continue;
      const poly = wallSegmentOutline(w, t0, t1);
      const ex = w.kind==='low' ? 'stroke="#8f897d" stroke-width="1" vector-effect="non-scaling-stroke"' : '';
      s += `<polygon class="wall" data-wall="${w.id}" points="${ptsAttr(poly)}" fill="${wallFill(w.kind,bearing)}" ${ex}/>`;
    }
  }
  for (const {walls,outline} of wallCornerJoins(shell.walls)){
    const wall = walls[0].height <= walls[1].height ? walls[0] : walls[1];
    s += `<polygon class="wall wall-join" data-wall="${wall.id}" points="${ptsAttr(outline)}" fill="${wallFill(wall.kind,bearing)}"/>`;
  }
  return s;
}

export function legacyWallsSVG(walls: Wall[], ids: string[], demolished: string[], bearing: boolean){
  const removed = new Set(demolished);
  return walls.map((w,i) => {
    const [x0,y0,x1,y1,k] = w, id = ids[i] ?? 'w'+i, dem = removed.has(id);
    let fill = wallFill(k,bearing);
    let ex = k==='low' ? 'stroke="#8f897d" stroke-width="1" vector-effect="non-scaling-stroke"' : '';
    if (dem){ fill = 'rgba(198,91,58,.12)'; ex = 'stroke="#c65b3a" stroke-width="1.2" stroke-dasharray="5 3" vector-effect="non-scaling-stroke"'; }
    return `<rect class="wall" data-wall="${id}" x="${x0}" y="${y0}" width="${x1-x0}" height="${y1-y0}" fill="${fill}" ${ex}/>`;
  }).join('');
}

export function customOpeningsSVG(shell: ShellDoc, entryLabel: string){
  const walls = new Map<string, ShellDoc['walls'][number]>();
  for (const wall of shell.walls) if (!walls.has(wall.id)) walls.set(wall.id,wall);
  let s = '';
  const WS = 'stroke="#4f7394" stroke-width="1" vector-effect="non-scaling-stroke"';
  const DS = 'stroke="#3d3a34" stroke-width="1" vector-effect="non-scaling-stroke"';
  for (const o of shell.openings){
    const w = walls.get(o.wallId);
    if (!w) continue;
    const g = openingGeometry(w, o);
    const band = wallSegmentOutline(w, g.t0, g.t1);
    const id = o.id;
    // Enlarged transparent hit target so thin window/door bands are easy to click.
    const hit = `<polygon points="${ptsAttr(band)}" fill="none" stroke="transparent" stroke-width="18" pointer-events="all" vector-effect="non-scaling-stroke"/>`;
    if (o.kind === 'window'){
      s += `<g data-opening="${id}">${hit}<polygon points="${ptsAttr(band)}" fill="#f7fbfd" ${WS}/>`;
      for (const k of [1/3, 2/3]){
        const p = pointAt(w, g.t0 + (g.t1 - g.t0) * k), n = normalAt(w, k);
        const h = w.thickness / 2;
        s += `<line x1="${p[0]-n[0]*h}" y1="${p[1]-n[1]*h}" x2="${p[0]+n[0]*h}" y2="${p[1]+n[1]*h}" ${WS}/>`;
      }
      s += `</g>`;
      continue;
    }
    if (o.kind === 'passage'){
      s += `<g data-opening="${id}">${hit}<polygon points="${ptsAttr(band)}" fill="none" stroke="${o.fullHeight ? '#4f8394' : '#b9b0a0'}" stroke-width="1" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/></g>`;
      continue;
    }
    if (o.kind === 'slide'){
      s += `<g data-opening="${id}">${hit}<polygon points="${ptsAttr(band)}" fill="#fff" ${DS}/>`;
      const p0 = pointAt(w, g.t0), p1 = pointAt(w, g.t1), n = g.normal;
      const mid = [(p0[0]+p1[0])/2, (p0[1]+p1[1])/2];
      const t = g.tangent;
      const h = w.thickness / 2;
      s += `<line x1="${mid[0]-t[0]*o.width*.27+n[0]*h}" y1="${mid[1]-t[1]*o.width*.27+n[1]*h}" x2="${mid[0]+t[0]*o.width*.23+n[0]*h}" y2="${mid[1]+t[1]*o.width*.23+n[1]*h}" ${DS}/>`;
      s += `<line x1="${mid[0]+t[0]*o.width*.27-n[0]*h}" y1="${mid[1]+t[1]*o.width*.27-n[1]*h}" x2="${mid[0]-t[0]*o.width*.23-n[0]*h}" y2="${mid[1]-t[1]*o.width*.23-n[1]*h}" ${DS}/>`;
      s += `</g>`;
      continue;
    }
    // door
    const hingeT = o.hinge === 'end' ? g.t1 : g.t0;
    const hinge = pointAt(w, hingeT), other = pointAt(w, hingeT === g.t0 ? g.t1 : g.t0);
    const swing = o.swing ?? 1;
    const n = normalAt(w, g.mid);
    const open = [hinge[0] + n[0] * o.width * swing, hinge[1] + n[1] * o.width * swing];
    const col = o.entry ? '#b5653a' : '#3d3a34';
    s += `<g data-opening="${id}">${hit}<polygon points="${ptsAttr(band)}" fill="#fff" stroke="${col}" stroke-width="${o.entry?1.8:1}" vector-effect="non-scaling-stroke"/>`;
    if (o.leaf !== false){
      s += `<line x1="${hinge[0]}" y1="${hinge[1]}" x2="${open[0]}" y2="${open[1]}" stroke="${col}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
      s += `<path d="M${other[0]} ${other[1]}A${o.width} ${o.width} 0 0 ${swing>0?1:0} ${open[0]} ${open[1]}" fill="none" ${DS} stroke-dasharray="5 3" opacity=".7"/>`;
    } else {
      const h = w.thickness / 2;
      const p0 = pointAt(w, g.t0), p1 = pointAt(w, g.t1);
      s += `<line x1="${p0[0]+n[0]*h}" y1="${p0[1]+n[1]*h}" x2="${p0[0]-n[0]*h}" y2="${p0[1]-n[1]*h}" ${DS} opacity=".45"/>`;
      s += `<line x1="${p1[0]+n[0]*h}" y1="${p1[1]+n[1]*h}" x2="${p1[0]-n[0]*h}" y2="${p1[1]-n[1]*h}" ${DS} opacity=".45"/>`;
    }
    s += `</g>`;
  }
  const entry = shell.openings.find(o => o.entry);
  if (entry){
    const w = walls.get(entry.wallId);
    if (w){
      const g = openingGeometry(w, entry);
      const p = pointAt(w, g.mid), n = normalAt(w, g.mid);
      const x = p[0] + n[0] * (w.thickness / 2 + 250), y = p[1] + n[1] * (w.thickness / 2 + 250);
      s += `<text x="${x}" y="${y}" font-size="200" text-anchor="middle" fill="#b5653a">${entryLabel}</text>`;
    }
  }
  return s;
}

export function legacyOpeningsSVG(windows: Rect[], doors: Door[], slides: Slide[], entryLabel: string){
  const WS = 'stroke="#4f7394" stroke-width="1" vector-effect="non-scaling-stroke"';
  let s = '';
  windows.forEach(([x0,y0,x1,y1]) => {
    const w = x1-x0, h = y1-y0;
    s += `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#f7fbfd" ${WS}/>`;
    if (w >= h) [1/3,2/3].forEach(t => s += `<line x1="${x0}" y1="${y0+h*t}" x2="${x1}" y2="${y0+h*t}" ${WS}/>`);
    else [1/3,2/3].forEach(t => s += `<line x1="${x0+w*t}" y1="${y0}" x2="${x0+w*t}" y2="${y1}" ${WS}/>`);
  });
  const DS = 'stroke="#3d3a34" stroke-width="1" vector-effect="non-scaling-stroke"';
  doors.forEach(d => {
    const [hx,hy] = d.h, L = d.len, T = 40;
    const ox = hx + d.o[0]*L, oy = hy + d.o[1]*L, cx = hx + d.c[0]*L, cy = hy + d.c[1]*L;
    const sweep = d.o[0]*d.c[1] - d.o[1]*d.c[0] > 0 ? 1 : 0;
    const col = d.entry ? '#b5653a' : '#3d3a34';
    s += `<polygon points="${hx},${hy} ${ox},${oy} ${ox+d.c[0]*T},${oy+d.c[1]*T} ${hx+d.c[0]*T},${hy+d.c[1]*T}" fill="#fff" stroke="${col}" stroke-width="${d.entry?1.8:1}" vector-effect="non-scaling-stroke"/>`;
    s += `<path d="M${ox} ${oy}A${L} ${L} 0 0 ${sweep} ${cx} ${cy}" fill="none" ${DS} stroke-dasharray="5 3" opacity=".7"/>`;
  });
  slides.forEach(({rect:[x0,y0,x1,y1],v}) => {
    if (v){ const L = y1-y0, m = (x0+x1)/2; s += `<rect x="${m-45}" y="${y0}" width="40" height="${L*.55}" fill="#fff" ${DS}/><rect x="${m+5}" y="${y1-L*.55}" width="40" height="${L*.55}" fill="#fff" ${DS}/>`; }
    else { const L = x1-x0, m = (y0+y1)/2; s += `<rect x="${x0}" y="${m-45}" width="${L*.55}" height="40" fill="#fff" ${DS}/><rect x="${x1-L*.55}" y="${m+5}" width="${L*.55}" height="40" fill="#fff" ${DS}/>`; }
  });
  // 入户标识
  s += `<path d="M3350 8755H4350M4150 8600L4400 8755L4150 8910" fill="none" stroke="#b5653a" stroke-width="2" vector-effect="non-scaling-stroke"/>
        <text x="3380" y="8600" font-size="200" fill="#b5653a">${entryLabel}</text>`;
  return s;
}

export function legacyDimensionsSVG(){
  const DC = '#7d7160', LS = `stroke="${DC}" stroke-width="1" vector-effect="non-scaling-stroke"`, TK = `stroke="${DC}" stroke-width="2" vector-effect="non-scaling-stroke"`;
  const txt = (x: number, y: number, v: number, rot = false) => `<text x="${x}" y="${y}" font-size="${v<400?140:200}" text-anchor="middle" fill="${DC}" ${rot?`transform="rotate(-90 ${x} ${y})"`:''}>${v}</text>`;
  const chain = (horiz: boolean, at: number, start: number, segs: number[]) => {
    const pts = [start]; segs.forEach(v => pts.push(pts[pts.length-1]+v));
    let s = horiz ? `<line x1="${pts[0]}" y1="${at}" x2="${pts.at(-1)}" y2="${at}" ${LS}/>` : `<line x1="${at}" y1="${pts[0]}" x2="${at}" y2="${pts.at(-1)}" ${LS}/>`;
    pts.forEach(p => s += horiz
      ? `<line x1="${p}" y1="${at-170}" x2="${p}" y2="${at+170}" ${LS}/><line x1="${p-80}" y1="${at+80}" x2="${p+80}" y2="${at-80}" ${TK}/>`
      : `<line x1="${at-170}" y1="${p}" x2="${at+170}" y2="${p}" ${LS}/><line x1="${at-80}" y1="${p+80}" x2="${at+80}" y2="${p-80}" ${TK}/>`);
    segs.forEach((v,i) => { const mid = (pts[i]+pts[i+1])/2; s += horiz ? txt(mid, at-70, v) : txt(at-70, mid, v, true); });
    return s;
  };
  return chain(true,-750,0,[1580,240,2760,240,1540,240,3670]) + chain(true,-1250,0,[10270]) +
    chain(true,11350,0,[2180,240,2160,240,5450,240,1340]) + chain(true,11850,0,[11850]) +
    chain(false,-800,0,[3370,1580,240,2770,240,2360]) + chain(false,-1300,0,[10560]) +
    chain(false,12750,0,[3370,240,2760,240,3950]) + chain(false,13250,0,[10560]);
}
