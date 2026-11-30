// @ts-nocheck -- mechanically ported from reference/index.html (parity is enforced by tests)
import { WALLS, WALL_IDS, WINS, DOORS, SLIDES, ROOMS, MATS, LIB, ARCH_LIB as LEGACY_ARCH_LIB, F, R, uid } from '../core/data'
import { defaultState, fixState } from '../core/defaults'
import { state, ui, view, undoStack, redoStack, snap, snapProject, commit, mutate, undo as undoState, redo as redoState, getF, replaceState, currentPlacements, syncPlacements } from '../core/state'
import { canRecess, canUseSurface, canUseWall, ceilingFits, ceilingItemHeight, defaultFurnitureHeight, footprint, furnitureHeight, placementHeightFits, reanchorDemoMounts, recessPlacement, requiresPlacement, resolvedPlacement, surfaceTarget, usesCeiling, usesWorktopHeight, wallPlacement } from '../core/placement'
import { area, perim, bbox, aabb, fmt, norm, snapMove, snapPoint, snapRects, pushOut } from '../core/geometry'
import { COARSE, TAP, PX_MM, BOUNDS, narrow } from '../core/env'
import { applyLevel, convertLegacyShell, getLevel, getProject, setProjectDoc } from '../core/shell'
import { addLevel, effectiveFloorHoles, recomputeElevations, recomputeWorldOrigin, removeLevel } from '../core/levels'
import { autoDims } from '../core/dims'
import { rebuildRoomOutlines, roomBounds } from '../core/rooms'
import {
  addFloorHole,
  addWall,
  bindWallEnds,
  detachWallEnd,
  moveJoint,
  moveOpeningTo,
  openingFromDrag,
  placeOpening,
  removeOpening,
  removeWall,
  setOpeningProps,
  setOpeningEndDistance,
  setOpeningWidth,
  setWallHeight,
  setWallKind,
  setWallLength,
  setWallProps,
  wallAtPoint,
  wallEndpointsFit
} from '../core/shell-edit'
import {
  arcInfo,
  normalAt,
  openingEndDistances,
  openingGeometry,
  pointAt,
  projectToWall,
  wallLength,
  wallOutline,
  wallEnds,
  wallJointEnds,
  wallSegmentOutline,
  wallCornerJoins
} from '../core/wall-geometry'
import { DEFAULT_STOREY_HEIGHT, type Point, type ProjectDoc, type ShellDoc, type WallEnd, type WallSeg } from '../../shared/project'
import type { LibItem, Tool } from '../core/types'
import { $, svg } from './dom'
import { installEditorChrome } from './editor-chrome'
import { clearanceSVG } from './clearance'
import { beginResize, resizeOutline } from '../core/resize-snap'
import { wallDistancesSVG } from './wall-distances'
import { canEditWallDistance, furnitureWallDistances, moveByMountClearance, moveByWallDistance, mountClearances, outlineWallDistances, placedWallDistances, wallAxisLabel, wallDirections } from '../core/wall-distances'
import type { MountAxis, MountClearances, WallDirection, WallDistance } from '../core/wall-distances'
import { wallStartsSVG } from './wall-starts'
import { furnSVG } from './icons'
import { architectureObjects as legacyArchitectureObjects, stairTypes } from '../core/catalog'
import { ARCHITECTURE_CATEGORIES } from '../../shared/assets'
import { architectureCards, assetRecords, catalogCards, desktopArchitecture, desktopArchitectureObjects, desktopCategories, iconFor, templateRef } from '../core/asset-library'
import { assetContextMenu, assetToolbar, bindAssetToolbar } from './asset-ui'
import { allApplianceTypes } from '../core/appliances'
import { showLibraryPreviews } from './library-previews'
import { buildDefs } from './defs'
import { tr, nm, nameInEnglish, toTraditional, applyStaticLang, setLangCode, LANG } from '../core/i18n'
import { esc } from '../core/html'
import { effects } from '../core/effects'
import { toolUse } from '../core/tool-use'
import { transformProject, usesLegacyShell, type PlanTransform } from '../core/plan-transform'

/* ======================= 渲染 ======================= */
const NOLABEL = ['plant','floorlamp','sidetable','barstool','beanbag','column'];
const CATALOG = window.desktop ? desktopCategories : LIB;
const ARCH_LIB = window.desktop ? desktopArchitecture : LEGACY_ARCH_LIB;
const architectureObjects = window.desktop ? desktopArchitectureObjects : legacyArchitectureObjects;
function activeObjectName(f){
  const item = f.assetRef && assetRecords.get(f.assetRef)?.item;
  return item && item.zh === f.name ? tr(item.zh,item.en) : nm(f.name);
}
const cardName = (it: LibItem) => {
  const item = catalogCards.get(it)?.item;
  return item ? tr(item.zh,item.en) : nm(it[1]);
};
let libTab: 'arch' | 'furn' = 'furn';
const libQueries = { arch:'', furn:'' };
let furnitureGroup = '';

function archSVG(key: string): string {
  const S = 'stroke="#3d3a34" stroke-width="2" fill="none" vector-effect="non-scaling-stroke"';
  const preset = architectureCards.get(key)?.item;
  const drawing = preset?.kind === 'wall' ? ({e:'wall-ext',b:'wall-bearing',n:'wall-partition',low:'wall-low'})[preset.wall.kind]
    : preset?.kind === 'opening' ? preset.opening.kind === 'door' ? preset.opening.leaf === false ? 'doorway' : 'door'
      : preset.opening.kind === 'passage' ? 'arch' : preset.opening.kind
    : preset?.kind === 'room' || preset?.kind === 'hole' ? preset.kind : key;
  switch (drawing){
    case 'wall-ext': return `<rect x="10" y="30" width="80" height="20" fill="#8f897d" ${S}/><line x1="10" y1="34" x2="90" y2="34" ${S}/><line x1="10" y1="46" x2="90" y2="46" ${S}/>`;
    case 'wall-bearing': return `<rect x="10" y="30" width="80" height="20" fill="#26241f" ${S}/>`;
    case 'wall-partition': return `<rect x="10" y="35" width="80" height="10" fill="#a7a195" ${S}/>`;
    case 'wall-low': return `<rect x="10" y="44" width="80" height="10" fill="#e9e3d8" ${S}/><line x1="10" y1="40" x2="90" y2="40" stroke="#8f897d" stroke-width="1.5" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>`;
    case 'room': return `<path d="M14 14H70M80 14H86V66H14V14Z" ${S}/><path d="M70 14a10 10 0 0 1 10 10" ${S} stroke-dasharray="4 3"/>`;
    case 'door': return `<path d="M20 62V22H48M52 22H80V62" ${S}/><line x1="20" y1="62" x2="48" y2="22" ${S}/><path d="M48 22a26 26 0 0 1 32 32" ${S} stroke-dasharray="4 3"/>`;
    case 'doorway': return `<path d="M12 66V14H38M62 14H88V66" ${S}/><path d="M38 14H62M38 66H62" ${S} stroke-dasharray="4 3"/><line x1="50" y1="14" x2="50" y2="66" ${S} opacity=".25"/>`;
    case 'frenchwindow': case 'clerestory': case 'ribbonwindow': case 'window': return `<rect x="14" y="32" width="72" height="16" fill="#f7fbfd" ${S}/><line x1="14" y1="40" x2="86" y2="40" ${S}/>`;
    case 'slide': return `<rect x="14" y="32" width="42" height="16" fill="#fff" ${S}/><rect x="44" y="32" width="42" height="16" fill="#fff" ${S}/>`;
    case 'arch': return `<path d="M16 66V40a34 34 0 0 1 68 0v26" ${S}/><path d="M28 66V40a22 22 0 0 1 44 0v26" ${S} stroke-dasharray="3 3"/>`;
    case 'stairs': return `<path d="M14 64h14V52h14V40h14V28h14V16h16" ${S}/><line x1="14" y1="64" x2="86" y2="16" ${S} opacity=".35"/>`;
    case 'column': return `<rect x="36" y="18" width="28" height="44" fill="#d9c3a3" ${S}/><line x1="36" y1="10" x2="64" y2="10" ${S}/><line x1="36" y1="70" x2="64" y2="70" ${S}/><line x1="50" y1="18" x2="50" y2="62" ${S} opacity=".4"/>`;
    case 'hole': return `<rect x="18" y="18" width="64" height="44" fill="rgba(181,101,58,.08)" stroke="#b5653a" stroke-width="2" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"/><line x1="18" y1="62" x2="82" y2="18" stroke="#b5653a" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
    default: {
      const it = architectureObjects.get(key);
      return it ? `<svg x="8" y="6" width="84" height="68" viewBox="${-it[2]/2} ${-it[3]/2} ${it[2]} ${it[3]}">${assetCardSvg(it)}</svg>` : '';
    }
  }
}
const shellNow = (): ShellDoc => getLevel().shell
const isLegacyShell = (): boolean => { const s = shellNow(); return s.template === 'demo' && !s.edited }
const ptsAttr = (p: [number, number][]): string => p.map(q => `${q[0]},${q[1]}`).join(' ')
function renderRooms(){
  let s = '';
  ROOMS.forEach(r => s += `<polygon class="room" data-room="${r.id}" points="${r.poly.map(p=>p.join(',')).join(' ')}" fill="url(#m-${(state.rooms[r.id]?.mat) ?? r.mat})"/>`);
  if (!isLegacyShell()){
    for (const h of effectiveFloorHoles(getProject(), getLevel().id)){
      const [x0, y0, x1, y1] = h.rect;
      s += `<rect x="${x0}" y="${y0}" width="${x1-x0}" height="${y1-y0}" fill="rgba(181,101,58,.06)" stroke="#b5653a" stroke-width="1" stroke-dasharray="6 4" vector-effect="non-scaling-stroke" pointer-events="none"/>`;
    }
  }
  if (isLegacyShell()){
    const sill = ([a,b,c,d]) => `<rect x="${a}" y="${b}" width="${c-a}" height="${d-b}" fill="#e2dacb" stroke="#b9b0a0" stroke-width="1" vector-effect="non-scaling-stroke" pointer-events="none"/>`;
    DOORS.forEach(d => s += sill(d.rect)); SLIDES.forEach(d => s += sill(d.rect));
  }
  $('#gRooms').innerHTML = s;
}

let showClearance = false;
let planPlacementPreview = null;

function planFurniture(f, ctx){
  if (!ctx) return f;
  const pose = resolvedPlacement(f,ctx), [w,d] = footprint(f,pose.kind);
  return {...f,...pose,w,d};
}

function renderFurn(){
  const g = $('#gFurn');
  let embedded = $('#gEmbedded');
  if (window.desktop && !embedded){
    embedded = document.createElementNS('http://www.w3.org/2000/svg','g');
    embedded.id = 'gEmbedded';
    $('#gWalls').after(embedded);
  }
  embedded?.setAttribute('display', ui.layers.furn ? 'inline' : 'none');
  g.setAttribute('display', ui.layers.furn ? 'inline' : 'none');
  const ctx = window.desktop ? currentPlacements() : null;
  const list = drag?.copyItem && !drag.targetMode ? [...state.furniture,drag.copyItem] : state.furniture;
  const items = ctx ? list.map(f => planFurniture(f,ctx)).sort((a,b) => a.base-b.base) : list;
  if (ctx){
    const layer = $('#gClearance');
    if (layer) layer.innerHTML = showClearance && ui.layers.furn ? items.filter(f => f.kind === 'floor').map(clearanceSVG).join('') : '';
  }
  const itemMarkup = f => {
    const fs = Math.max(80, Math.min(170, Math.min(f.w,f.d)*.2));
    const label = Math.min(f.w,f.d) >= 380 && !NOLABEL.includes(f.type)
      ? `<text transform="rotate(${-f.rot})" font-size="${fs}" text-anchor="middle" dominant-baseline="central" fill="#4a443c" opacity=".8" pointer-events="none">${esc(activeObjectName(f))}</text>` : '';
    const pending = f.kind === 'pending';
    const icon = pending ? `<rect x="${-f.w/2}" y="${-f.d/2}" width="${f.w}" height="${f.d}" fill="#b5653a" fill-opacity=".15" stroke="#b5653a" stroke-dasharray="5 3" vector-effect="non-scaling-stroke"/>`
      : furnSVG(iconFor(f.type,f.assetRef),f.w,f.d,f.color);
    const shape = f.mirrored ? `<g transform="scale(-1 1)">${icon}</g>` : icon;
    return `<g class="furn" data-fid="${f.id}"${ctx ? ` data-placement="${f.kind}"` : ''} transform="translate(${f.cx} ${f.cy}) rotate(${f.rot})">${shape}${label}</g>`;
  };
  g.innerHTML = items.filter(f => f.kind !== 'recess').map(itemMarkup).join('');
  if (embedded) embedded.innerHTML = items.filter(f => f.kind === 'recess').map(itemMarkup).join('');
  if (ctx && planPlacementPreview){
    const f = planFurniture(planPlacementPreview,ctx);
    (f.kind === 'recess' ? embedded : g).insertAdjacentHTML('beforeend',`<g pointer-events="none" opacity=".56" transform="translate(${f.cx} ${f.cy}) rotate(${f.rot})${f.mirrored ? ' scale(-1 1)' : ''}">${furnSVG(iconFor(f.type,f.assetRef),f.w,f.d,f.color)}</g>`);
  }
}

function wallFill(kind: string): string {
  return kind==='b' ? (ui.layers.bearing ? '#b8412c' : '#26241f') : kind==='low' ? '#e9e3d8' : kind==='e' ? '#8f897d' : '#a7a195';
}

function solidIntervals(w: WallSeg, ops: { t: number; width: number }[]): [number, number][] {
  const len = Math.max(1, wallLength(w));
  const ranges = ops.map(o => {
    const half = o.width / 2 / len;
    return [Math.max(0, o.t - half), Math.min(1, o.t + half)] as [number, number];
  }).sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  let cur = 0;
  for (const [a, b] of ranges){
    if (a > cur + 1e-5) out.push([cur, a]);
    cur = Math.max(cur, b);
  }
  if (cur < 1 - 1e-5) out.push([cur, 1]);
  return out;
}

function renderCustomWalls(){
  const shell = shellNow();
  let s = '';
  for (const w of shell.walls){
    const ops = shell.openings.filter(o => o.wallId === w.id);
    for (const [t0, t1] of solidIntervals(w, ops)){
      if (t1 - t0 < 1e-5) continue;
      const poly = wallSegmentOutline(w, t0, t1);
      const ex = w.kind==='low' ? 'stroke="#8f897d" stroke-width="1" vector-effect="non-scaling-stroke"' : '';
      s += `<polygon class="wall" data-wall="${w.id}" points="${ptsAttr(poly)}" fill="${wallFill(w.kind)}" ${ex}/>`;
    }
  }
  for (const {walls,outline} of wallCornerJoins(shell.walls)){
    const wall = walls[0].height <= walls[1].height ? walls[0] : walls[1];
    s += `<polygon class="wall wall-join" data-wall="${wall.id}" points="${ptsAttr(outline)}" fill="${wallFill(wall.kind)}"/>`;
  }
  $('#gWalls').innerHTML = s;
}

export function wallDistanceOutlines(excluding?: string, shell = shellNow()): Point[][] {
  if (shell.template === 'demo' && !shell.edited) return [...snapRects(), ...DOORS.map(o => o.rect), ...SLIDES.map(o => o.rect)].map(r => R(...r));
  const passages = new Map();
  for (const opening of shell.openings){
    if (opening.kind !== 'passage') continue;
    const list = passages.get(opening.wallId) ?? [];
    list.push(opening);
    passages.set(opening.wallId,list);
  }
  return shell.walls.flatMap(w => {
    if (w.id === excluding) return [];
    return passages.has(w.id)
      ? solidIntervals(w,passages.get(w.id)).map(([t0,t1]) => wallSegmentOutline(w,t0,t1))
      : [wallOutline(w)];
  });
}

function openingGuideDistances(wall: WallSeg, start: number, end: number, shell: ShellDoc): WallDistance[] {
  const center = pointAt(wall,(start+end)/2);
  const results = outlineWallDistances(center,wallSegmentOutline(wall,start,end),wallDistanceOutlines(wall.id,shell));
  const dx = wall.b[0]-wall.a[0], dy = wall.b[1]-wall.a[1];
  const axis = Math.abs(dx) >= Math.abs(dy) ? 0 : 1, length = wallLength(wall);
  const towardsEnd = (axis === 0 ? dx : dy) >= 0 ? 1 : -1;
  for (const [t,wallEnd,sign] of [[start,0,-towardsEnd],[end,1,towardsEnd]] as const){
    const direction = wallDirections[axis*2+(sign === 1 ? 1 : 0)];
    const distance = Math.abs(wallEnd-t)*length;
    if (distance < .5) continue;
    const index = results.findIndex(m => m.direction === direction);
    if (index >= 0 && results[index].distance <= distance) continue;
    const measure = {axis,sign,direction,distance,from:pointAt(wall,t),to:pointAt(wall,wallEnd),slope:0};
    if (index >= 0) results[index] = measure;
    else results.push(measure);
  }
  return results;
}

export function selectedArchitectureGuides(): { distances: WallDistance[]; base: number; vertical?: MountClearances | null } | null {
  const selection = ui.sel;
  const shell = shellNow();
  if (selection?.kind === 'wall'){
    const wall = shell.walls.find(w => w.id === selection.id);
    if (wall) return { distances:outlineWallDistances(pointAt(wall,.5),wallOutline(wall),wallDistanceOutlines(wall.id)), base:0 };
  } else if (selection?.kind === 'opening'){
    const opening = shell.openings.find(o => o.id === selection.id);
    const wall = opening && shell.walls.find(w => w.id === opening.wallId);
    if (wall && opening){
      const span = openingGeometry(wall,opening);
      return { distances:openingGuideDistances(wall,span.t0,span.t1,shell), base:opening.sill ?? 0 };
    }
  } else if (selection?.kind === 'furn'){
    const f = getF(selection.id);
    if (!f) return null;
    const ctx = currentPlacements();
    return {
      distances:placedWallDistances(f,wallDistanceOutlines(),ctx),
      base:resolvedPlacement(f,ctx).base, vertical:mountClearances(f,ctx)
    };
  }
  return null;
}

function renderWalls(){
  if (!isLegacyShell()) return renderCustomWalls();
  $('#gWalls').innerHTML = WALLS.map((w,i) => {
    const [x0,y0,x1,y1,k] = w, id = WALL_IDS[i] ?? 'w'+i, dem = state.demolished.includes(id);
    let fill = wallFill(k);
    let ex = k==='low' ? 'stroke="#8f897d" stroke-width="1" vector-effect="non-scaling-stroke"' : '';
    if (dem){ fill = 'rgba(198,91,58,.12)'; ex = 'stroke="#c65b3a" stroke-width="1.2" stroke-dasharray="5 3" vector-effect="non-scaling-stroke"'; }
    return `<rect class="wall" data-wall="${id}" x="${x0}" y="${y0}" width="${x1-x0}" height="${y1-y0}" fill="${fill}" ${ex}/>`;
  }).join('');
}

function renderCustomOpenings(){
  const shell = shellNow();
  let s = '';
  const WS = 'stroke="#4f7394" stroke-width="1" vector-effect="non-scaling-stroke"';
  const DS = 'stroke="#3d3a34" stroke-width="1" vector-effect="non-scaling-stroke"';
  for (const o of shell.openings){
    const w = shell.walls.find(x => x.id === o.wallId);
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
    const w = shell.walls.find(x => x.id === entry.wallId);
    if (w){
      const g = openingGeometry(w, entry);
      const p = pointAt(w, g.mid), n = normalAt(w, g.mid);
      const x = p[0] + n[0] * (w.thickness / 2 + 250), y = p[1] + n[1] * (w.thickness / 2 + 250);
      s += `<text x="${x}" y="${y}" font-size="200" text-anchor="middle" fill="#b5653a">${tr('入户','Entry')}</text>`;
    }
  }
  $('#gOpen').innerHTML = s;
}

function renderOpenings(){
  if (!isLegacyShell()) return renderCustomOpenings();
  const WS = 'stroke="#4f7394" stroke-width="1" vector-effect="non-scaling-stroke"';
  let s = '';
  WINS.forEach(([x0,y0,x1,y1]) => {
    const w = x1-x0, h = y1-y0;
    s += `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#f7fbfd" ${WS}/>`;
    if (w >= h) [1/3,2/3].forEach(t => s += `<line x1="${x0}" y1="${y0+h*t}" x2="${x1}" y2="${y0+h*t}" ${WS}/>`);
    else [1/3,2/3].forEach(t => s += `<line x1="${x0+w*t}" y1="${y0}" x2="${x0+w*t}" y2="${y1}" ${WS}/>`);
  });
  const DS = 'stroke="#3d3a34" stroke-width="1" vector-effect="non-scaling-stroke"';
  DOORS.forEach(d => {
    const [hx,hy] = d.h, L = d.len, T = 40;
    const ox = hx + d.o[0]*L, oy = hy + d.o[1]*L, cx = hx + d.c[0]*L, cy = hy + d.c[1]*L;
    const sweep = d.o[0]*d.c[1] - d.o[1]*d.c[0] > 0 ? 1 : 0;
    const col = d.entry ? '#b5653a' : '#3d3a34';
    s += `<polygon points="${hx},${hy} ${ox},${oy} ${ox+d.c[0]*T},${oy+d.c[1]*T} ${hx+d.c[0]*T},${hy+d.c[1]*T}" fill="#fff" stroke="${col}" stroke-width="${d.entry?1.8:1}" vector-effect="non-scaling-stroke"/>`;
    s += `<path d="M${ox} ${oy}A${L} ${L} 0 0 ${sweep} ${cx} ${cy}" fill="none" ${DS} stroke-dasharray="5 3" opacity=".7"/>`;
  });
  SLIDES.forEach(({rect:[x0,y0,x1,y1],v}) => {
    if (v){ const L = y1-y0, m = (x0+x1)/2; s += `<rect x="${m-45}" y="${y0}" width="40" height="${L*.55}" fill="#fff" ${DS}/><rect x="${m+5}" y="${y1-L*.55}" width="40" height="${L*.55}" fill="#fff" ${DS}/>`; }
    else { const L = x1-x0, m = (y0+y1)/2; s += `<rect x="${x0}" y="${m-45}" width="${L*.55}" height="40" fill="#fff" ${DS}/><rect x="${x1-L*.55}" y="${m+5}" width="${L*.55}" height="40" fill="#fff" ${DS}/>`; }
  });
  // 入户标识
  s += `<path d="M3350 8755H4350M4150 8600L4400 8755L4150 8910" fill="none" stroke="#b5653a" stroke-width="2" vector-effect="non-scaling-stroke"/>
        <text x="3380" y="8600" font-size="200" fill="#b5653a">${tr('入户','Entry')}</text>`;
  $('#gOpen').innerHTML = s;
}

function renderLabels(){
  const g = $('#gLabels');
  g.setAttribute('display', ui.layers.labels ? 'inline' : 'none');
  g.innerHTML = ROOMS.filter(r => r.at).map(r => {
    const [x,y] = r.at, halo = 'stroke="#fbf9f4" stroke-width="45" paint-order="stroke" stroke-linejoin="round"';
    return `<text x="${x}" y="${y}" font-size="250" font-weight="600" text-anchor="middle" fill="#2b2824" ${halo}>${esc(nm(state.rooms[r.id].name))}</text>
      <text x="${x}" y="${y+260}" font-size="175" text-anchor="middle" fill="#7d7366" ${halo}>${fmt(area(r.poly))} m²</text>`;
  }).join('');
}

function renderDims(){
  if (!isLegacyShell()){
    const g = $('#gDims');
    g.innerHTML = autoDims(shellNow());
    g.setAttribute('display', ui.layers.dims ? 'inline' : 'none');
    return;
  }
  const DC = '#7d7160', LS = `stroke="${DC}" stroke-width="1" vector-effect="non-scaling-stroke"`, TK = `stroke="${DC}" stroke-width="2" vector-effect="non-scaling-stroke"`;
  const txt = (x,y,v,rot) => `<text x="${x}" y="${y}" font-size="${v<400?140:200}" text-anchor="middle" fill="${DC}" ${rot?`transform="rotate(-90 ${x} ${y})"`:''}>${v}</text>`;
  const chain = (horiz, at, start, segs) => {
    const pts = [start]; segs.forEach(v => pts.push(pts[pts.length-1]+v));
    let s = horiz ? `<line x1="${pts[0]}" y1="${at}" x2="${pts.at(-1)}" y2="${at}" ${LS}/>` : `<line x1="${at}" y1="${pts[0]}" x2="${at}" y2="${pts.at(-1)}" ${LS}/>`;
    pts.forEach(p => s += horiz
      ? `<line x1="${p}" y1="${at-170}" x2="${p}" y2="${at+170}" ${LS}/><line x1="${p-80}" y1="${at+80}" x2="${p+80}" y2="${at-80}" ${TK}/>`
      : `<line x1="${at-170}" y1="${p}" x2="${at+170}" y2="${p}" ${LS}/><line x1="${at-80}" y1="${p+80}" x2="${at+80}" y2="${p-80}" ${TK}/>`);
    segs.forEach((v,i) => { const mid = (pts[i]+pts[i+1])/2; s += horiz ? txt(mid, at-70, v) : txt(at-70, mid, v, true); });
    return s;
  };
  const g = $('#gDims');
  g.innerHTML =
    chain(true,-750,0,[1580,240,2760,240,1540,240,3670]) + chain(true,-1250,0,[10270]) +
    chain(true,11350,0,[2180,240,2160,240,5450,240,1340]) + chain(true,11850,0,[11850]) +
    chain(false,-800,0,[3370,1580,240,2770,240,2360]) + chain(false,-1300,0,[10560]) +
    chain(false,12750,0,[3370,240,2760,240,3950]) + chain(false,13250,0,[10560]);
  g.setAttribute('display', ui.layers.dims ? 'inline' : 'none');
}

function renderGrid(){
  $('#gGrid').innerHTML = `<rect x="-20000" y="-20000" width="55000" height="55000" fill="${ui.layers.grid ? 'url(#grid)' : 'transparent'}" data-bg="1"/>`;
}

function renderMeasure(){
  const k = 1/view.s, fs = 12*k;
  const one = (a,b,tmp,index = -1) => {
    const L = Math.hypot(b.x-a.x, b.y-a.y); if (L < 1) return '';
    let ang = Math.atan2(b.y-a.y, b.x-a.x)*180/Math.PI; if (ang > 90 || ang < -90) ang += 180;
    const mx = (a.x+b.x)/2, my = (a.y+b.y)/2, nx = -(b.y-a.y)/L*5*k, ny = (b.x-a.x)/L*5*k;
    const selected = index >= 0 && ui.sel?.kind === 'measure' && +ui.sel.id === index;
    const hit = index >= 0 && window.desktop && ui.tool === 'select';
    const col = tmp || selected ? '#2f5d62' : '#b5653a', S = `stroke="${col}" stroke-width="1.5" vector-effect="non-scaling-stroke"`;
    const marker = `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" ${S}/>
      <line x1="${a.x-nx}" y1="${a.y-ny}" x2="${a.x+nx}" y2="${a.y+ny}" ${S}/><line x1="${b.x-nx}" y1="${b.y-ny}" x2="${b.x+nx}" y2="${b.y+ny}" ${S}/>
      <text x="${mx}" y="${my-5*k}" font-size="${fs}" text-anchor="middle" fill="${col}" font-weight="600" transform="rotate(${ang} ${mx} ${my})"
        stroke="#fff" stroke-width="${3.5*k}" paint-order="stroke" ${hit ? 'pointer-events="bounding-box"' : ''}>${Math.round(L)} mm</text>`;
    if (!hit) return marker;
    return `<g data-measure="${index}" style="cursor:pointer">
      <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="transparent"
        stroke-width="18" vector-effect="non-scaling-stroke" pointer-events="stroke"/>${marker}</g>`;
  };
  let s = state.measures.map((m,i) => one(m.a,m.b,false,i)).join('');
  if (ui.mA && ui.mCur) s += one(ui.mA, ui.mCur, true);
  if (ui.mA) s += `<circle cx="${ui.mA.x}" cy="${ui.mA.y}" r="${3*k}" fill="#2f5d62"/>`;
  $('#gMeasure').innerHTML = s;
}

function renderSel(){
  const k = 1/view.s; let s = '';
  const architecture = window.desktop && ui.tool === 'select' && !wallDetach && !placementDraft && !libraryAsset &&
    !(drag?.kind === 'move' && drag.moved) ? selectedArchitectureGuides() : null;
  if (ui.sel?.kind === 'furn'){
    const selected = drag?.copyItem ?? getF(ui.sel.id);
    const moving = drag?.kind === 'move' && drag.moved && (drag.copyItem?.id ?? drag.id) === selected?.id && drag.wallOutlines;
    const ctx = window.desktop ? currentPlacements() : null;
    const f = selected && (moving && drag.guide && !drag.candidate
      ? drag.guide : planFurniture(moving && drag.candidate ? drag.candidate : selected,ctx));
    if (f){
      const fixedAngle = ['wall','recess'].includes(f.kind) || (f.kind === 'surface' && ['tv','dryer'].includes(f.type));
      // 触屏上手柄更大、离家具更远，并各带一圈透明的大热区
      const p = 5*k, A = 'stroke="#b5653a" vector-effect="non-scaling-stroke"', hs = COARSE ? 1.7 : 1, ro = (COARSE ? 40 : 26)*k, hit = (COARSE ? 24 : 11)*k;
      const sx = f.w/2+p, sy = f.d/2+p;
      const fixedFootprint = f.kind === 'surface' && f.type === 'tv';
      const [widthSnap,depthSnap] = drag?.kind === 'size' && drag.id === f.id ? drag.snaps ?? [] : [];
      const guides = [
        widthSnap && [widthSnap.kind,widthSnap.side*f.w/2,-f.d/2,widthSnap.side*f.w/2,f.d/2],
        depthSnap && [depthSnap.kind,-f.w/2,depthSnap.side*f.d/2,f.w/2,depthSnap.side*f.d/2]
      ].filter(Boolean).map(([kind,x1,y1,x2,y2]) =>
        `<line data-resize-snap="${kind}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"
          stroke="${kind === 'contact' ? '#b5653a' : '#27636b'}" stroke-width="3"
          vector-effect="non-scaling-stroke" pointer-events="none"/>`).join('');
      s += `<g transform="translate(${f.cx} ${f.cy}) rotate(${f.rot})">
        <rect x="${-f.w/2-p}" y="${-f.d/2-p}" width="${f.w+2*p}" height="${f.d+2*p}" fill="none" ${A} stroke-width="1.5" stroke-dasharray="5 3" pointer-events="none"/>
        ${guides}${fixedAngle || moving ? '' : `<line x1="0" y1="${-f.d/2-p}" x2="0" y2="${-f.d/2-ro}" ${A} stroke-width="1" pointer-events="none"/>
        <circle data-handle="rot" cx="0" cy="${-f.d/2-ro}" r="${hit}" fill="transparent"/>
        <circle data-handle="rot" cx="0" cy="${-f.d/2-ro}" r="${6*hs*k}" fill="#fff" ${A} stroke-width="1.5"><title>${tr('拖动旋转（Shift 自由角度）','Drag to rotate (Shift for free angle)')}</title></circle>`}
        ${fixedFootprint || moving ? '' : `<circle data-handle="size" cx="${sx}" cy="${sy}" r="${hit}" fill="transparent"/>
        <rect data-handle="size" x="${sx-5*hs*k}" y="${sy-5*hs*k}" width="${10*hs*k}" height="${10*hs*k}" fill="#b5653a"><title>${tr('拖动调整尺寸','Drag to resize')}</title></rect>`}</g>`;
      const {hh} = aabb(f);
      s += moving ? wallDistancesSVG(furnitureWallDistances(f,moving),k) : architecture?.distances.length ? '' : `<text x="${f.cx}" y="${f.cy+hh+24*k}" font-size="${12*k}" text-anchor="middle" fill="#b5653a" font-weight="600" pointer-events="none"
        stroke="#fff" stroke-width="${3*k}" paint-order="stroke">${f.w} × ${f.d}</text>`;
    }
  } else if (ui.sel?.kind === 'wall' && ui.tool !== 'wall'){
    const w = shellNow().walls.find(x => x.id === ui.sel!.id);
    if (w && !isLegacyShell()){
      const A = 'stroke="#b5653a" vector-effect="non-scaling-stroke"';
      const ops = shellNow().openings.filter(o => o.wallId === w.id);
      for (const [t0,t1] of solidIntervals(w, ops)){
        const poly = wallSegmentOutline(w, t0, t1);
        s += `<polygon points="${ptsAttr(poly)}" fill="rgba(181,101,58,.08)" ${A} stroke-width="1.5" pointer-events="none"/>`;
      }
      const hs = COARSE ? 1.7 : 1, hit = (COARSE ? 22 : 12) * k;
      for (const other of shellNow().walls){
        if (other !== w && wallSelection.has(other.id)){
          s += `<polygon points="${ptsAttr(wallSegmentOutline(other,0,1))}" fill="rgba(181,101,58,.13)" ${A} stroke-width="2" pointer-events="none"/>`;
        }
      }
      for (const end of wallEnds){
        const [x,y] = w[end], connected = wallJointEnds(shellNow().walls,w,end).length > 1;
        const choosing = wallDetach?.some(item => item.wall === w && item.end === end);
        const fill = connected ? '#f3e3d8' : '#fff';
        s += `<circle data-handle="wall-${end}" data-wall-id="${w.id}" cx="${x}" cy="${y}" r="${hit}" fill="transparent"/>`;
        s += `<circle cx="${x}" cy="${y}" r="${(choosing ? 8 : 6)*hs*k}" fill="${fill}" ${choosing ? 'stroke="#2f5d62" vector-effect="non-scaling-stroke"' : A} stroke-width="1.5" pointer-events="none"/>`;
      }
      const mp = pointAt(w, .5);
      s += `<circle data-handle="wall-mid" data-wall-id="${w.id}" cx="${mp[0]}" cy="${mp[1]}" r="${hit}" fill="transparent"/>`;
      s += `<circle cx="${mp[0]}" cy="${mp[1]}" r="${5*hs*k}" fill="#b5653a" pointer-events="none"/>`;
      if (window.desktop && ui.tool === 'select' && !wallDetach && wallSelection.size <= 1 && !libraryAsset && !placementDraft){
        s += wallStartsSVG(shellNow().walls,k,COARSE,w.id);
      }
    }
  } else if (ui.sel?.kind === 'opening'){
    const o = shellNow().openings.find(x => x.id === ui.sel!.id);
    const w = o && shellNow().walls.find(x => x.id === o.wallId);
    if (o && w){
      const g = openingGeometry(w, o);
      const band = wallSegmentOutline(w, g.t0, g.t1);
      s += `<polygon points="${ptsAttr(band)}" fill="rgba(181,101,58,.12)" stroke="#b5653a" stroke-width="2" vector-effect="non-scaling-stroke" pointer-events="none"/>`;
    }
  } else if (ui.sel?.kind === 'room'){
    const r = ROOMS.find(r => r.id === ui.sel.id);
    s += `<polygon points="${r.poly.map(p=>p.join(',')).join(' ')}" fill="rgba(181,101,58,.08)" stroke="#b5653a" stroke-width="2" vector-effect="non-scaling-stroke" pointer-events="none"/>`;
  }
  if (architecture) s += wallDistancesSVG(architecture.distances,k);
  if (window.desktop && ui.tool === 'wall') s += wallStartsSVG(drawingWalls(),k,COARSE);
  $('#gSel').innerHTML = s;
}

function renderAll(){
  renderGrid(); renderRooms(); renderFurn(); renderWalls(); renderOpenings(); renderLabels(); renderMeasure(); renderSel(); renderPanel(); updateHeader();
  window.View3D?.sync();
}

function updateHeader(){
  const tot = ROOMS.filter(r => r.counted !== false).reduce((a,r) => a + area(r.poly), 0);
  $('#subtitle').textContent = tr(`套内使用面积约 ${fmt(tot)} m² · 尺寸单位 mm · 原图比例 1:60`, `Net floor area ≈ ${fmt(tot)} m² · Units: mm · Original scale 1:60`);
  $('#undo').disabled = !undoStack.length; $('#redo').disabled = !redoStack.length;
  $('#undo').style.opacity = undoStack.length ? 1 : .4; $('#redo').style.opacity = redoStack.length ? 1 : .4;
}

/* ======================= 右侧面板 ======================= */
function renderPanel(){
  renderFab();
  const p = $('#panel');
  if (ui.sel?.kind === 'furn'){ const f = getF(ui.sel.id); if (f){ p.innerHTML = furnPanel(f); bindFurnPanel(f); return; } }
  if (ui.sel?.kind === 'measure'){
    const m = state.measures[+ui.sel.id];
    if (m){
      p.innerHTML = `<section><h3>${tr('测量','Measurement')}</h3>
        <p>${Math.round(Math.hypot(m.b.x-m.a.x,m.b.y-m.a.y))} mm</p>
        <div class="actions"><button class="btn danger" id="aDel">${tr('删除','Delete')}</button></div></section>`;
      $('#aDel').onclick = deleteSel;
      return;
    }
  }
  if (ui.sel?.kind === 'wall'){
    const w = shellNow().walls.find(x => x.id === ui.sel!.id);
    if (w){ p.innerHTML = wallPanel(w); bindWallPanel(w); return; }
  }
  if (ui.sel?.kind === 'opening'){
    const o = shellNow().openings.find(x => x.id === ui.sel!.id);
    if (o){ p.innerHTML = openingPanel(o); bindOpeningPanel(o); return; }
  }
  if (ui.sel?.kind === 'room'){ const r = ROOMS.find(r => r.id === ui.sel.id); if (r){ p.innerHTML = roomPanel(r); bindRoomPanel(); return; } }
  p.innerHTML = overviewPanel(); bindOverview();
}

function overviewPanel(){
  const rows = ROOMS.map(r => {
    const st = state.rooms[r.id];
    return `<tr class="click" data-room="${r.id}"><td><span class="sw" style="background:${MATS[st.mat].sw}"></span>${esc(nm(st.name))}${r.counted===false?' <span class="muted">*</span>':''}</td>
      <td class="r">${fmt(area(r.poly))} m²</td></tr>`;
  }).join('');
  const tot = ROOMS.filter(r => r.counted !== false).reduce((a,r) => a + area(r.poly), 0);
  const byMat = {};
  ROOMS.forEach(r => { const m = state.rooms[r.id].mat; byMat[m] = (byMat[m]||0) + area(r.poly); });
  let cost = 0;
  const matRows = Object.entries(byMat).map(([m,a]) => { const c = a*MATS[m].price*1.05; cost += c;
    return `<tr><td><span class="sw" style="background:${MATS[m].sw}"></span>${nm(MATS[m].name)}</td><td class="r">${fmt(a,1)} m²</td><td class="r">¥${Math.round(c).toLocaleString()}</td></tr>`; }).join('');
  const dem = state.demolished.map(id => WALLS[+id.slice(1)]);
  const demLen = dem.reduce((a,w) => a + Math.max(w[2]-w[0], w[3]-w[1]), 0) / 1000;
  return `
  <section><h3>${tr('房间面积','Room Areas')}${window.desktop ? '' : ` <small>${tr('点击查看 / 更换地面','Click to view / change flooring')}</small>`}</h3>
    <table>${rows}</table>
    <div class="total"><span>${tr('套内使用面积','Net floor area')}</span><b>${fmt(tot)} m²</b></div>
    ${window.desktop ? '' : `<div class="muted" style="font-size:11px;margin-top:4px">${tr('* 飘窗不计入使用面积；面积按墙体内净尺寸计算','* Bay windows are excluded; areas use net inner wall dimensions')}</div>`}</section>
  <section><h3>${tr('地面材料估算','Flooring Estimate')} <small>${tr('含 5% 损耗','incl. 5% waste')}</small></h3>
    <table>${matRows}</table>
    <div class="total"><span>${tr('地面材料合计','Flooring total')}</span><b>¥${Math.round(cost).toLocaleString()}</b></div></section>
  <section><h3>${tr('方案统计','Plan Stats')}</h3>
    <div class="stats"><div><small>${tr('家具数量','Furniture')}</small><span class="big">${state.furniture.length}</span></div>
      <div><small>${tr('拆除墙体','Walls removed')}</small><span class="big">${fmt(demLen,1)}</span> m</div></div>
    <div class="actions"><button class="btn" id="clearMeasure">${tr('清除测量','Clear measures')} (${state.measures.length})</button>
      <button class="btn danger" id="clearFurn">${tr('清空布置','Clear layout')}</button></div></section>
  ${window.desktop ? '' : COARSE ? tr(`<section><h3>触屏操作</h3><div class="kbd">
    <kbd>单指拖动</kbd><span>空白处平移画面</span><kbd>双指</kbd><span>捏合缩放、拖动平移</span>
    <kbd>家具库</kbd><span>点一下放到画面中央，或按住向右拖到指定位置</span>
    <kbd>点家具</kbd><span>选中后拖动移动；拖顶部圆点旋转、右下方块改尺寸</span>
    <kbd>工具条</kbd><span>选中后底部可旋转 / 复制 / 删除</span>
    <kbd>测量</kbd><span>按住拖出一条线，或依次点两点</span>
    <kbd>3D 漫游</kbd><span>左下摇杆移动，拖动屏幕转向，点门开关</span>
  </div></section>`, `<section><h3>Touch Controls</h3><div class="kbd">
    <kbd>1-finger drag</kbd><span>Pan on empty space</span><kbd>2 fingers</kbd><span>Pinch to zoom, drag to pan</span>
    <kbd>Library</kbd><span>Tap to place at center, or hold and drag right to a spot</span>
    <kbd>Tap item</kbd><span>Drag to move; top dot rotates, bottom-right square resizes</span>
    <kbd>Toolbar</kbd><span>Bottom bar can rotate / duplicate / delete</span>
    <kbd>Measure</kbd><span>Hold and drag a line, or tap two points</span>
    <kbd>3D walk</kbd><span>Joystick moves, drag to look, tap doors to open</span>
  </div></section>`) : ''}
  ${window.desktop ? '' : tr(`<section><h3>键盘快捷键</h3><div class="kbd">
    <kbd>拖拽</kbd><span>左侧家具拖入平面图</span><kbd>V</kbd><span>选择 / 移动</span><kbd>M</kbd><span>测量（Shift 水平/垂直）</span>
    <kbd>X</kbd><span>拆改非承重墙（黑色为承重墙）</span><kbd>R</kbd><span>旋转 90°（Shift 反向）</span><kbd>方向键</kbd><span>微调 10mm（Shift 100mm）</span>
    <kbd>⌘/Ctrl D</kbd><span>复制</span><kbd>Delete</kbd><span>删除</span><kbd>⌘/Ctrl Z</kbd><span>撤销</span><kbd>T</kbd><span>切换 2D / 3D</span><kbd>F</kbd><span>适应窗口</span><kbd>Esc</kbd><span>取消选择</span>
  </div></section>`, `<section><h3>Keyboard Shortcuts</h3><div class="kbd">
    <kbd>Drag</kbd><span>Drag furniture onto the plan</span><kbd>V</kbd><span>Select / move</span><kbd>M</kbd><span>Measure (Shift: horizontal/vertical)</span>
    <kbd>X</kbd><span>Demolish non-bearing walls (black = bearing)</span><kbd>R</kbd><span>Rotate 90° (Shift reverses)</span><kbd>Arrows</kbd><span>Nudge 10mm (Shift 100mm)</span>
    <kbd>⌘/Ctrl D</kbd><span>Duplicate</span><kbd>Delete</kbd><span>Delete</span><kbd>⌘/Ctrl Z</kbd><span>Undo</span><kbd>T</kbd><span>Toggle 2D / 3D</span><kbd>F</kbd><span>Fit to window</span><kbd>Esc</kbd><span>Deselect</span>
  </div></section>`)}`;
}
function bindOverview(){
  document.querySelectorAll('#panel tr[data-room]').forEach(tr => tr.onclick = () => { select({kind:'room', id:tr.dataset.room}); if (is3D()) window.View3D.flyToRoom(tr.dataset.room); });
  $('#clearMeasure').onclick = () => state.measures.length && mutate(() => state.measures = []);
  $('#clearFurn').onclick = clearLayout;
}

// 底部浮动工具条：触屏没有键盘，旋转 / 复制 / 删除都放在这里
function renderFab(){
  const fab = $('#fab'), f = ui.sel?.kind === 'furn' && getF(ui.sel.id), r = ui.sel?.kind === 'room' && ROOMS.find(r => r.id === ui.sel.id);
  const w = ui.sel?.kind === 'wall' && shellNow().walls.find(x => x.id === ui.sel.id);
  const selectedWalls = w ? shellNow().walls.filter(x => wallSelection.has(x.id) || x.id === w.id) : [];
  const join = w && wallJoinAction(w, selectedWalls);
  const o = ui.sel?.kind === 'opening' && shellNow().openings.find(x => x.id === ui.sel.id);
  fab.classList.toggle('wall-actions',!!w && !!window.desktop);
  const measure = ui.sel?.kind === 'measure' && state.measures[+ui.sel.id];
  if (!f && !r && !w && !o && !measure){ fab.classList.remove('show'); return; }
  if (f){
    fab.innerHTML = `<span class="name">${esc(activeObjectName(f))}</span><button class="btn" data-a="rotL">↺</button><button class="btn" data-a="rotR">↻ ${tr('旋转','Rotate')}</button>
       <button class="btn" data-a="dup">${tr('复制','Duplicate')}</button><button class="btn danger" data-a="del">${tr('删除','Delete')}</button><span class="sep"></span>
       <button class="btn narrow-only" data-a="prop">${tr('属性','Properties')}</button><button class="btn" data-a="done">${tr('完成','Done')}</button>`;
  } else if (measure){
    fab.innerHTML = `<span class="name">${tr('测量','Measurement')}</span><button class="btn danger" data-a="del">${tr('删除','Delete')}</button><button class="btn" data-a="done">${tr('完成','Done')}</button>`;
  } else if (w || o){
    const name = wallDetach ? tr('选择要解绑的端点','Select an end to unbind')
      : selectedWalls.length > 1 ? tr(`已选 ${selectedWalls.length} 面墙`,`${selectedWalls.length} walls selected`)
      : w ? tr('墙体','Wall') : tr('门窗','Opening');
    const wallActions = window.desktop && join ? `<button class="btn" data-a="${join.mode}"
      aria-pressed="${!!wallDetach}">${join.mode === 'bind' ? tr('绑定','Bind') : tr('解绑','Unbind')}</button>` : '';
    fab.innerHTML = `<span class="name" title="${esc(name)}">${name}</span>${wallActions}<button class="btn danger" data-a="del">${tr('删除','Delete')}</button>
      <button class="btn ${w && window.desktop ? '' : 'narrow-only'}" data-a="prop">${tr('属性','Properties')}</button><button class="btn" data-a="done">${tr('完成','Done')}</button>`;
  } else {
    fab.innerHTML = `<span class="name">${esc(nm(state.rooms[r.id]?.name ?? r.name))}</span><button class="btn narrow-only" data-a="prop">${tr('地面 / 属性','Floor / Properties')}</button><button class="btn" data-a="done">${tr('完成','Done')}</button>`;
  }
  fab.classList.add('show');
  fab.querySelectorAll('[data-a]').forEach(b => b.onclick = () => ({
    rotL:() => rotateSel(-90), rotR:() => rotateSel(90), dup:duplicateSel, del:deleteSel,
    bind:() => applyWallJoin(join), detach:() => applyWallJoin(join),
    prop:() => drawer('panel', true), done:() => { select(null); closeDrawers(); },
  })[b.dataset.a]());
}

function clearLayout(){
  const n = state.furniture.length;
  if (!n) return toast(tr('当前没有布置任何家具', 'There is no furniture to clear'));
  if (!confirm(tr(`确定清空全部 ${n} 件家具 / 家电吗？\n墙体、地面材料和测量线会保留，可点「撤销」恢复。`, `Remove all ${n} furniture / appliance items?\nWalls, flooring and measurements are kept. You can Undo this.`))) return;
  ui.sel = null; mutate(() => state.furniture = []);
  toast(tr('已清空布置，可点「撤销」恢复', 'Layout cleared — Undo to restore'));
}

/* 侧栏开合：which = 'lib' | 'panel' | null，open 不传则切换。
 * 宽屏：侧栏在布局中收起 / 展开（记住选择）；窄屏：侧栏是浮层抽屉，一次只开一个，which = null 表示全部关闭 */
const PANES = 'huxing-panes';
const panes = (() => { try { return JSON.parse(localStorage.getItem(PANES)) || {}; } catch(e) { return {}; } })();
function drawer(which, open){
  const app = $('.app'), els = {lib:$('aside.lib'), panel:$('aside.right')}, n = narrow();
  if (n){
    Object.entries(els).forEach(([k, el]) => el.classList.toggle('open', k === which && (open ?? !el.classList.contains('open'))));
  } else {
    Object.values(els).forEach(el => el.classList.remove('open'));
    if (which){
      const k = which === 'lib' ? 'hideLib' : 'hidePanel';
      panes[k] = open === undefined ? !panes[k] : !open;
      try { localStorage.setItem(PANES, JSON.stringify(panes)); } catch(e) {}
    }
  }
  app.classList.toggle('hide-lib', !!panes.hideLib); app.classList.toggle('hide-panel', !!panes.hidePanel);
  syncPaneBtns();
}
function syncPaneBtns(){
  const els = {lib:$('aside.lib'), panel:$('aside.right')}, n = narrow();
  const vis = k => n ? els[k].classList.contains('open') : !panes[k === 'lib' ? 'hideLib' : 'hidePanel'];
  $('#tgLib').classList.toggle('on', vis('lib')); $('#tgPanel').classList.toggle('on', vis('panel'));
  if (window.desktop){ $('#tgLib').setAttribute('aria-pressed', String(vis('lib'))); $('#tgPanel').setAttribute('aria-pressed', String(vis('panel'))); }
  $('#tgLib').title = vis('lib') ? tr('收起家具库 ( [ )', 'Hide library ( [ )') : tr('展开家具库 ( [ )', 'Show library ( [ )');
  $('#tgPanel').title = vis('panel') ? tr('收起属性面板 ( ] )', 'Hide properties ( ] )') : tr('展开属性面板 ( ] )', 'Show properties ( ] )');
  $('#stage').classList.toggle('drawer-panel', n && vis('panel'));   // 属性抽屉盖住画面时让出底部工具条
}
function closeDrawers(){ if (narrow()) drawer(null); }

function roomPanel(r){
  const st = state.rooms[r.id], a = area(r.poly), [x0,y0,x1,y1] = bbox(r.poly), inside = state.furniture.filter(f => f.cx>x0&&f.cx<x1&&f.cy>y0&&f.cy<y1);
  const mats = Object.entries(MATS).map(([k,m]) => `<button class="mat ${k===st.mat?'on':''}" data-mat="${k}"><i style="background:${m.sw}"></i><span>${nm(m.name)}<small>¥${m.price}/m²</small></span></button>`).join('');
  return `<section><h3>${tr('房间','Room')}</h3>
    <div class="form"><label class="full">${tr('名称','Name')}<input id="rName" value="${esc(nm(st.name))}"></label></div>
    <div class="stats" style="margin-top:10px">
      <div><small>${tr('使用面积','Floor area')}</small><span class="big">${fmt(a)}</span> m²</div>
      <div><small>${tr('周长','Perimeter')}</small><span class="big">${fmt(perim(r.poly),1)}</span> m</div>
      <div><small>${tr('开间','Width')}</small><span class="big">${x1-x0}</span> mm</div>
      <div><small>${tr('进深','Depth')}</small><span class="big">${y1-y0}</span> mm</div></div>
    ${window.desktop ? '' : `<div class="muted">${tr(`墙面面积（层高 2.8m，未扣门窗）约 ${fmt(perim(r.poly)*2.8,1)} m²`, `Wall area (2.8m ceiling, openings not deducted) ≈ ${fmt(perim(r.poly)*2.8,1)} m²`)}</div>`}</section>
  <section><h3>${tr('地面材料','Flooring')}</h3><div class="mats">${mats}</div>
    <div class="total"><span>${tr('材料估价','Estimated cost')}</span><b>¥${Math.round(a*MATS[st.mat].price*1.05).toLocaleString()}</b></div></section>
  <section><h3>${tr('房间内家具','Furniture in room')} <small>${tr(`${inside.length} 件`, `${inside.length} items`)}</small></h3>
    <table>${inside.map(f => `<tr class="click" data-fid="${f.id}"><td>${esc(activeObjectName(f))}</td><td class="r muted">${f.w}×${f.d}</td></tr>`).join('') || `<tr><td class="muted">${tr('暂无','None')}</td></tr>`}</table>
    <div class="actions"><button class="btn" id="back">${tr('← 返回总览','← Back to overview')}</button></div></section>`;
}
function bindRoomPanel(){
  const id = ui.sel.id;
  $('#rName').onchange = e => mutate(() => state.rooms[id].name = e.target.value.trim() || state.rooms[id].name);
  document.querySelectorAll('#panel [data-mat]').forEach(b => b.onclick = () => mutate(() => state.rooms[id].mat = b.dataset.mat));
  document.querySelectorAll('#panel tr[data-fid]').forEach(tr => tr.onclick = () => select({kind:'furn', id:tr.dataset.fid}));
  $('#back').onclick = () => select(null);
}

function itemCategory(f){
  const item = f.assetRef && assetRecords.get(f.assetRef)?.item;
  const group = item ? desktopCategories.find(category => category.id === item.group)
    : desktopCategories.find(category => category.items.some(([type]) => type === f.type));
  if (group) return group;
  const arch = [...architectureObjects.values()];
  return arch.some(([type]) => type === f.type) || item
    ? {zh:'建筑构件',en:'Building elements',items:arch} : null;
}

function furnPanel(f){
  const ctx = window.desktop ? currentPlacements() : null;
  const height = ctx ? furnitureHeight(f, getLevel().storeyHeight) : undefined;
  const worktop = usesWorktopHeight(f.type);
  const heightMin = worktop ? 50 : 1;
  const category = ctx && itemCategory(f);
  const categoryRow = category ? `<label class="full">${tr('对象','Object')}
    <select id="fCategory"><option value="">${tr(category.zh,category.en)}</option>
      ${category.items.map((item,index) => `<option value="${index}">${esc(cardName(item))}</option>`).join('')}
    </select></label>` : '';
  const attached = ctx && ['wall','surface','recess'].includes(f.placement?.kind);
  const fixedAngle = ctx && (['wall','recess'].includes(f.placement?.kind) || f.placement?.kind === 'surface' && ['tv','dryer'].includes(f.type));
  const distances = ctx ? placedWallDistances(f,wallDistanceOutlines(),ctx).map(m => {
    const adjustable = canEditWallDistance(f,m,ctx);
    return `<label>${wallAxisLabel[m.direction]} (mm)<input type="number" min="0" step="1" data-wall-distance="${m.direction}" data-axis="${wallAxisLabel[m.direction]}"
      value="${Math.round(m.distance)}" ${adjustable ? '' : 'readonly'}></label>`;
  }).join('') : '';
  const vertical = ctx ? mountClearances(f,ctx) : null;
  const floorClearance = ctx && allApplianceTypes.has(f.type) && !vertical
    ? `<label>${tr('离地高度','Floor clearance')} (mm)<input type="number" id="fFloorClearance" data-floor-clearance min="0" step="1" value="${Math.round(resolvedPlacement(f,ctx).base)}"></label>` : '';
  return `<section><h3>${tr('家具属性','Furniture')}</h3>
    <div class="form">${categoryRow ? `
      ${categoryRow}` : ''}
      <label class="full">${tr('名称','Name')}<input id="fName" value="${esc(activeObjectName(f))}"></label>
      <label>${tr('宽','Width')} (mm)<input type="number" id="fW" value="${f.w}" min="50" step="10"></label>
      <label>${tr('深','Depth')} (mm)<input type="number" id="fD" value="${f.d}" min="50" step="10"></label>${height === undefined ? '' : `
      <label>${worktop ? tr('台面高度','Tabletop height') : tr('高度','Height')} (mm)<input type="number" id="fHeight" value="${Math.round(height)}" min="${heightMin}" step="1"></label>`}
      <label>${tr('中心','Center')} X (mm)<input type="number" id="fX" ${attached ? 'disabled' : ''} value="${Math.round(f.cx)}" step="10"></label>
      <label>${tr('中心','Center')} Y (mm)<input type="number" id="fY" ${attached ? 'disabled' : ''} value="${Math.round(f.cy)}" step="10"></label>
      <label>${tr('旋转','Rotation')} (°)<input type="number" id="fR" ${fixedAngle ? 'disabled' : ''} value="${f.rot}" step="15"></label>
      <label>${tr('颜色','Color')}<input type="color" id="fC" value="${f.color}"></label>${distances ? `
      ${distances}` : ''}${floorClearance ? `
      ${floorClearance}` : ''}
    </div>
    ${ctx && (canUseSurface(f.type) || canUseWall(f.type) || usesCeiling(f.type) || canRecess(f.type)) ? placementPanel(f,ctx)
      : `<div class="muted" style="margin-top:8px">${tr('占地面积','Footprint')} ${fmt(f.w*f.d/1e6)} m²</div>`}
    <div class="actions">
      <button class="btn" id="aRot" ${fixedAngle ? 'disabled' : ''}>${tr('旋转 90°','Rotate 90°')}</button><button class="btn" id="aDup">${tr('复制','Duplicate')}</button>
      <button class="btn" id="aTop">${tr('置于顶层','Bring to front')}</button><button class="btn" id="aBot">${tr('置于底层','Send to back')}</button>
      <button class="btn danger" id="aDel">${tr('删除','Delete')}</button><button class="btn" id="back">${tr('← 返回','← Back')}</button>
    </div></section>
  ${window.desktop ? '' : `<section class="muted" style="font-size:12px">${tr('拖动家具移动；拖动上方圆点旋转；拖动右下角方块调整尺寸。开启「贴墙吸附」后靠近墙面会自动贴齐。', 'Drag to move; drag the top dot to rotate; drag the bottom-right square to resize. With "Wall snap" on, items snap flush to nearby walls.')}</section>`}`;
}
let placementDraft = null;
let placementBar = null;
let libraryAsset: LibItem | null = null;

export const placementTool = () => placementDraft?.mode ?? null;
export const placingLibraryAsset = () => libraryAsset !== null;

function placementPanel(f,ctx){
  const p = f.placement, pose = resolvedPlacement(f,ctx);
  const status = {
    floor: tr('落地','On floor'), pending: tr('待摆放','Awaiting placement'), ceiling: tr('吊装','Ceiling-mounted'),
    wall: tr('墙面安装','Wall-mounted'), surface: tr('台面摆放','On surface'), recess: tr('已嵌入墙体','Recessed into wall')
  }[pose.kind];
  const host = p?.kind === 'surface' && ctx.furniture.get(p.hostId);
  const vertical = mountClearances(f,ctx);
  const floorAppliance = allApplianceTypes.has(f.type) && !vertical && pose.kind === 'floor';
  return `<div class="place-panel">
    ${floorAppliance ? '' : `<div class="muted" data-placement-status="${pose.kind}">${status}${host ? ` · ${esc(nm(host.name))}` : ''}</div>`}
    ${vertical ? `<div class="form">
      <label>Z1 · ${tr('离地','Floor clearance')} (mm)<input type="number" id="mountHeight" data-mount-axis="Z1" min="0" step="1" value="${Math.round(vertical.bottom)}"></label>
      <label>Z2 · ${tr('距天花','Ceiling clearance')} (mm)<input type="number" id="mountCeilingGap" data-mount-axis="Z2" min="0" step="1" value="${Math.max(0,Math.round(vertical.ceiling-vertical.top))}"></label>
    </div>` : ''}
    <div class="actions">
      ${canUseSurface(f.type) ? `<button class="btn" id="placeSurface">${f.type === 'dryer' ? tr('叠放到洗衣机','Stack on washer') : tr('放到台面','Place on surface')}</button>` : ''}
      ${canUseWall(f.type) ? `<button class="btn" id="placeWall">${tr('挂到墙上','Mount on wall')}</button>` : ''}
      ${canRecess(f.type) && ctx.walls.size ? `<button class="btn" id="placeRecess">${tr('嵌入墙体','Recess into wall')}</button>` : ''}
      ${(f.type === 'dryer' && pose.kind !== 'floor' || pose.kind === 'recess') ? `<button class="btn" id="placeFloor">${tr('放到地面','Place on floor')}</button>` : ''}
    </div>
  </div>`;
}

function updatePlacementBar(){
  if (!placementDraft){
    placementBar?.remove();
    placementBar = null;
    return;
  }
  if (!placementBar){
    placementBar = document.createElement('div');
    placementBar.className = 'placement-bar';
    placementBar.setAttribute('role','status');
    $('#stage').append(placementBar);
  }
  const mount = placementDraft.mode === 'wall';
  const hint = placementDraft.candidate
    ? tr('预览已就绪，可重新点墙或确认安装','Preview ready. Pick another wall position or confirm.')
    : mount ? tr('在 3D 中点击一处实体墙面','Click a solid wall face in 3D')
      : placementDraft.mode === 'recess' ? tr('点击隔墙靠近房间的一侧','Click the room-facing side of an interior partition')
      : placementDraft.mode === 'floor' ? tr('点击要放置物件的地面位置','Click a floor position for the item')
        : tr('点击要承托物件的位置','Click a position on a support surface');
  placementBar.innerHTML = `<span>${hint}</span>${placementDraft.candidate ? `<button class="btn" id="confirmPlacement">${tr('确认安装','Confirm mount')}</button>` : ''}
    <button class="btn" id="cancelPlacement">${tr('取消','Cancel')}</button>`;
  $('#cancelPlacement').onclick = cancelPlacementTarget;
  const confirm = $('#confirmPlacement');
  if (confirm) confirm.onclick = () => finishPlacement(placementDraft.candidate);
}

export function cancelPlacementTarget(){
  if (!placementDraft) return;
  placementDraft = null;
  window.View3D?.showPlacementPreview(null);
  updatePlacementBar();
}

async function beginPlacement(f,mode){
  cancelPlacementTarget();
  if (libraryAsset) setTool('select');
  if (mode === 'wall' && !is3D()) await setView('3d');
  if (mode === 'wall' && (!is3D() || window.View3D?.walking())) return;
  if (ui.sel?.id !== f.id) return;
  if (ui.tool !== 'select') setTool('select');
  if (mode === 'recess' && isLegacyShell() && !mutateShell(() => true)) return;
  placementDraft = { id:f.id, mode, candidate:null };
  closeDrawers();
  updatePlacementBar();
}

function finishPlacement(candidate){
  const f = getF(candidate?.id);
  if (!f) return cancelPlacementTarget();
  const placement = candidate.placement;
  if (placementDraft.mode === 'floor'){
    cancelPlacementTarget();
    mutate(() => {
      delete f.placement;
      [f.cx,f.cy] = snapMove(f,candidate.cx,candidate.cy);
      pushOut(f);
    });
    return;
  }
  if (resolvedPlacement({...f,placement},currentPlacements()).kind !== placement.kind){
    reportPlacementFailure(placement.kind,'fit');
    return;
  }
  cancelPlacementTarget();
  mutate(() => f.placement = placement);
}

export function reportPlacementFailure(mode,error){
  const message = error === 'arc' ? tr('弧形墙暂不支持挂装平背物件','Curved walls do not support flat-back mounts')
    : mode === 'recess' ? tr('请选择能容纳物件且避开门窗的直隔墙','Choose a straight partition with enough room clear of doors and windows')
    : mode === 'wall' ? tr('这段墙面放不下物件，请避开墙边和门窗','Choose a solid wall area with room around the item')
    : mode === 'ceiling' ? tr('请选择室内有完整天花的位置','Choose a position under an intact indoor ceiling')
    : mode === 'floor' ? tr('请选择一处地面','Choose a floor position')
      : tr('请选择能放下底座的台面','Choose a surface large enough for the base');
  toast(message,'error');
}

export function pickPlacementTarget(x,y){
  if (!placementDraft){
    if (!libraryAsset) return false;
    placeLibraryAsset(libraryAsset,x,y);
    return true;
  }
  const f = getF(placementDraft.id);
  if (!f) { cancelPlacementTarget(); return true; }
  const { mode } = placementDraft;
  if (mode === 'floor'){
    const p = window.View3D.groundAt(x,y);
    if (p) finishPlacement({...f,cx:p.x,cy:p.y});
    else reportPlacementFailure(mode,'target');
    return true;
  }
  const hit = window.View3D?.placementAt(f,x,y,mode);
  if (!hit?.furniture){ reportPlacementFailure(mode,hit?.error); return true; }
  if (mode === 'surface') finishPlacement(hit.furniture);
  else {
    placementDraft.candidate = hit.furniture;
    window.View3D.showPlacementPreview(hit.furniture);
    updatePlacementBar();
  }
  return true;
}

function recessOnPlan(f,p){
  const hit = wallAtPoint(shellNow(),[p.x,p.y],6/view.s);
  if (!hit) return null;
  const {wall,t} = hit, [x,y] = pointAt(wall,t), [nx,ny] = normalAt(wall,t);
  const side = (p.x-x)*nx+(p.y-y)*ny >= 0 ? 1 : -1;
  const placement = recessPlacement(f,currentPlacements(),wall.id,[p.x,p.y],side,0);
  return placement ? {...f,placement} : null;
}

function targetOnPlan(f,p){
  const ctx = currentPlacements();
  if (usesCeiling(f.type)){
    const candidate = {...f,cx:p.x,cy:p.y,placement:{kind:'ceiling'}};
    return {furniture:ceilingFits(candidate,ctx) ? candidate : null,error:'fit'};
  }
  const {placement,onSurface} = surfaceTarget(f,ctx,[p.x,p.y]);
  return {furniture:placement ? {...f,placement} : null,error:onSurface ? 'fit' : 'target'};
}

function furnitureDragTarget(f,p,d){
  if (!['wall','recess'].includes(d.targetMode)) return targetOnPlan(f,p);
  const mount = f.placement;
  const place = d.targetMode === 'recess' ? recessPlacement : wallPlacement;
  const placement = place(f,currentPlacements(),mount.wallId,[p.x-d.ox,p.y-d.oy],mount.side,mount.bottom);
  return { furniture:placement ? {...f,placement} : null, error:'fit' };
}

function bindFurnPanel(f){
  const upd = (fn) => mutate(() => { const g = getF(f.id); if (g) fn(g); });
  const num = (id, fn) => $(id).onchange = e => { const v = parseFloat(e.target.value); if (!isNaN(v)) upd(g => fn(g, v)); };
  if ($('#fCategory')) $('#fCategory').onchange = e => {
    if (e.target.value === '') return;
    const preset = itemCategory(f)?.items[+e.target.value];
    if (!preset) return;
    const [type,name] = preset;
    upd(g => {
      const ctx = currentPlacements();
      const record = catalogCards.get(preset);
      const next = {...g,type,name,assetRef:record && templateRef(record)};
      const height = furnitureHeight(g,ctx.ceiling);
      if (furnitureHeight(next,ctx.ceiling) !== height){
        next.height = Math.max(usesWorktopHeight(type) ? 50 : 1,height);
      }
      if (next.placement && resolvedPlacement(next,ctx).kind !== next.placement.kind) next.placement = undefined;
      if (!allApplianceTypes.has(type)) delete next.floorClearance;
      Object.assign(g,next);
    });
  };
  $('#fName').onchange = e => upd(g => g.name = e.target.value.trim() || g.name);
  num('#fW', (g,v) => g.w = Math.max(50, Math.round(v)));
  num('#fD', (g,v) => g.d = Math.max(50, Math.round(v)));
  if ($('#fHeight')) $('#fHeight').onchange = e => {
    const value = e.target.valueAsNumber;
    const min = usesWorktopHeight(f.type) ? 50 : 1;
    const height = Math.max(min, Math.round(value));
    if (Number.isFinite(value) && placementHeightFits(f,height,currentPlacements())) upd(g => g.height = height);
    else {
      e.target.value = e.target.defaultValue;
      if (Number.isFinite(value)) toast(tr('高度超出当前安装空间','The height exceeds the available installation space.'),'error');
    }
  };
  num('#fX', (g,v) => repositionCoordinate(g,'cx',v)); num('#fY', (g,v) => repositionCoordinate(g,'cy',v)); num('#fR', (g,v) => rotateFurniture(g,v));
  $('#fC').onchange = e => upd(g => g.color = e.target.value);
  document.querySelectorAll<HTMLInputElement>('#panel [data-wall-distance]:not([readonly])').forEach(input => {
    input.onchange = () => {
      const next = moveByWallDistance(f,input.dataset.wallDistance as WallDirection,input.valueAsNumber,
        wallDistanceOutlines(),currentPlacements());
      if (next) upd(g => Object.assign(g,next));
      else {
        input.value = input.defaultValue;
        toast(tr('该距离超出可移动范围','That distance is outside the available movement range.'),'error');
      }
    };
  });
  $('#aRot').onclick = () => rotateSel(90);
  $('#aDup').onclick = duplicateSel;
  $('#aDel').onclick = deleteSel;
  $('#aTop').onclick = () => mutate(() => { const i = state.furniture.findIndex(g => g.id===f.id); state.furniture.push(...state.furniture.splice(i,1)); });
  $('#aBot').onclick = () => mutate(() => { const i = state.furniture.findIndex(g => g.id===f.id); state.furniture.unshift(...state.furniture.splice(i,1)); });
  $('#back').onclick = () => select(null);
  if ($('#placeSurface')) $('#placeSurface').onclick = () => void beginPlacement(f,'surface');
  if ($('#placeRecess')) $('#placeRecess').onclick = () => void beginPlacement(f,'recess');
  if ($('#placeWall')) $('#placeWall').onclick = () => void beginPlacement(f,'wall');
  if ($('#placeFloor')) $('#placeFloor').onclick = () => void beginPlacement(f,'floor');
  document.querySelectorAll<HTMLInputElement>('#panel [data-mount-axis]').forEach(input => {
    input.onchange = () => {
      const placement = moveByMountClearance(f,input.dataset.mountAxis as MountAxis,input.valueAsNumber,currentPlacements());
      if (placement) upd(g => g.placement = placement);
      else { input.value = input.defaultValue; reportPlacementFailure(f.placement.kind,'fit'); }
    };
  });
  const clearance = $('#fFloorClearance');
  if (clearance) clearance.onchange = e => {
    const target = e.target.valueAsNumber;
    if (!Number.isFinite(target)){ e.target.value = e.target.defaultValue; return; }
    const ctx = currentPlacements();
    const natural = resolvedPlacement({ ...f, floorClearance: 0 }, ctx).base;
    const height = usesCeiling(f.type) ? ceilingItemHeight(f) : furnitureHeight(f,ctx.ceiling);
    const base = Math.max(0, Math.min(Math.round(target), ctx.ceiling-height));
    const offset = Math.round(base-natural);
    const pose = resolvedPlacement({ ...f, floorClearance: offset }, ctx);
    if (pose.kind !== resolvedPlacement(f,ctx).kind){
      e.target.value = e.target.defaultValue;
      toast(tr('高度超出当前安装空间','The height exceeds the available installation space.'),'error');
      return;
    }
    upd(g => g.floorClearance = offset);
  };
}

/* ======================= 操作 ======================= */
function select(sel, extend = false){
  if (placementDraft && sel?.id !== placementDraft.id) cancelPlacementTarget();
  wallDetach = null;
  if (!extend || sel?.kind !== 'wall' || ui.sel?.kind !== 'wall') wallSelection.clear();
  else wallSelection.add(ui.sel.id);
  if (sel?.kind === 'wall'){
    if (extend && wallSelection.has(sel.id)){
      wallSelection.delete(sel.id);
      const last = [...wallSelection].at(-1);
      sel = last ? {kind:'wall',id:last} : null;
    } else wallSelection.add(sel.id);
  }
  ui.sel = sel; renderMeasure(); renderSel(); renderPanel();
}
function repositionCoordinate(f,key,value){
  f[key] = value;
  if (window.desktop && usesCeiling(f.type)) f.placement = {kind:'ceiling'};
}
function rotateFurniture(f,angle){
  if (window.desktop && ['wall','recess'].includes(f.placement?.kind)) return;
  if (window.desktop && f.placement?.kind === 'surface'){
    if (['tv','dryer'].includes(f.type)) return;
    f.placement = {...f.placement,rot:norm(f.placement.rot + angle-f.rot)};
  }
  f.rot = norm(angle);
}
function rotateSel(d){ if (ui.sel?.kind==='furn') mutate(() => { const f = getF(ui.sel.id); rotateFurniture(f,f.rot + d); }); }
function restoreHistory(action){
  cancelPlacementTarget();
  wallDetach = null; wallSelection.clear();
  const projectChanged = action();
  if (window.desktop){
    renderDims(); renderFloorBar();
    if (projectChanged){ prepareLibForLevel(); buildLib(); fitView(); }
  }
}
const undo = () => restoreHistory(undoState);
const redo = () => restoreHistory(redoState);

function applyPlanTransform(transform: PlanTransform){
  const project = getProject();
  if (project.levels.some(usesLegacyShell) && !confirm(tr(
    '镜像或旋转前需要将示例户型转成可编辑户型。飘窗会简化，操作可以撤销。继续？',
    'Convert the sample to an editable plan before transforming it? Bay windows will be simplified. You can undo this change.'
  ))) return;
  const before = snapProject();
  const next = structuredClone(project);
  next.levels.find(level => level.id === next.activeLevelId)!.plan = structuredClone(state);
  transformProject(next,transform);
  setTool('select');
  ui.sel = null;
  project.levels = next.levels;
  setProjectDoc(project);
  const level = getLevel();
  replaceState(fixState(level.plan,level.shell.rooms));
  prepareLibForLevel(); buildLib(); renderDims(); fitView(); renderAll();
  commit(before); updateHeader();
}
function deleteSel(){
  cancelPlacementTarget();
  if (ui.sel?.kind==='furn'){ const id = ui.sel.id; ui.sel = null; mutate(() => state.furniture = state.furniture.filter(f => f.id !== id)); }
  else if (ui.sel?.kind === 'measure'){
    const index = +ui.sel.id;
    ui.sel = null;
    mutate(() => state.measures.splice(index, 1));
  }
  else if (ui.sel?.kind==='wall' || ui.sel?.kind==='opening'){ const sel = ui.sel; ui.sel = null; deleteStructural(sel.kind, sel.id); }
}
let copiedFurniture = null;
const selectedFurniture = () => ui.sel?.kind === 'furn' ? getF(ui.sel.id) : null;

export function cloneFurniture(f){
  return {...structuredClone(f), id:uid()};
}

function pasteFurniture(f){
  const n = cloneFurniture(f);
  const ctx = currentPlacements();
  const [w,d] = footprint(f);
  if (window.desktop && f.placement?.kind === 'surface'){
    const host = ctx.furniture.get(f.placement.hostId);
    if (host){
      n.placement = [[w+30,0],[-w-30,0],[0,d+30],[0,-d-30]].map(([dx,dy]) =>
        ({...f.placement,x:f.placement.x+dx,y:f.placement.y+dy})).find(placement =>
        resolvedPlacement({...n,placement},ctx).kind === 'surface');
    }
  } else if (window.desktop && ['wall','recess'].includes(f.placement?.kind)){
    const wall = ctx.walls.get(f.placement.wallId);
    const step = wall ? (w+60)/wallLength(wall) : 1;
    n.placement = [step,-step].map(dt => ({...f.placement,t:f.placement.t+dt})).find(placement =>
      resolvedPlacement({...n,placement},ctx).kind === f.placement.kind);
  } else if (f.placement?.kind === 'ceiling'){
    const offset = Math.max(w,d)+50;
    const target = [[offset,0],[-offset,0],[0,offset],[0,-offset]].find(([dx,dy]) =>
      ceilingFits({...n,cx:n.cx+dx,cy:n.cy+dy},ctx));
    if (target) { n.cx += target[0]; n.cy += target[1]; }
    else delete n.placement;
  }
  if (!window.desktop){
    n.cx += 200; n.cy += 200;
  } else if (!['surface','wall','recess','ceiling'].includes(n.placement?.kind)){
    const {hw,hh} = aabb(n);
    const step = (2*hw+80);
    const neighbours = state.furniture.filter(item => item.id !== n.id && Math.abs(item.cy-n.cy) < aabb(item).hh+hh);
    while (neighbours.some(item => Math.abs(n.cx+step-item.cx) < aabb(item).hw+hw+1)) n.cx += step;
    n.cx += step;
  }
  cancelPlacementTarget();
  ui.sel = {kind:'furn', id:n.id}; mutate(() => state.furniture.push(n));
}
function duplicateSel(){
  const f = selectedFurniture();
  if (f) pasteFurniture(f);
}
function libraryFurniture(it,x,y){
  const [type,name,w,d,color] = it;
  const f = F(type,name,Math.round(x/10)*10,Math.round(y/10)*10,w,d,0,color);
  const record = catalogCards.get(it);
  if (record && templateRef(record)){
    f.assetRef = record.ref;
    const item = record.item;
    if (item.kind === 'object' && (item.model || item.dimensions[2] !== Math.round(defaultFurnitureHeight(f)))) {
      f.height = item.dimensions[2];
    }
  }
  return f;
}
function addItem(it, x, y, candidate = null){
  if (window.desktop && ui.tool !== 'select') setTool('select');
  const [type,name,w,d] = it, f = candidate ?? libraryFurniture(it,x,y);
  if (!f.placement && !(window.desktop && usesCeiling(type))) pushOut(f);
  cancelPlacementTarget();
  ui.sel = {kind:'furn', id:f.id};
  mutate(() => type==='rug' ? state.furniture.unshift(f) : state.furniture.push(f));
  toast(tr(`已添加「${name}」${w}×${d}`, `Added "${nm(name)}" ${w}×${d}`));
}
function toggleWall(id){
  const idx = WALL_IDS.indexOf(id);
  const w = idx >= 0 ? WALLS[idx] : undefined;
  if (!w) return;
  if (w[4]==='b') return toast(tr('承重墙（黑色）不可拆除', 'Load-bearing walls (black) cannot be removed'), 'error');
  if (w[4]==='e') return toast(tr('外墙属于建筑外围护结构，不建议拆除', 'Exterior walls are part of the building envelope and should not be removed'), 'error');
  const on = state.demolished.includes(id);
  mutate(() => state.demolished = on ? state.demolished.filter(x => x!==id) : [...state.demolished, id]);
  toast(on ? tr('已恢复墙体', 'Wall restored') : tr(`已标记拆除 ${Math.max(w[2]-w[0], w[3]-w[1])} mm 墙体`, `Marked ${Math.max(w[2]-w[0], w[3]-w[1])} mm of wall for removal`));
  return true;
}

function setTool(t){
  cancelPlacementTarget();
  wallDetach = null; wallSelection.clear();
  libraryAsset = null;
  if (drag?.kind === 'measure') drag = null;
  if (wallDraft || openingDraft || roomDraft || holeDraft){
    wallDraft = openingDraft = roomDraft = holeDraft = null;
    clearDrawPreview();
  }
  ui.tool = t; ui.mA = null; ui.mCur = null;
  if (t === 'wall' || t === 'opening'){ ui.sel = null; }
  svg.setAttribute('class', 'tool-' + t);
  document.querySelectorAll('#tools .btn').forEach(b => {
    const active = b.dataset.tool === t;
    b.classList.toggle('on',active);
    if (window.desktop) b.setAttribute('aria-pressed',String(active));
  });
  syncModeHint();
  syncDrawOpts(); syncArchActive();
  renderMeasure(); renderSel(); renderPanel();
}

export function activateTool(t: Tool){
  if (window.desktop && is3D() && t !== 'select') return;
  setTool(window.desktop && toolUse === 'repeat' && ui.tool === t ? 'select' : t);
}

function finishTool(returnOnWeb = false){
  if (window.desktop ? toolUse === 'once' : returnOnWeb) setTool('select');
}

function finishMeasurement(a,b){
  ui.mA = ui.mCur = null;
  if (Math.hypot(b.x-a.x,b.y-a.y) > 20){
    mutate(() => state.measures.push({a,b}));
    finishTool();
  }
}
function syncModeHint(){
  const h = $('#modehint');
  if (window.desktop){ h.textContent = ''; h.classList.remove('show'); return; }
  const hints = {select:'',
    measure:COARSE ? tr('按住拖出测量线，或依次点两点 · 靠近墙面自动吸附 · 点「选择」退出', 'Hold and drag a line, or tap two points · snaps to walls · tap "Select" to exit')
      : tr('点击两点（或按住拖动）测量距离 · 靠近墙面自动吸附 · Shift 锁定水平/垂直 · Esc 取消', 'Click two points (or drag) to measure · snaps to walls · Shift locks horizontal/vertical · Esc cancels'),
    demolish:tr('点击灰色非承重墙标记拆除，再次点击恢复 · 黑色承重墙不可拆', 'Click a grey non-bearing wall to remove it, click again to restore · black bearing walls cannot be removed')};
  const msg = hints[ui.tool] || ''; h.textContent = msg; h.classList.toggle('show', !!msg);
}

/* ======================= 视图 ======================= */
function applyView(){
  const W = svg.clientWidth, H = svg.clientHeight;
  svg.setAttribute('viewBox', `${view.x0} ${view.y0} ${W/view.s} ${H/view.s}`);
  const ratio = 1/(view.s*PX_MM);
  $('#ratio').textContent = '1:' + Math.round(ratio);
  const nice = [100,200,500,1000,2000,5000].find(v => v*view.s >= 60) || 5000;
  $('#sbBar').style.width = nice*view.s + 'px';
  $('#sbText').textContent = nice >= 1000 ? `${nice/1000} m` : `${nice} mm`;
  renderSel(); renderMeasure();
}
function fitView(){
  const W = svg.clientWidth, H = svg.clientHeight;
  if (!W || !H) return;                       // hidden (gallery) — fit after show
  view.s = Math.min(W/BOUNDS.w, H/BOUNDS.h);
  view.x0 = BOUNDS.x - (W/view.s - BOUNDS.w)/2; view.y0 = BOUNDS.y - (H/view.s - BOUNDS.h)/2;
  applyView();
}
function zoomAt(ns, mx, my){
  ns = Math.max(.012, Math.min(2, ns));
  const px = view.x0 + mx/view.s, py = view.y0 + my/view.s;
  view.s = ns; view.x0 = px - mx/ns; view.y0 = py - my/ns; applyView();
}
const zoomCenter = k => zoomAt(view.s*k, svg.clientWidth/2, svg.clientHeight/2);
const setRatio = r => zoomAt(1/(r*PX_MM), svg.clientWidth/2, svg.clientHeight/2);

function toMM(e){
  const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}

/* ======================= 指针交互 ======================= */
let drag = null, pinch = null;
const touches = new Map();                     // 当前按在平面图上的手指
const svgXY = (x, y) => { const r = svg.getBoundingClientRect(); return [x - r.left, y - r.top]; };
function pinchInfo(){
  const [a, b] = [...touches.values()];
  return {d:Math.max(1, Math.hypot(b.x-a.x, b.y-a.y)), c:svgXY((a.x+b.x)/2, (a.y+b.y)/2)};
}
// 结束当前拖动：移动过的家具记入撤销栈
function endDrag(cancel){
  const d = drag; drag = null; svg.classList.remove('panning');
  if (!d) return;
  if (d.kind === 'measure'){
    if (cancel){ ui.mA = ui.mCur = null; renderMeasure(); return; }
    if (d.moved && ui.mA && ui.mCur && Math.hypot(ui.mCur.x-ui.mA.x, ui.mCur.y-ui.mA.y) > 20){
      finishMeasurement(ui.mA,ui.mCur);
    }
    renderMeasure(); return;                   // 没拖动：保留起点，等第二次点击
  }
  if (d.kind === 'pan'){
    if (!cancel && !d.moved && ui.tool === 'select') select(d.room ? {kind:'room', id:d.room} : null);
    return;
  }
  if (d.moved){
    const f = d.copyItem ?? getF(d.id);
    planPlacementPreview = null;
    if (!f) { renderAll(); return; }
    if (window.desktop && (cancel || (d.targetMode && !d.candidate && (!d.allowFreePlacement || d.error === 'fit')))){
      if (!d.copy) Object.assign(f,d.initial);
      if (!cancel) reportPlacementFailure(d.targetMode,'fit');
    } else {
      if (d.candidate) Object.assign(f,d.candidate);
      if (d.copyItem){
        state.furniture.push(f);
        ui.sel = {kind:'furn',id:f.id};
      }
      commit(d.before);
    }
    renderAll();
  }
}

/* ======================= 户型结构编辑 ======================= */
const wallOpts = { thickness: 120, height: DEFAULT_STOREY_HEIGHT, kind: 'n', ortho: true };
const openingOpts = { kind: 'door', entry: false, leaf: true, sill: undefined, head: undefined, fullHeight:false };
let openingDraft = null;
let activeOpeningPreset: string | undefined;
let activeWallPreset: string | undefined;
let activeSpacePreset: string | undefined;
let wallDraft = null;        // { start, end }
let holeDraft = null;        // { start, end }
let roomDraft = null;        // { start, end }
let wallGesture = null;      // { kind, wallId, before, ... }
type WallEndpoint = { wall: WallSeg; end: WallEnd };
const wallSelection = new Set<string>();
let wallDetach: WallEndpoint[] | null = null;

function drawingWalls(): WallSeg[]{
  return isLegacyShell() ? [...currentPlacements().walls.values()] : shellNow().walls;
}
let openingGesture = null;   // { id, wallId, before, ... }
let drawLayer = null;

function ensureDrawLayer(){
  drawLayer = svg.querySelector('#gDraw');
  if (!drawLayer){
    drawLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    drawLayer.id = 'gDraw';
    svg.insertBefore(drawLayer, svg.querySelector('#gSel'));
  }
  return drawLayer;
}

function snapWallPoint(p, start, free){
  const tol = 14 / view.s;
  let x = Math.round(p.x / 10) * 10, y = Math.round(p.y / 10) * 10;
  let best = tol, joint = false;
  const ortho = start && wallOpts.ortho && !free;
  for (const wall of shellNow().walls){
    for (const q of [wall.a,wall.b]){
      const d = Math.hypot(q[0]-p.x,q[1]-p.y);
      const aligned = !ortho || q[0] === start.x || q[1] === start.y;
      if (aligned && d < best){ best = d; x = q[0]; y = q[1]; joint = true; }
    }
  }
  if (!joint){
    for (const wall of shellNow().walls){
      const hit = projectToWall(wall,[p.x,p.y]);
      if (hit.dist < best){ best = hit.dist; x = hit.point[0]; y = hit.point[1]; }
    }
    if (ortho){
      if (Math.abs(x-start.x) > Math.abs(y-start.y)) y = start.y;
      else x = start.x;
    }
  }
  return { x: Math.round(x), y: Math.round(y) };
}

function renderDrawPreview(){
  const g = ensureDrawLayer();
  if (openingDraft){
    const { shell, wall, start, end } = openingDraft;
    const { presetWidth, dragged } = openingDraft;
    const half = presetWidth / 2 / wallLength(wall);
    const span = presetWidth && !dragged ? openingFromDrag(shell,wall,start-half,start+half) : openingFromDrag(shell,wall,start,end);
    if (!span.width){ g.innerHTML = ''; return; }
    const [x,y] = pointAt(wall,span.t), k = 1 / view.s;
    const color = span.error ? '#a84437' : '#39758a';
    g.innerHTML = `<polygon points="${ptsAttr(wallSegmentOutline(wall,span.t0,span.t1))}" fill="${color}" fill-opacity=".28"
      stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke"/>
      <text x="${x}" y="${y-12*k}" text-anchor="middle" font-size="${13*k}" font-weight="600" fill="${color}"
        stroke="#fff" stroke-width="${3*k}" paint-order="stroke">${Math.round(span.width)} mm</text>` +
      (window.desktop ? wallDistancesSVG(openingGuideDistances(wall,span.t0,span.t1,shell),k) : '');
    return;
  }
  if (holeDraft || roomDraft){
    const d = holeDraft || roomDraft;
    const { start, end } = d;
    const x0 = Math.min(start.x, end.x), y0 = Math.min(start.y, end.y);
    const w0 = Math.abs(end.x - start.x), h0 = Math.abs(end.y - start.y);
    const k = 1 / view.s, fs = 12 * k;
    const label = roomDraft ? tr('房间', 'Room') : '';
    g.innerHTML = `<rect x="${x0}" y="${y0}" width="${w0}" height="${h0}" fill="rgba(181,101,58,.12)" stroke="#b5653a" stroke-width="1.5" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"/>
      <text x="${x0 + w0/2}" y="${y0 + h0/2}" font-size="${fs}" text-anchor="middle" fill="#b5653a" font-weight="600" stroke="#fff" stroke-width="${3*k}" paint-order="stroke">${label ? label + ' ' : ''}${Math.round(w0)} × ${Math.round(h0)}</text>` +
      (window.desktop && w0 && h0 ? wallDistancesSVG(outlineWallDistances([x0+w0/2,y0+h0/2],R(x0,y0,x0+w0,y0+h0),wallDistanceOutlines()),k) : '');
    return;
  }
  if (!wallDraft){ g.innerHTML = ''; return; }
  const { start, end } = wallDraft;
  const len = Math.hypot(end.x - start.x, end.y - start.y);
  if (len < 1){ g.innerHTML = ''; return; }
  const temp = { id:'draft', a:[start.x,start.y], b:[end.x,end.y], thickness: wallOpts.thickness, height: wallOpts.height, kind: wallOpts.kind };
  const poly = wallSegmentOutline(temp, 0, 1);
  const k = 1 / view.s;
  const fs = 12 * k;
  const mid = [(start.x+end.x)/2, (start.y+end.y)/2];
  g.innerHTML = `<polygon points="${ptsAttr(poly)}" fill="rgba(181,101,58,.25)" stroke="#b5653a" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
    <text x="${mid[0]}" y="${mid[1] - 6*k}" font-size="${fs}" text-anchor="middle" fill="#b5653a" font-weight="600"
      stroke="#fff" stroke-width="${3*k}" paint-order="stroke">${Math.round(len)} mm</text>` +
    (window.desktop ? wallDistancesSVG(outlineWallDistances(mid,poly,wallDistanceOutlines()),k) : '');
}

function clearDrawPreview(){ if (drawLayer) drawLayer.innerHTML = ''; }

function applyShellInPlace(){
  applyLevel(getLevel());
  renderRooms(); renderWalls(); renderOpenings(); renderDims(); renderLabels(); renderSel();
}

function regenerateRooms(sh){
  const res = rebuildRoomOutlines(sh,state.rooms);
  sh.bounds = roomBounds(sh);
  Object.keys(state.rooms).forEach(k => delete state.rooms[k]);
  Object.assign(state.rooms, res.states);
  return res;
}

function commitShellGesture(before){
  const sh = getLevel().shell;
  regenerateRooms(sh);
  applyLevel(getLevel());
  commit(before);
  renderDims(); renderAll();
}

function wallDragEnds(wall: WallSeg, kind: string){
  const anchors = kind === 'wall-a' ? ['a'] : kind === 'wall-b' ? ['b'] : kind === 'wall-body' ? wallEnds : [];
  const walls = shellNow().walls;
  return anchors.map(end => wallJointEnds(walls,wall,end).map(joint => ({
    ...joint, original:[...joint.wall[joint.end]]
  })));
}

function moveWallFromDrag(shell: ShellDoc, gesture, event: PointerEvent){
  let dx = (event.clientX-gesture.sx)/view.s, dy = (event.clientY-gesture.sy)/view.s;
  const moving = gesture.ends.flat();
  if (!event.shiftKey && ui.layers.wallSnap){
    const limit = Math.min(160,9/view.s);
    let closest = limit, offset: Point | null = null;
    for (const [start] of gesture.ends){
      if (!start) continue;
      for (const wall of shell.walls){
        if (moving.some(item => item.wall === wall)) continue;
        for (const end of wallEnds){
          const x = wall[end][0]-start.original[0]-dx, y = wall[end][1]-start.original[1]-dy;
          const distance = Math.hypot(x,y);
          if (distance < closest){ closest = distance; offset = [x,y]; }
        }
      }
    }
    if (offset){ dx += offset[0]; dy += offset[1]; }
  }
  const updates = new Map<WallSeg, WallSeg>();
  for (const {wall,end,original} of moving){
    const next = updates.get(wall) ?? {...wall};
    next[end] = [Math.round(original[0]+dx),Math.round(original[1]+dy)];
    updates.set(wall,next);
  }
  if ([...updates.values()].every(wall => wallEndpointsFit(shell,wall))){
    for (const [wall,next] of updates){
      wall.a = next.a;
      wall.b = next.b;
    }
  }
}

function wallJoinAction(primary: WallSeg, selected: WallSeg[]){
  const walls = shellNow().walls;
  const ends = wallEnds.map(end => ({wall:primary,end}));
  const other = selected.find(wall => wall !== primary);
  if (selected.length !== 1 && selected.length !== 2) return null;
  const detach = ends.filter(({wall,end}) => wallJointEnds(walls,wall,end).some(joint =>
    other ? joint.wall === other : joint.wall !== wall));
  if (detach.length) return {mode:'detach',ends:detach};
  if (!other) return null;
  const pairs = [primary,other].flatMap((wall,i) => wallEnds.flatMap(end =>
    wallJointEnds(walls,wall,end).length > 1 ? [] : wallEnds.map(targetEnd => {
      const target = i ? primary : other;
      return {wall,end,target,targetEnd,distance:Math.hypot(wall[end][0]-target[targetEnd][0],wall[end][1]-target[targetEnd][1])};
    })));
  pairs.sort((a,b) => a.distance-b.distance);
  return {mode:'bind',pairs};
}

function applyWallJoin(action, end?: WallEndpoint){
  const before = snap(), shell = shellNow();
  if (action.mode === 'detach' && action.ends.length > 1 && !end){
    const pickEnd = () => {
      wallDetach = wallDetach ? null : action.ends;
      renderSel(); renderFab();
    };
    if (is3D()) void setView('2d').then(pickEnd);
    else pickEnd();
    return;
  }
  const endpoint = end ?? action.ends?.[0];
  const changed = action.mode === 'detach'
    ? detachWallEnd(shell,endpoint.wall.id,endpoint.end)
    : action.pairs.some(({wall,end,target,targetEnd}) => bindWallEnds(shell,wall.id,end,target.id,targetEnd));
  if (!changed){
    toast(tr('无法连接这两面墙，请检查墙长及门窗位置','These walls could not be joined. Check their lengths and openings.'),'error');
    return;
  }
  wallDetach = null;
  commitShellGesture(before);
}

function mutateShell(fn){
  const before = snap();
  let sh;
  if (isLegacyShell()){
    if (!confirm(tr('将示例户型转换为可编辑户型？\n（飘窗会简化为普通窗，建议先复制一份项目）', 'Convert the sample plan to an editable plan?\n(Bay windows become regular windows; consider duplicating the project first.)'))) return null;
    const level = getLevel();
    const previous = window.desktop && currentPlacements();
    sh = convertLegacyShell(level.storeyHeight);
    getLevel().shell = sh;
    if (previous) reanchorDemoMounts(previous,currentPlacements());
    applyLevel(getLevel());
  } else {
    sh = structuredClone(shellNow());
  }
  const ret = fn(sh);
  sh.edited = true;
  getLevel().shell = sh;
  regenerateRooms(sh);
  applyLevel(getLevel());
  buildLib();
  commit(before);
  renderDims(); renderAll();
  return ret;
}

function deleteStructural(kind, id){
  const removed = mutateShell(sh => kind === 'wall' ? removeWall(sh, id) : removeOpening(sh, id));
  select(null);
  return removed;
}

function wallPanel(w){
  const arc = arcInfo(w);
  const len = wallLength(w);
  const chord = Math.round(Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]));
  return `<section><h3>${tr('墙体属性','Wall')}</h3>
    <div class="form">
      <label class="full">${tr('墙体类型','Wall type')}<select id="wKind">
        ${[['e',tr('外墙','Exterior')],['n',tr('隔墙（非承重）','Partition (non-bearing)')],['b',tr('承重墙','Load-bearing')],['low',tr('矮墙','Half wall')]]
          .map(([k,n]) => `<option value="${k}" ${w.kind===k?'selected':''}>${n}</option>`).join('')}
      </select></label>
      <label>${tr('长度（弦长）','Length (chord)')} (mm)<input type="number" id="wLength" value="${chord}" min="100" step="10"></label>
      ${arc ? `<label>${tr('弧长','Arc length')}<input value="${Math.round(len)} mm" disabled></label>` : ''}
      <label>${tr('厚度','Thickness')} (mm)<input type="number" id="wThick" value="${w.thickness}" min="10" step="10"></label>
      <label>${tr('墙高','Height')} (mm)<input type="number" id="wHeight" value="${w.height}" min="200" step="50"></label>
      ${arc ? `<label>${tr('矢高','Sagitta')} (mm)<input type="number" id="wSag" value="${Math.round(w.arcSagitta)}" step="50"></label>
        <label>${tr('半径','Radius')}<input value="${Math.round(arc.r)} mm" disabled></label>` : ''}
    </div>
    <div class="actions">
      <button class="btn" id="wDoor">${tr('添加门','Add door')}</button>
      <button class="btn" id="wWindow">${tr('添加窗','Add window')}</button>
      ${arc ? `<button class="btn" id="wStraight">${tr('拉直','Straighten')}</button>` : ''}
      <button class="btn danger" id="wDel">${tr('删除墙','Delete wall')}</button>
      <button class="btn" id="back">${tr('← 返回','← Back')}</button>
    </div></section>`;
}
function bindWallPanel(w){
  $('#wLength').onchange = e => { const v = +e.target.value; if (v >= 100) mutateShell(sh => { setWallLength(sh, w.id, v); }); };
  $('#wThick').onchange = e => { const v = +e.target.value; if (v > 0) mutateShell(sh => { const x = sh.walls.find(y => y.id === w.id); if (x) x.thickness = Math.max(10, Math.round(v)); }); };
  $('#wHeight').onchange = e => { const v = +e.target.value; if (v > 0) mutateShell(sh => { setWallHeight(sh, w.id, v); }); };
  if ($('#wSag')) $('#wSag').onchange = e => { const v = +e.target.value; mutateShell(sh => { setWallProps(sh, w.id, { arcSagitta: v }); }); };
  $('#wKind').onchange = e => { const v = e.target.value; mutateShell(sh => { setWallKind(sh, w.id, v); }); };
  $('#wDoor').onclick = () => handleArch('door');
  $('#wWindow').onclick = () => handleArch('window');
  if ($('#wStraight')) $('#wStraight').onclick = () => mutateShell(sh => { setWallProps(sh, w.id, { arcSagitta: 0 }); });
  $('#wDel').onclick = () => deleteStructural('wall', w.id);
  $('#back').onclick = () => select(null);
}

function openingDistanceFields(w: WallSeg, o){
  const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1];
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const labels = horizontal ? [tr('距墙左端','From left wall end'),tr('距墙右端','From right wall end')]
    : [tr('距墙上端','From top wall end'),tr('距墙下端','From bottom wall end')];
  const ends = (horizontal ? dx : dy) >= 0 ? wallEnds : ['b','a'] as const;
  const distances = openingEndDistances(w,o);
  return ends.map((end,i) =>
    `<label>${labels[i]} (mm)<input type="number" data-opening-end="${end}" value="${Math.round(distances[end])}" min="0" step="1"></label>`).join('');
}

function openingPanel(o){
  const w = shellNow().walls.find(x => x.id === o.wallId);
  const kindName = o.kind === 'door'
    ? (o.leaf === false ? tr('门洞（无门）','Doorway (no leaf)') : tr('门','Door'))
    : o.kind === 'window' ? tr('窗户','Window')
      : o.kind === 'slide' ? tr('推拉门','Slider')
        : o.fullHeight ? tr('通高连通口','Full-height Passage') : tr('连通口（带过梁）','Passage with Lintel');
  return `<section><h3>${tr('门窗属性','Opening')}</h3>
    <div class="form">
      <label>${tr('类型','Type')}<input value="${kindName}" disabled></label>
      <label>${tr('宽度','Width')} (mm)<input type="number" id="oWidth" value="${Math.round(o.width)}" min="300" step="10"></label>
      ${w ? openingDistanceFields(w,o) : ''}
      ${o.kind === 'window' ? `<label>${tr('窗台高','Sill')} (mm)<input type="number" id="oSill" value="${Math.round(o.sill ?? 900)}" min="0" step="50"></label>` : ''}
      ${o.fullHeight ? `<label>${tr('洞口高','Head')} (mm)<input value="${w?.height ?? o.head}" disabled></label>` :
        `<label>${tr('洞口高','Head')} (mm)<input type="number" id="oHead" value="${Math.round(o.head ?? 2100)}" min="300" step="50"></label>`}
    </div>
    <div class="actions">
      ${o.kind === 'door' ? `<button class="btn" id="oEntry">${o.entry ? tr('取消入户','Unset entry') : tr('设为入户门','Set as entry')}</button>
        <button class="btn" id="oLeaf">${o.leaf === false ? tr('装上门扇','Add door leaf') : tr('去掉门扇（改门洞）','Remove leaf (make doorway)')}</button>
        <button class="btn" id="oHinge">${tr('翻转铰链','Flip hinge')}</button>
        <button class="btn" id="oSwing">${tr('翻转开向','Flip swing')}</button>` : ''}
      ${!o.fullHeight && (o.kind === 'passage' || (o.kind === 'door' && o.leaf === false))
        ? `<button class="btn" id="oFullHeight">${tr('改为通高连通口','Convert to full-height passage')}</button>` : ''}
      <button class="btn danger" id="oDel">${tr('删除','Delete')}</button>
      <button class="btn" id="back">${tr('← 返回','← Back')}</button>
    </div>
    <div class="muted" style="font-size:11px;margin-top:8px">${w ? tr('宿主墙：','On wall: ') + Math.round(wallLength(w)) + ' mm' : ''}</div></section>`;
}
function bindOpeningPanel(o){
  const upd = (patch) => mutateShell(sh => setOpeningProps(sh, o.id, patch));
  $('#oWidth').onchange = e => mutateShell(sh => setOpeningWidth(sh, o.id, +e.target.value));
  document.querySelectorAll<HTMLInputElement>('#panel [data-opening-end]').forEach(input => {
    input.onchange = () => {
      const before = snap();
      if (setOpeningEndDistance(shellNow(),o.id,input.dataset.openingEnd as WallEnd,input.valueAsNumber)){
        commitShellGesture(before);
      } else {
        input.value = input.defaultValue;
        toast(tr('无法移动门窗，请保留两端墙垛并避开其他洞口','Leave wall space at both ends and avoid overlapping other openings.'),'error');
      }
    };
  });
  if ($('#oSill')) $('#oSill').onchange = e => upd({ sill: +e.target.value });
  if ($('#oFullHeight')) $('#oFullHeight').onclick = () => upd({ kind:'passage', fullHeight:true });
  if ($('#oHead')) $('#oHead').onchange = e => upd({ head: +e.target.value });
  if ($('#oEntry')) $('#oEntry').onclick = () => upd({ entry: !o.entry });
  if ($('#oLeaf')) $('#oLeaf').onclick = () => upd({ leaf: o.leaf === false ? true : false });
  if ($('#oHinge')) $('#oHinge').onclick = () => upd({ hinge: o.hinge === 'end' ? 'start' : 'end' });
  if ($('#oSwing')) $('#oSwing').onclick = () => upd({ swing: (o.swing ?? 1) === 1 ? -1 : 1 });
  $('#oDel').onclick = () => deleteStructural('opening', o.id);
  $('#back').onclick = () => select(null);
}

function syncDrawOpts(){
  const bar = $('#drawOpts');
  if (!bar) return;
  const show = ui.tool === 'wall' || ui.tool === 'opening' || ui.tool === 'hole' || ui.tool === 'room' || ui.tool === 'measure';
  bar.style.display = show ? 'flex' : 'none';
  if (!show) return;
  const done = `<button class="btn draw-done" id="drawDone">${tr('完成','Done')}</button>`;
  const bindDone = () => { const b = $('#drawDone'); if (b) b.onclick = () => setTool('select'); };
  if (ui.tool === 'measure'){
    bar.innerHTML = `<span>${tr('选取两个点，或按住拖动','Pick two points or drag to measure')}</span>` + done;
    bindDone();
    return;
  }
  if (ui.tool === 'hole' || ui.tool === 'room'){
    bar.innerHTML = (ui.tool === 'hole'
      ? `<b>${tr('楼板开洞','Floor opening')}</b>`
      : `<b>${tr('房间','Room')}</b>`) + done;
    bindDone();
    syncArchActive();
    return;
  }
  if (ui.tool === 'wall'){
    bar.innerHTML = `<b>${tr('墙体','Wall')}</b>
      <select id="dwKind">
        ${[['n',tr('非承重 120','Non-bearing 120')],['b',tr('承重 240','Bearing 240')],['e',tr('外墙 240','Exterior 240')],['low',tr('矮墙 120','Half 120')]]
          .map(([k,n]) => `<option value="${k}" ${wallOpts.kind===k?'selected':''}>${n}</option>`).join('')}
      </select>
      <label><input type="checkbox" id="dwOrtho" ${wallOpts.ortho?'checked':''}> ${tr('正交','Ortho')}</label>${done}`;
    $('#dwKind').onchange = e => { activeWallPreset = undefined; wallOpts.kind = e.target.value; wallOpts.thickness = (e.target.value === 'b' || e.target.value === 'e') ? 240 : 120; wallOpts.height = e.target.value === 'low' ? 1000 : getLevel().storeyHeight; syncArchActive(); };
    $('#dwOrtho').onchange = e => { wallOpts.ortho = e.target.checked; };
    bindDone();
    syncArchActive();
  } else {
    const openSel = openingPresetKey();
    bar.innerHTML = `<b>${tr('门窗','Opening')}</b>
      <select id="doKind">${ARCH_LIB.filter(it => it.opening).map(it =>
        `<option value="${it.key}" ${openSel === it.key ? 'selected' : ''}>${esc(tr(it.zh,it.en))}</option>`
      ).join('')}</select>
      <span>${tr('沿墙拖出位置和宽度','Drag along a wall to set position and width')}</span>
      ${openSel === 'door' ? `<label><input type="checkbox" id="doEntry" ${openingOpts.entry?'checked':''}> ${tr('入户','Entry')}</label>` : ''}${done}`;
    $('#doKind').onchange = e => {
      const v = e.target.value;
      setOpeningPreset(ARCH_LIB.find(it => it.key === v)?.opening,v);
      syncDrawOpts(); syncArchActive();
    };
    if ($('#doEntry')) $('#doEntry').onchange = e => { openingOpts.entry = e.target.checked; };
    bindDone();
    syncArchActive();
  }
}

function activateProjectLevel(level){
  setTool('select');
  const project = getProject();
  project.activeLevelId = level.id;
  setProjectDoc(project);
  replaceState(fixState(level.plan, level.shell.rooms));
  undoStack.length = 0; redoStack.length = 0;
  ui.sel = null; wallSelection.clear(); wallDetach = null; ui.mA = null; ui.mCur = null; wallDraft = null; openingDraft = null; wallGesture = null; clearDrawPreview();
  injectFloorBar(); prepareLibForLevel(); buildLib(); renderFloorBar();
  renderOpenings(); renderDims(); fitView(); renderAll();
  effects.persist?.();
  if (!isLegacyShell() && !shellNow().walls.length){
    setTool('wall');
    drawer('lib', true);
    $('#lib').scrollTop = 0;
  }
}

async function switchLevel(id){
  if (id === getLevel().id) return;
  const project = getProject();
  const level = project.levels.find(l => l.id === id);
  if (!level) return;
  if (is3D()) await setView('2d');
  activateProjectLevel(level);
}

function renderFloorBar(){
  const bar = $('#floorBar');
  if (!bar) return;
  const project = getProject();
  const active = project.activeLevelId;
  bar.innerHTML = `<div class="floor-tabs">${project.levels.map((l, i) =>
    `<button class="btn floor-tab ${l.id === active ? 'on' : ''}" data-level="${esc(l.id)}" title="${esc(l.name)} · ${tr('层高','Storey height')} ${l.storeyHeight} mm">${esc(l.name || (i + 1) + 'F')}</button>`).join('')}
    </div><button class="btn" id="floorAdd" title="${tr('新建楼层','Add floor')}">＋</button>
    <button class="btn" id="floorMore" title="${tr('楼层设置','Floor settings')}">⋯</button>
    <div id="floorMenu" class="floor-menu" hidden>
      <button class="btn" data-fa="dup">${tr('复制本层','Duplicate floor')}</button>
      <button class="btn" data-fa="rename">${tr('重命名','Rename')}</button>
      <button class="btn" data-fa="height">${tr('层高','Storey height')}</button>
      <button class="btn danger" data-fa="del">${tr('删除本层','Delete floor')}</button>
    </div>`;
  bar.querySelectorAll('[data-level]').forEach(b => b.onclick = () => void switchLevel(b.dataset.level));
  $('#floorAdd').onclick = () => {
    const project = getProject();
    const level = addLevel(project, 'blank');
    activateProjectLevel(level);
    toast(tr('已新建楼层','Floor added'));
  };
  $('#floorMore').onclick = () => {
    const m = $('#floorMenu'); m.hidden = !m.hidden;
  };
  bar.querySelectorAll('[data-fa]').forEach(b => b.onclick = () => {
    const project = getProject();
    const level = project.levels.find(l => l.id === project.activeLevelId);
    if (!level) return;
    const act = b.dataset.fa;
    $('#floorMenu').hidden = true;
    if (act === 'dup'){
      const lv = addLevel(project, 'duplicate');
      activateProjectLevel(lv);
    } else if (act === 'rename'){
      openEditorPrompt(tr('楼层名称','Floor name'), level.name, 'text', (name) => {
        if (!name.trim()) return;
        level.name = name.trim().slice(0, 30);
        renderFloorBar(); effects.persist?.();
      });
    } else if (act === 'height'){
      openEditorPrompt(tr('层高（mm）','Storey height (mm)'), String(level.storeyHeight), 'number', (raw) => {
        const v = +raw;
        if (!Number.isFinite(v) || v < 2000 || v > 6000) return toast(tr('层高范围 2000–6000 mm','Storey height must be 2000–6000 mm'), 'error');
        const height = Math.round(v);
        if (height === level.storeyHeight) return;
        const before = snap();
        for (const wall of level.shell.walls){
          if (wall.kind !== 'low' && wall.height === level.storeyHeight) setWallHeight(level.shell,wall.id,height);
        }
        level.storeyHeight = height;
        if (wallOpts.kind !== 'low' && (!activeWallPreset || !architectureCards.has(activeWallPreset) || templateRef(architectureCards.get(activeWallPreset)) === undefined)) wallOpts.height = height;
        recomputeElevations(project); recomputeWorldOrigin(project); setProjectDoc(project); commit(before); renderFloorBar(); renderAll(); toast(tr('层高已更新','Storey height updated'));
      });
    } else if (act === 'del'){
      if (project.levels.length <= 1) return toast(tr('至少保留一层','Keep at least one floor'), 'error');
      if (!confirm(tr(`删除楼层「${level.name}」？`, `Delete floor “${level.name}”?`))) return;
      removeLevel(project, level.id);
      const next = project.levels.find(l => l.id === project.activeLevelId) ?? project.levels[0];
      activateProjectLevel(next);
    }
  });
}

function injectFloorBar(){
  if (!window.desktop) return;
  const lib = $('aside.lib');
  if (!lib) return;
  if (!$('#floorBar')){
    const bar = document.createElement('div');
    bar.id = 'floorBar';
    bar.className = 'floor-bar';
    lib.insertBefore(bar, lib.firstChild);
  }
  renderFloorBar();
}

function injectStructuralUi(){
  if (!window.desktop) return;
  const toggles3d = $('#toggles3d');
  if (toggles3d && !$('#allFloorsBtn')){
    const b = document.createElement('button');
    b.className = 'btn chip'; b.id = 'allFloorsBtn'; b.textContent = tr('全楼','All floors');
    b.onclick = () => {
      const v = window.View3D;
      if (!v){ toast(tr('3D 引擎仍在加载','3D engine is still loading'), 'error'); return; }
      if (!is3D()){ toast(tr('切换到 3D 场景后查看全楼','Switch to 3D to see all floors'), 'error'); return; }
      v.setAllFloors(!v.allFloors());
      syncAllFloorsBtn();
    };
    toggles3d.appendChild(b);
  }
  if (toggles3d && !$('#snap3dBtn')){
    const b = document.createElement('button');
    b.className = 'btn chip' + (ui.layers.wallSnap ? ' on' : '');
    b.id = 'snap3dBtn'; b.textContent = tr('吸附','Snap');
    b.onclick = () => {
      ui.layers.wallSnap = !ui.layers.wallSnap;
      document.querySelector<HTMLElement>('[data-layer="wallSnap"]')?.classList.toggle('on', ui.layers.wallSnap);
      syncSnap3dBtn();
      toast(ui.layers.wallSnap ? tr('已开启贴墙 / 家具吸附', 'Wall & furniture snapping on') : tr('已关闭贴墙 / 家具吸附', 'Wall & furniture snapping off'));
    };
    toggles3d.appendChild(b);
  }
  const stage = $('#stage');
  if (stage && !$('#drawOpts')){
    const bar = document.createElement('div');
    bar.id = 'drawOpts';
    bar.className = 'draw-opts';
    stage.appendChild(bar);
  }
  ensureDrawLayer();
}

function syncAllFloorsBtn(){
  const b = $('#allFloorsBtn');
  if (b) b.classList.toggle('on', !!window.View3D?.allFloors?.());
}

function syncSnap3dBtn(){
  $('#snap3dBtn')?.classList.toggle('on', ui.layers.wallSnap);
}

svg.addEventListener('pointerdown', e => {
  if (e.button === 1 || e.button === 2) return;
  closeDrawers(); $('details.menu').open = false;
  if (e.pointerType !== 'mouse'){
    touches.set(e.pointerId, {x:e.clientX, y:e.clientY});
    svg.setPointerCapture(e.pointerId);
    if (touches.size >= 2){
      if (openingDraft){ openingDraft = null; clearDrawPreview(); }                    // 第二根手指落下：取消单指操作，进入双指缩放 / 平移
      if (wallDraft){ wallDraft = null; clearDrawPreview(); }
      endDrag(!!window.desktop || drag?.kind === 'measure' || drag?.kind === 'pan');
      const {d, c} = pinchInfo();
      pinch = {d, c, s:view.s, px:view.x0 + c[0]/view.s, py:view.y0 + c[1]/view.s};
      return;
    }
  }
  if (pinch) return;
  const p = toMM(e), t = e.target;
  if (wallDetach && t.closest?.('[data-handle^="wall-"]')){
    const hit = t.closest('[data-handle^="wall-"]');
    const end = wallDetach.find(item => item.wall.id === hit.dataset.wallId && `wall-${item.end}` === hit.dataset.handle);
    if (end) applyWallJoin({mode:'detach',ends:wallDetach},end);
    return;
  }
  if (libraryAsset){
    placeLibraryAsset(libraryAsset,e.clientX,e.clientY);
    return;
  }
  if (placementDraft?.mode){
    const f = getF(placementDraft.id);
    const candidate = !f ? null : placementDraft.mode === 'floor' ? {...f,cx:p.x,cy:p.y}
      : placementDraft.mode === 'recess' ? recessOnPlan(f,p) : targetOnPlan(f,p).furniture;
    if (candidate) finishPlacement(candidate);
    else reportPlacementFailure(placementDraft.mode,'fit');
    return;
  }
  const dimEl = t.closest?.('[data-dim-wall]');
  if (dimEl && ui.tool === 'select'){
    const w = shellNow().walls.find(x => x.id === dimEl.dataset.dimWall);
    // Create the editor after the current pointer gesture so the input keeps focus.
    if (w) setTimeout(() => editDimensionAt(dimEl, w), 0);
    return;
  }
  if (ui.tool === 'measure'){
    const q = snapPoint(p, e.shiftKey);
    if (!ui.mA){ ui.mA = q; ui.mCur = q; drag = {kind:'measure', sx:e.clientX, sy:e.clientY, moved:false}; svg.setPointerCapture(e.pointerId); }
    else finishMeasurement(ui.mA,q);
    renderMeasure(); return;
  }
  const wallStart = window.desktop && t.closest?.('[data-wall-start]');
  if (ui.tool === 'wall' || (ui.tool === 'select' && wallStart)){
    const end = wallStart?.dataset.wallEnd;
    const wall = wallStart && drawingWalls().find(w => w.id === wallStart.dataset.wallStart);
    const q = wall && (end === 'a' || end === 'b')
      ? { x:wall[end][0], y:wall[end][1] } : snapWallPoint(p,null,e.shiftKey);
    if (ui.tool !== 'wall') setTool('wall');
    wallDraft = { start:q, end:q, pointer:e.pointerId, sx:e.clientX, sy:e.clientY };
    renderDrawPreview();
    svg.setPointerCapture(e.pointerId);
    return;
  }
  if (ui.tool === 'opening'){
    if (openingDraft) return;
    const shell = isLegacyShell() ? convertLegacyShell(getLevel().storeyHeight) : shellNow();
    const hit = wallAtPoint(shell,[p.x,p.y],14/view.s);
    if (!hit){ toast(tr('请从墙体上开始拖动','Start the drag on a wall'),'error'); return; }
    const preset = architectureCards.get(openingPresetKey());
    const presetWidth = preset && templateRef(preset) ? openingOpts.width : undefined;
    openingDraft = { shell, wall:hit.wall, start:hit.t, end:hit.t, pointer:e.pointerId, presetWidth,
      sx:e.clientX, sy:e.clientY, options:{...openingOpts} };
    if (presetWidth) renderDrawPreview();
    svg.setPointerCapture(e.pointerId);
    return;
  }
  if (ui.tool === 'hole' || ui.tool === 'room'){
    const q = snapWallPoint(p, null, true);
    if (ui.tool === 'room') roomDraft = { start: q, end: q };
    else holeDraft = { start: q, end: q };
    renderDrawPreview();
    svg.setPointerCapture(e.pointerId);
    return;
  }
  const h = t.closest('[data-handle]');
  if (ui.tool === 'select' && !isLegacyShell() && (e.metaKey || e.ctrlKey)){
    const wallId = h?.dataset.wallId ?? t.closest('[data-wall]')?.dataset.wall;
    if (wallId){
      select({kind:'wall',id:wallId},true);
      return;
    }
  }
  if (h && ui.sel?.kind === 'furn'){
    const initial = {...getF(ui.sel.id)};
    drag = {kind:h.dataset.handle, id:initial.id, sx:e.clientX, sy:e.clientY, before:snap(), initial, moved:false};
    if (window.desktop && drag.kind === 'size'){
      const ctx = currentPlacements(), item = planFurniture(initial,ctx);
      const centered = ['surface','wall','recess'].includes(item.kind);
      const top = item.base+furnitureHeight(initial,ctx.ceiling);
      const targets = state.furniture.filter(f => f.id !== initial.id).flatMap(f => {
        const neighbour = planFurniture(f,ctx);
        if (neighbour.kind === 'pending') return [];
        const blocks = neighbour.base < top && neighbour.base+furnitureHeight(f,ctx.ceiling) > item.base;
        return [{outline:resizeOutline(neighbour),blocks}];
      });
      if (!ui.layers.furn) targets.length = 0;
      for (const outline of wallDistanceOutlines(item.kind === 'recess' ? initial.placement.wallId : undefined)){
        targets.push({outline,blocks:true});
      }
      drag.resize = beginResize(item,[p.x,p.y],[centered,centered && item.kind !== 'wall'],targets);
      drag.centered = centered;
    }
  } else if (h && ui.sel?.kind === 'wall' && h.dataset.handle?.startsWith('wall-')){
    const w = shellNow().walls.find(x => x.id === ui.sel!.id);
    if (w){
      wallGesture = {
        kind: h.dataset.handle, wallId: w.id, before: snap(), sx: e.clientX, sy: e.clientY,
        ends:wallDragEnds(w,h.dataset.handle), moved:false
      };
      svg.setPointerCapture(e.pointerId);
      return;
    }
  } else if (ui.tool === 'demolish' && t.closest('[data-wall]')){
    const id = t.closest('[data-wall]').dataset.wall;
    const changed = isLegacyShell() ? toggleWall(id) : deleteStructural('wall',id);
    if (changed) finishTool();
    return;
  } else if (ui.tool === 'select' && t.closest('[data-measure]')){
    select({kind:'measure', id:t.closest('[data-measure]').dataset.measure});
    return;
  } else if (ui.tool === 'select' && t.closest('[data-opening]')){
    const id = t.closest('[data-opening]').dataset.opening;
    select({kind:'opening', id});
    const o = shellNow().openings.find(x => x.id === id);
    const w = o && shellNow().walls.find(x => x.id === o.wallId);
    if (o && w){
      openingGesture = { id, wallId:o.wallId, sx:e.clientX, sy:e.clientY, before:snap(), moved:false };
      svg.setPointerCapture(e.pointerId);
    }
    return;
  } else if (ui.tool === 'select' && t.closest('[data-wall]') && !isLegacyShell()){
    const id = t.closest('[data-wall]').dataset.wall;
    const w = shellNow().walls.find(x => x.id === id);
    if (w){
      select({kind:'wall',id});
      wallGesture = { kind:'wall-body', wallId:id, before:snap(), sx:e.clientX, sy:e.clientY, ends:wallDragEnds(w,'wall-body'), moved:false };
      svg.setPointerCapture(e.pointerId);
      return;
    }
  } else if (ui.tool === 'select' && t.closest('[data-fid]')){
    const f = getF(t.closest('[data-fid]').dataset.fid);
    if (ui.sel?.id !== f.id) select({kind:'furn', id:f.id});
    const targetMode = window.desktop && (['wall','recess'].includes(f.placement?.kind) ? f.placement.kind :
      usesCeiling(f.type) ? 'ceiling' : canUseSurface(f.type) ? 'surface' : null);
    const allowFreePlacement = targetMode === 'surface' && !requiresPlacement(f.type) && f.placement?.kind !== 'surface';
    drag = {kind:'move', id:f.id, sx:e.clientX, sy:e.clientY, ox:p.x-f.cx, oy:p.y-f.cy, before:snap(),
      initial:{...f}, moved:false, targetMode, allowFreePlacement, copy:!!window.desktop && (e.metaKey || e.ctrlKey)};
  } else {
    const room = t.closest('[data-room]');
    drag = {kind:'pan', sx:e.clientX, sy:e.clientY, x0:view.x0, y0:view.y0, room:room && room.dataset.room, moved:false};
  }
  svg.setPointerCapture(e.pointerId);
});

svg.addEventListener('pointermove', e => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, {x:e.clientX, y:e.clientY});
  if (pinch){
    if (touches.size < 2) return;
    const {d, c} = pinchInfo(), ns = Math.max(.012, Math.min(2, pinch.s * d / pinch.d));
    view.s = ns; view.x0 = pinch.px - c[0]/ns; view.y0 = pinch.py - c[1]/ns; applyView();
    return;
  }
  const p = toMM(e);
  $('#cx').textContent = Math.round(p.x) + ' mm'; $('#cy').textContent = Math.round(p.y) + ' mm';
  if (openingDraft){
    if (e.pointerId !== openingDraft.pointer) return;
    openingDraft.end = projectToWall(openingDraft.wall,[p.x,p.y]).t;
    openingDraft.dragged = Math.hypot(e.clientX-openingDraft.sx,e.clientY-openingDraft.sy) >= TAP;
    renderDrawPreview();
    return;
  }
  if (holeDraft || roomDraft){
    const d = holeDraft || roomDraft;
    d.end = snapWallPoint(p, null, true);
    renderDrawPreview();
    return;
  }
  if (wallDraft){
    if (e.pointerId !== wallDraft.pointer) return;
    wallDraft.end = snapWallPoint(p, wallDraft.start, e.shiftKey);
    renderDrawPreview();
    return;
  }
  if (wallGesture){
    const far = Math.hypot(e.clientX - wallGesture.sx, e.clientY - wallGesture.sy) >= TAP;
    if (!wallGesture.moved && !far) return;
    wallGesture.moved = true;
    const sh = shellNow();
    if (wallGesture.kind !== 'wall-mid'){
      moveWallFromDrag(sh,wallGesture,e);
    } else if (wallGesture.kind === 'wall-mid'){
      const w = sh.walls.find(x => x.id === wallGesture.wallId);
      if (w){
        const ax = w.b[0] - w.a[0], ay = w.b[1] - w.a[1], len = Math.hypot(ax, ay) || 1;
        const nx = -ay / len, ny = ax / len;
        const mx = (w.a[0] + w.b[0]) / 2, my = (w.a[1] + w.b[1]) / 2;
        const s = Math.round(((p.x - mx) * nx + (p.y - my) * ny) / 10) * 10;
        w.arcSagitta = Math.abs(s) < 5 ? undefined : s;
      }
    }
    applyShellInPlace();
    return;
  }
  if (openingGesture){
    const far = Math.hypot(e.clientX - openingGesture.sx, e.clientY - openingGesture.sy) >= TAP;
    if (!openingGesture.moved && !far) return;
    openingGesture.moved = true;
    const sh = shellNow();
    const o = sh.openings.find(x => x.id === openingGesture.id);
    const w = o && sh.walls.find(x => x.id === o.wallId);
    if (o && w){
      const hit = projectToWall(w, [p.x, p.y]);
      if (moveOpeningTo(sh, o.id, hit.t)) applyShellInPlace();
    }
    return;
  }
  if (!drag){
    const room = e.target.closest && e.target.closest('[data-room]');
    $('#hover').innerHTML = room ? `<b>${esc(state.rooms[room.dataset.room].name)}</b> ${fmt(area(ROOMS.find(r=>r.id===room.dataset.room).poly))} m²` : '';
    if (ui.tool === 'measure' && ui.mA){ ui.mCur = snapPoint(p, e.shiftKey); renderMeasure(); }
    return;
  }
  const far = Math.hypot(e.clientX-drag.sx, e.clientY-drag.sy) >= TAP;
  if (drag.kind === 'measure'){
    if (far) drag.moved = true;
    ui.mCur = snapPoint(p, e.shiftKey); renderMeasure(); return;
  }
  if (drag.kind === 'pan'){
    if (!drag.moved && !far) return;
    drag.moved = true; svg.classList.add('panning');
    view.x0 = drag.x0 - (e.clientX-drag.sx)/view.s; view.y0 = drag.y0 - (e.clientY-drag.sy)/view.s; applyView(); return;
  }
  const original = getF(drag.id); if (!original) return;
  if (!drag.moved && !far) return;
  if (!drag.moved && drag.copy) drag.copyItem = cloneFurniture(original);
  const f = drag.copyItem ?? original;             // 轻点家具不应让它抖动一下
  drag.moved = true;
  if (drag.kind === 'move'){
    drag.guide = {...f,cx:p.x-drag.ox,cy:p.y-drag.oy};
    if (window.desktop && !drag.wallOutlines) drag.wallOutlines = wallDistanceOutlines();
    if (drag.targetMode){
      const result = insideDropStage(e.clientX,e.clientY) ? furnitureDragTarget(f,p,drag) : {furniture:null,error:'target'};
      drag.candidate = result.furniture;
      drag.error = result.error;
      planPlacementPreview = drag.candidate;
    }
    if (!drag.targetMode || (!drag.candidate && drag.allowFreePlacement)){
      [f.cx, f.cy] = snapMove(f, p.x-drag.ox, p.y-drag.oy,e.shiftKey);
      drag.guide = f;
    }
  } else if (drag.kind === 'rot'){
    const a = Math.atan2(p.y-f.cy, p.x-f.cx)*180/Math.PI + 90;
    rotateFurniture(f,e.shiftKey ? a : Math.round(a/15)*15);
  } else if (drag.kind === 'size' && drag.resize){
    const {cx,cy,w,d,snaps} = drag.resize([p.x,p.y],view.s,ui.layers.wallSnap && !e.shiftKey);
    if (!drag.centered){ f.cx = cx; f.cy = cy; }
    f.w = w; f.d = d;
    drag.snaps = snaps;
  } else if (drag.kind === 'size'){
    const a = f.rot*Math.PI/180, c = Math.cos(a), s = Math.sin(a);
    const dx = p.x-f.cx, dy = p.y-f.cy, lx = dx*c + dy*s, ly = -dx*s + dy*c;
    const ax = -f.w/2, ay = -f.d/2;
    const nw = Math.max(100, Math.round((lx-ax)/10)*10), nd = Math.max(100, Math.round((ly-ay)/10)*10);
    const mx = ax + nw/2, my = ay + nd/2;
    if (!window.desktop || !['surface','wall'].includes(f.placement?.kind)){
      f.cx += mx*c - my*s; f.cy += mx*s + my*c;
    }
    f.w = nw; f.d = nd;
  }
  renderFurn(); renderSel();
});

function onPointerEnd(e){
  touches.delete(e.pointerId);
  if (pinch){ if (touches.size < 2) pinch = null; return; }   // 双指结束后，剩下的手指不再触发操作
  if (openingDraft){
    const draft = openingDraft;
    if (draft.pointer !== e.pointerId) return;
    openingDraft = null;
    clearDrawPreview();
    if (e.type === 'pointercancel') return;
    const p = toMM(e);
    const dragged = Math.hypot(e.clientX-draft.sx,e.clientY-draft.sy) >= TAP;
    const usePresetWidth = draft.presetWidth && !dragged;
    const span = usePresetWidth ? { t:draft.start, width:draft.presetWidth }
      : openingFromDrag(draft.shell,draft.wall,draft.start,projectToWall(draft.wall,[p.x,p.y]).t);
    if (span.error || (!dragged && !usePresetWidth)){
      toast(span.error === 'overlap' ? tr('与已有洞口重叠','Overlaps an existing opening')
        : span.error === 'wall-too-short' ? tr('墙体太短','Wall is too short')
          : tr('沿墙拖出至少 300 mm','Drag at least 300 mm along the wall'),'error');
      return;
    }
    const res = mutateShell(sh => placeOpening(sh,draft.wall.id,draft.options.kind,span.t,span.width,draft.options));
    if (res?.opening){
      openingOpts.entry = false;
      finishTool(true);
      select({kind:'opening',id:res.opening.id});
    } else if (res?.error) {
      toast(res.error === 'overlap' ? tr('与已有洞口重叠','Overlaps an existing opening') : tr('墙体无法容纳此洞口','This wall cannot fit the opening'),'error');
    }
    return;
  }
  if (roomDraft){
    const d = roomDraft;
    roomDraft = null;
    clearDrawPreview();
    if (e.type === 'pointercancel') return;
    const x0 = Math.min(d.start.x, d.end.x), x1 = Math.max(d.start.x, d.end.x);
    const y0 = Math.min(d.start.y, d.end.y), y1 = Math.max(d.start.y, d.end.y);
    if ((x1 - x0) * (y1 - y0) >= 1e6){
      const created = mutateShell(sh => {
        addWall(sh, [x0, y0], [x1, y0], { thickness: 120, height: getLevel().storeyHeight, kind: 'n' });
        addWall(sh, [x1, y0], [x1, y1], { thickness: 120, height: getLevel().storeyHeight, kind: 'n' });
        addWall(sh, [x1, y1], [x0, y1], { thickness: 120, height: getLevel().storeyHeight, kind: 'n' });
        addWall(sh, [x0, y1], [x0, y0], { thickness: 120, height: getLevel().storeyHeight, kind: 'n' });
        return true;
      });
      if (!created) return;
      finishTool(true);
      toast(tr('已生成房间，可继续用门窗开洞', 'Room created. Add doors/windows next.'));
    }
    return;
  }
  if (holeDraft){
    const d = holeDraft;
    holeDraft = null;
    clearDrawPreview();
    if (e.type === 'pointercancel') return;
    const x0 = Math.min(d.start.x, d.end.x), x1 = Math.max(d.start.x, d.end.x);
    const y0 = Math.min(d.start.y, d.end.y), y1 = Math.max(d.start.y, d.end.y);
    if ((x1 - x0) * (y1 - y0) >= 200000){
      const created = mutateShell(sh => { addFloorHole(sh,[x0,y0,x1,y1]); return true; });
      if (!created) return;
      finishTool(true);
      toast(tr('已开楼板洞，可在 3D 中查看', 'Floor opening created — check it in 3D'));
    }
    return;
  }
  if (wallDraft){
    const d = wallDraft;
    if (e.pointerId !== d.pointer) return;
    wallDraft = null;
    clearDrawPreview();
    if (e.type === 'pointercancel' || Math.hypot(e.clientX-d.sx,e.clientY-d.sy) < TAP) return;
    d.end = snapWallPoint(toMM(e),d.start,e.shiftKey);
    if (Math.hypot(d.end.x - d.start.x, d.end.y - d.start.y) >= 100){
      const wall = mutateShell(sh => addWall(sh, [d.start.x, d.start.y], [d.end.x, d.end.y], {
        thickness: wallOpts.thickness, height: wallOpts.height, kind: wallOpts.kind
      }));
      if (wall){ finishTool(); select({ kind:'wall', id: wall.id }); }
    }
    return;
  }
  if (openingGesture){
    const g = openingGesture;
    openingGesture = null;
    if (g.moved) commitShellGesture(g.before);
    else renderAll();
    return;
  }
  if (wallGesture){
    const g = wallGesture;
    wallGesture = null;
    if (g.moved && e.type === 'pointercancel'){
      for (const {wall,end,original} of g.ends.flat()) wall[end] = original;
      if (g.kind === 'wall-mid') shellNow().walls.find(w => w.id === g.wallId).arcSagitta = JSON.parse(g.before).shell.walls.find(w => w.id === g.wallId).arcSagitta;
      applyShellInPlace(); renderAll();
    } else if (g.moved) commitShellGesture(g.before);
    else renderAll();
    return;
  }
  if (drag?.moved && drag.targetMode && e.type !== 'pointercancel'){
    const f = drag.copyItem ?? getF(drag.id);
    const result = f && insideDropStage(e.clientX,e.clientY) ? furnitureDragTarget(f,toMM(e),drag) : {furniture:null,error:'target'};
    drag.candidate = result.furniture; drag.error = result.error;
  }
  endDrag(e.type === 'pointercancel');
}
svg.addEventListener('pointerup', onPointerEnd);
svg.addEventListener('pointercancel', onPointerEnd);
// 阻止 iPad Safari 把双指手势当成整页缩放
['gesturestart','gesturechange','gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault()));

svg.addEventListener('wheel', e => {
  e.preventDefault();
  const r = svg.getBoundingClientRect();
  zoomAt(view.s*Math.exp(-e.deltaY*(e.ctrlKey ? .01 : .0015)), e.clientX-r.left, e.clientY-r.top);
}, {passive:false});
svg.addEventListener('dblclick', e => { if (ui.tool==='select' && e.target.closest('[data-fid]')) rotateSel(90); });
svg.addEventListener('contextmenu', e => { if (ui.tool==='measure'){ e.preventDefault(); ui.mA = null; renderMeasure(); } });

const textEntryFocused = () => document.activeElement?.matches('input,select,textarea,[contenteditable]');
document.addEventListener('copy', e => {
  const f = window.desktop && !textEntryFocused() && selectedFurniture();
  if (!f || window.View3D?.walking()) return;
  copiedFurniture = structuredClone(f);
  e.clipboardData?.setData('application/x-lihome-furniture',JSON.stringify(f));
  e.preventDefault();
});
document.addEventListener('paste', e => {
  if (!window.desktop || textEntryFocused() || !copiedFurniture || window.View3D?.walking()) return;
  e.preventDefault();
  pasteFurniture(copiedFurniture);
});

/* ======================= 键盘 ======================= */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && wallDetach){ wallDetach = null; renderSel(); renderFab(); e.preventDefault(); return; }
  if (e.key === 'Escape' && libraryAsset){ setTool('select'); e.preventDefault(); return; }
  if (e.key === 'Escape' && placementTool()){ cancelPlacementTarget(); e.preventDefault(); return; }
  if (e.key === 'Escape' && window.desktop && drag?.id){ endDrag(true); e.preventDefault(); return; }
  if (e.key === 'Escape' && window.desktop && ui.tool !== 'select'){ setTool('select'); e.preventDefault(); return; }
  if (textEntryFocused()) return;
  if (window.View3D?.walking()) return;
  const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
  if (mod && k === 'z'){ e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && k === 'y'){ e.preventDefault(); redo(); return; }
  if (mod && k === 'c' && window.desktop && selectedFurniture()){
    e.preventDefault();
    copiedFurniture = structuredClone(selectedFurniture());
    return;
  }
  if (mod && k === 'v' && window.desktop && copiedFurniture){
    e.preventDefault(); pasteFurniture(copiedFurniture); return;
  }
  if (mod && k === 'd'){ e.preventDefault(); duplicateSel(); return; }
  if (mod) return;
  if (k === '[' || k === ']'){ drawer(k === '[' ? 'lib' : 'panel'); return; }
  if (k === 'f' && e.shiftKey){ toggleFullscreen(); return; }
  if (k === 't') setView(is3D() ? '2d' : '3d');
  else if (is3D() && ['v','m','x','f','w','n','+','=','-'].includes(k)) return;
  else if (k === 'v') setTool('select');
  else if (k === 'm') activateTool('measure');
  else if (k === 'x') activateTool('demolish');
  else if (k === 'w') activateTool('wall');
  else if (k === 'n') activateTool('opening');
  else if (k === 'f') fitView();
  else if (k === 'r') rotateSel(e.shiftKey ? -90 : 90);
  else if (k === 'delete' || k === 'backspace'){ e.preventDefault(); deleteSel(); }
  else if (k === 'escape'){ if (openingDraft || wallDraft || holeDraft || roomDraft){ openingDraft = null; wallDraft = null; holeDraft = null; roomDraft = null; clearDrawPreview(); } else if (ui.mA){ ui.mA = null; renderMeasure(); } else { if (ui.tool !== 'select') setTool('select'); select(null); } }
  else if (k.startsWith('arrow') && ui.sel?.kind === 'furn'){
    e.preventDefault(); const st = e.shiftKey ? 100 : 10;
    mutate(() => { const f = getF(ui.sel.id); if (k==='arrowleft') f.cx -= st; if (k==='arrowright') f.cx += st; if (k==='arrowup') f.cy -= st; if (k==='arrowdown') f.cy += st; });
  }
  else if (k === '+' || k === '=') zoomCenter(1.25);
  else if (k === '-') zoomCenter(.8);
});

/* ======================= 家具库 ======================= */
function matchLibrary(query: string, ...terms: string[]){
  const haystack = terms.join(' ').normalize('NFKC').toLowerCase();
  return query.split(/\s+/).every(word => haystack.includes(word));
}

function libraryQuery(){
  return libQueries[libTab].trim().normalize('NFKC').toLowerCase();
}

function assetCardSvg(item: LibItem) {
  const [type,,w,d,color] = item;
  const record = catalogCards.get(item);
  return furnSVG(iconFor(type,record?.ref),w,d,color);
}

function renderFurnLib(){
  const query = libraryQuery();
  return CATALOG.map((group, ci) => {
    if (window.desktop && !query && furnitureGroup && group.id !== furnitureGroup) return '';
    const label = window.desktop ? tr(group.zh, group.en) : nm(group.cat);
    const cards = group.items.map((it, ii) => {
      const [t,n,w,d] = it;
      const record = catalogCards.get(it);
      const entry = record?.item;
      const aliases = entry?.keywords ?? '';
      if (query && !matchLibrary(query, t, entry?.id ?? '', n, entry?.en ?? nameInEnglish(n), toTraditional(n),
        aliases, toTraditional(aliases), entry?.source?.brand ?? '', entry?.source?.sku ?? '')) return '';
      const pad = Math.max(w,d)*.08;
      return `<div class="item" data-key="${ci}:${ii}"${record ? ` data-type="${t}" data-asset-pack="${esc(record.packId)}" tabindex="0" role="button"` : ''} title="${tr('点击添加，或拖到平面图中的指定位置', 'Click to add, or drag onto the plan')}">
        <svg viewBox="${-w/2-pad} ${-d/2-pad} ${w+2*pad} ${d+2*pad}">${assetCardSvg(it)}</svg><b>${esc(cardName(it))}</b><small>${w}×${d}</small></div>`;
    }).join('');
    return cards ? `<h4>${label}</h4><div class="lib-grid">${cards}</div>` : '';
  }).join('') + (window.desktop ? '' : `<div class="hint">${tr(
    `家具按真实尺寸（mm）绘制。${COARSE ? '点一下放到画面中央，或按住向右拖到平面图 / 3D 地面上的指定位置（上下滑动为滚动列表）。' : '点击添加到画面中央，或直接拖到平面图 / 3D 地面上。'}添加后可在右侧修改宽深与颜色。`,
    `Furniture is drawn at real size (mm). ${COARSE ? 'Tap to place at the center, or hold and drag right onto the plan / 3D floor (swipe up/down to scroll).' : 'Click to add at the center, or drag onto the plan / 3D floor.'} Edit size and color in the right panel afterwards.`)}</div>`);
}

function renderArchLib(){
  const empty = !isLegacyShell() && shellNow().walls.length === 0;
  const query = libraryQuery();
  const starter = empty && !query
    ? `<button class="btn primary arch-starter" id="archGuideRect">${tr('一键生成 8m × 6m 外墙', 'Create an 8m × 6m shell')}</button>`
    : '';
  return starter + ARCHITECTURE_CATEGORIES.map(([id,zh,en]) => {
    const cards = ARCH_LIB.filter(it => {
      const entry = architectureCards.get(it.key)?.item;
      return entry?.group === id && matchLibrary(query,entry.id,it.zh,it.en,toTraditional(it.zh),zh,en,toTraditional(zh),entry.keywords ?? '');
    });
    if (!cards.length) return '';
    return `<h4>${tr(zh,en)}</h4><div class="lib-grid arch-grid">${cards.map(it =>
      `<div class="arch-item" id="arch-${it.key}" data-arch="${it.key}" tabindex="0" role="button">
        <svg viewBox="0 0 100 80">${archSVG(it.key)}</svg>
        <b>${esc(tr(it.zh,it.en))}</b>${it.hintZh ? `<small>${esc(tr(it.hintZh,it.hintEn ?? it.hintZh))}</small>` : ''}</div>`
    ).join('')}</div>`;
  }).join('');
}

function buildLib(){
  const lib = $('#lib');
  if (window.desktop){
    const tabs = [['arch','建筑','Architecture'], ['furn','家具','Furniture']];
    const searchLabel = libTab === 'arch' ? tr('搜索建筑素材','Search architecture') : tr('搜索家具素材','Search furniture');
    const categoryPicker = libTab === 'furn' ? `<select id="libCategory" aria-label="${tr('家具分类','Furniture category')}">
      <option value="">${tr('全部分类','All categories')}</option>
      ${desktopCategories.map(group => `<option value="${group.id}">${tr(group.zh, group.en)}</option>`).join('')}
      </select>` : '';
    lib.innerHTML = `<div class="lib-toolbar">
      <div class="lib-tabs">${tabs.map(([key,zh,en]) =>
        `<button class="btn lib-tab ${libTab === key ? 'on' : ''}" data-libtab="${key}" aria-pressed="${libTab === key}">${tr(zh,en)}</button>`
      ).join('')}</div>
      <input id="libSearch" type="search" placeholder="${searchLabel}" aria-label="${searchLabel}">
      ${categoryPicker}${assetToolbar()}</div><div id="libItems"></div>`;
    bindAssetToolbar(lib, group => {
      libraryAsset = null; libDrag = null;
      if (group) {
        libTab = ARCHITECTURE_CATEGORIES.some(([id]) => id === group) ? 'arch' : 'furn';
        libQueries[libTab] = '';
        if (libTab === 'furn') furnitureGroup = group;
      }
      buildLib(); renderPanel();
    }, (message,kind) => toast(message,kind ?? 'asset'));
    const search = $('#libSearch');
    const category = $('#libCategory');
    const refresh = () => {
      renderLibItems();
      $('#libItems').scrollTop = 0;
    };
    search.value = libQueries[libTab];
    search.oninput = () => {
      libQueries[libTab] = search.value;
      if (category && libraryQuery()) category.value = furnitureGroup = '';
      refresh();
    };
    if (category){
      category.value = furnitureGroup;
      category.onchange = () => {
        furnitureGroup = category.value;
        search.value = libQueries.furn = '';
        refresh();
      };
    }
    lib.querySelectorAll('[data-libtab]').forEach(b => b.onclick = () => {
      libTab = b.dataset.libtab;
      buildLib();
    });
  }
  renderLibItems();
}

function renderLibItems(){
  const lib = $('#lib');
  const body = window.desktop ? $('#libItems') : lib;
  body.innerHTML = (libTab === 'arch' ? renderArchLib() : renderFurnLib())
    || `<div class="hint">${tr('没有匹配的素材','No matching assets')}</div>`;
  body.querySelectorAll('[data-arch]').forEach(el => el.onclick = () => handleArch(el.dataset.arch));
  if ($('#archGuideRect')) $('#archGuideRect').onclick = () => generateStarterShell();
  body.querySelectorAll('.item').forEach(el => el.addEventListener('pointerdown', e => {
    if (e.button) return;
    libDrag = {el, id:e.pointerId, sx:e.clientX, sy:e.clientY, it:itemOf(el), ghost:null};
  }));
  if (window.desktop){
    body.querySelectorAll<HTMLElement>('[data-arch], .item').forEach(card => {
      const record = card.dataset.arch ? architectureCards.get(card.dataset.arch) : catalogCards.get(itemOf(card));
      if (!record) return;
      card.oncontextmenu = event => assetContextMenu(event,record,card,toast);
      card.onkeydown = event => {
        if (event.key === 'ContextMenu' || event.shiftKey && event.key === 'F10'){
          assetContextMenu(event,record,card,toast);
          return;
        }
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        if (card.dataset.arch) handleArch(card.dataset.arch);
        else if (toolUse === 'repeat' || is3D()) armLibraryAsset(itemOf(card));
        else {
          const p = placementCenter();
          addItem(itemOf(card),p.x,p.y);
        }
      };
    });
    showLibraryPreviews(body, card => card.dataset.arch
      ? ARCH_LIB.find(it => it.key === card.dataset.arch)
      : itemOf(card));
  }
  syncArchActive();
}

function prepareLibForLevel(){
  if (!window.desktop) return;
  const empty = !isLegacyShell() && shellNow().walls.length === 0;
  activeWallPreset = activeSpacePreset = activeOpeningPreset = undefined;
  libTab = empty ? 'arch' : 'furn';
  if (empty){
    wallOpts.kind = 'e'; wallOpts.thickness = 240; wallOpts.height = getLevel().storeyHeight;
    // An empty drawing surface reads better with the grid on.
    if (!ui.layers.grid){
      ui.layers.grid = true;
      document.querySelector<HTMLElement>('[data-layer="grid"]')?.classList.add('on');
    }
  } else {
    wallOpts.kind = 'n'; wallOpts.thickness = 120; wallOpts.height = getLevel().storeyHeight;
  }
}

function placementCenter(){
  if (ui.sel?.kind === 'room'){
    const r = ROOMS.find(x => x.id === ui.sel.id);
    if (r){ const b = bbox(r.poly); return { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 }; }
  }
  return { x: view.x0 + svg.clientWidth / 2 / view.s, y: view.y0 + svg.clientHeight / 2 / view.s };
}

function addArchObject(it){
  setTool('select');
  const p = placementCenter();
  const f = libraryFurniture(it,p.x,p.y);
  ui.sel = { kind: 'furn', id: f.id };
  mutate(() => state.furniture.push(f));
  if (stairTypes.has(it[0])){
    toast(tr('已放置楼梯；上一层会自动生成楼梯洞', 'Staircase placed; the floor above gets a stairwell opening'));
  }
}

function setOpeningPreset(preset, key?: string){
  if (!preset) return;
  Object.assign(openingOpts, { sill:undefined, head:undefined, leaf:true, entry:false, fullHeight:false, ...preset });
  activeOpeningPreset = key;
}

function handleArch(key: string){
  const asset = ARCH_LIB.find(it => it.key === key);
  if (!asset) return;
  const { wall, opening } = asset;
  const record = architectureCards.get(key);
  const kind = record?.item.kind ?? key;
  const active = (wall && ui.tool === 'wall' && activeWallPreset === key)
    || (opening && ui.tool === 'opening' && openingPresetKey() === key)
    || ((kind === 'room' || kind === 'hole') && ui.tool === kind && activeSpacePreset === key);
  if (active){ setTool('select'); return; }
  if (wall){
    activeWallPreset = key;
    Object.assign(wallOpts,wall,{ height: wall.kind === 'low' || (record && templateRef(record)) ? wall.height : getLevel().storeyHeight });
    setTool('wall');
    toast(tr('在画布上按住拖动画墙', 'Press and drag on the canvas to draw'));
  } else if (opening){
    setOpeningPreset(opening,key);
    setTool('opening');
    toast(record && templateRef(record)
      ? tr(`点击墙体放置 ${opening.width} mm 洞口，也可沿墙拖出自定宽度`,
        `Click a wall for a ${opening.width} mm opening, or drag for a custom width`)
      : tr('按住墙体并沿墙拖动，松开放置','Press and drag along the wall, then release'));
  } else if (kind === 'room'){
    activeSpacePreset = key;
    setTool('room'); toast(tr('拖拽一个矩形生成四面墙', 'Drag a rectangle to create four walls'));
  } else if (kind === 'hole'){
    activeSpacePreset = key;
    setTool('hole'); toast(tr('拖拽一个矩形开楼板洞', 'Drag a rectangle to cut a floor opening'));
  } else {
    const it = architectureObjects.get(key);
    if (it){
      if (window.desktop && toolUse === 'repeat') armLibraryAsset(it);
      else addArchObject(it);
    }
  }
}

function openEditorPrompt(title: string, value: string, mode: 'text' | 'number', onOk: (v: string) => void){
  $('#editPrompt')?.remove();
  const el = document.createElement('div');
  el.id = 'editPrompt';
  el.className = 'edit-prompt-backdrop';
  el.innerHTML = `<div class="edit-prompt"><h3>${esc(title)}</h3>
    <input id="editPromptInput" type="${mode === 'number' ? 'number' : 'text'}" value="">
    <div class="actions"><button class="btn" id="editPromptCancel">${tr('取消','Cancel')}</button><button class="btn primary" id="editPromptOk">${tr('确定','OK')}</button></div></div>`;
  document.body.appendChild(el);
  const input = el.querySelector<HTMLInputElement>('#editPromptInput')!;
  input.value = value;
  const close = () => el.remove();
  const ok = () => {
    const v = input.value.trim();
    if (!v) return;
    close();
    onOk(v);
  };
  input.focus(); input.select();
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter'){ e.preventDefault(); ok(); }
    if (e.key === 'Escape'){ e.preventDefault(); close(); }
  });
  el.querySelector('#editPromptCancel')?.addEventListener('click', close);
  el.querySelector('#editPromptOk')?.addEventListener('click', ok);
  el.addEventListener('pointerdown', (e) => { if (e.target === el) close(); });
}

function editDimensionAt(el: Element, w: WallSeg){
  const rect = el.getBoundingClientRect();
  const input = document.createElement('input');
  input.className = 'dim-input';
  input.type = 'number';
  input.min = '100';
  input.step = '10';
  input.value = String(Math.round(Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1])));
  input.style.left = `${rect.left + rect.width / 2}px`;
  input.style.top = `${rect.top + rect.height / 2}px`;
  document.body.appendChild(input);
  let closed = false;
  const close = () => { if (closed) return; closed = true; input.remove(); };
  const commit = () => {
    if (closed) return;
    const v = parseFloat(input.value);
    close();
    if (Number.isFinite(v) && v >= 100) mutateShell(sh => { setWallLength(sh, w.id, v); });
  };
  input.focus(); input.select();
  input.addEventListener('pointerdown', (e) => e.stopPropagation());
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter'){ e.preventDefault(); commit(); }
    else if (e.key === 'Escape'){ e.preventDefault(); close(); }
  });
  input.addEventListener('blur', commit);
}

function openingPresetKey(){
  if (activeOpeningPreset) return activeOpeningPreset;
  if (openingOpts.kind === 'door') return openingOpts.leaf === false ? 'doorway' : 'door';
  return openingOpts.kind === 'passage' ? 'arch' : openingOpts.kind;
}

function syncArchActive(){
  let key: string | null = null;
  if (ui.tool === 'wall'){
    key = activeWallPreset ?? (wallOpts.kind === 'e' ? 'wall-ext' : wallOpts.kind === 'b' ? 'wall-bearing' : wallOpts.kind === 'low' ? 'wall-low' : 'wall-partition');
  } else if (ui.tool === 'opening'){
    key = openingPresetKey();
  } else if (ui.tool === 'room') key = activeSpacePreset ?? 'room';
  else if (ui.tool === 'hole') key = activeSpacePreset ?? 'hole';
  document.querySelectorAll('.arch-item').forEach(el => el.classList.toggle('on',
    el.dataset.arch === key || (libraryAsset !== null && architectureObjects.get(el.dataset.arch) === libraryAsset)));
  if (window.desktop){
    document.querySelectorAll('#libItems .item').forEach(el => el.classList.toggle('on',itemOf(el) === libraryAsset));
    $('#stage').classList.toggle('placing-library-asset',libraryAsset !== null);
  }
}

function generateStarterShell(){
  mutateShell(sh => {
    const x0 = -4000, x1 = 4000, y0 = -3000, y1 = 3000, t = 240, h = getLevel().storeyHeight;
    addWall(sh, [x0, y0], [x1, y0], { thickness: t, height: h, kind: 'e' });
    addWall(sh, [x1, y0], [x1, y1], { thickness: t, height: h, kind: 'e' });
    addWall(sh, [x1, y1], [x0, y1], { thickness: t, height: h, kind: 'e' });
    addWall(sh, [x0, y1], [x0, y0], { thickness: t, height: h, kind: 'e' });
  });
  setTool('select');
  toast(tr('已生成 8m × 6m 外墙，可继续用「建筑 → 隔墙」加内墙，用「门 / 窗户」开洞', '8m × 6m shell created. Use Architecture → Partition for inner walls and Door/Window for openings.'));
}
const itemOf = el => { const [ci, ii] = el.dataset.key.split(':').map(Number); return CATALOG[ci].items[ii]; };

function armLibraryAsset(it: LibItem){
  const active = libraryAsset === it;
  setTool('select');
  if (active) return;
  libraryAsset = it;
  syncArchActive();
  closeDrawers();
  toast(tr('点击画布放置，再点素材或按 Esc 取消','Click the canvas to place. Click the asset again or press Esc to cancel.'));
}

// 家具库拖放：用 pointer 事件实现（iPad 上 HTML5 拖放不可靠）。
// 列表设置了 touch-action:pan-y，竖向滑动交给浏览器滚动（会触发 pointercancel），横向拖动才开始拖放。
let libDrag = null;
// 屏幕坐标 → 户型坐标（mm）。2D 取平面图坐标，3D 取射线与地面的交点；s = 该处每 mm 的屏幕像素数
function insideDropStage(x,y){
  const r = $('#stage').getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom &&
    !document.elementFromPoint(x,y)?.closest('aside.open,#fab,#walkOverlay,#joy,#walkActions,.placement-bar');
}
function dropPoint(x, y){
  if (!insideDropStage(x,y)) return null;
  if (is3D()) return window.View3D?.groundAt(x, y) || null;
  const p = toMM({clientX:x, clientY:y}); return {x:p.x, y:p.y, s:view.s};
}
function libraryTarget(f,x,y,point){
  if (!window.desktop || !insideDropStage(x,y)) return null;
  const mode = usesCeiling(f.type) ? 'ceiling' : canUseSurface(f.type) ? 'surface' : canUseWall(f.type) ? 'wall' : null;
  if (!mode) return null;
  const hit = is3D() ? window.View3D?.placementAt(f,x,y,mode) :
    mode !== 'wall' && point ? targetOnPlan(f,point) : null;
  return hit && {...hit,mode};
}

function placeLibraryAsset(it: LibItem,x: number,y: number,f = libraryFurniture(it,0,0)){
  const p = dropPoint(x,y);
  const hit = libraryTarget(f,x,y,p);
  if (hit?.furniture) addItem(it,p?.x,p?.y,hit.furniture);
  else if (hit?.error === 'fit' || hit?.error === 'arc') reportPlacementFailure(hit.mode,hit.error);
  else if (p) addItem(it,p.x,p.y);
  else if (is3D() && x > $('#stage').getBoundingClientRect().left) toast(tr('请在地面上放置','Place the item on the floor'));
}
addEventListener('pointermove', e => {
  if (!libDrag || e.pointerId !== libDrag.id) return;
  const {it} = libDrag;
  if (!libDrag.ghost){
    if (Math.hypot(e.clientX-libDrag.sx, e.clientY-libDrag.sy) < TAP) return;
    if (libraryAsset && libraryAsset !== it) setTool('select');
    if (window.desktop) libDrag.furniture = libraryFurniture(it,0,0);
    const g = libDrag.ghost = document.createElement('div'); g.id = 'ghost';
    g.innerHTML = `<svg viewBox="${-it[2]/2} ${-it[3]/2} ${it[2]} ${it[3]}">${assetCardSvg(it)}</svg>`;
    document.body.appendChild(g); libDrag.el.classList.add('dragging');
  }
  // 幽灵图按落点处的比例显示真实大小（3D 中近大远小）
  const p = dropPoint(e.clientX,e.clientY);
  const candidate = libraryTarget(libDrag.furniture,e.clientX,e.clientY,p)?.furniture;
  if (window.desktop){
    if (is3D()) window.View3D?.showPlacementPreview(candidate);
    else if (candidate || planPlacementPreview){ planPlacementPreview = candidate; renderFurn(); }
  }
  const g = libDrag.ghost, s = Math.max(p?.s || (is3D() ? .05 : view.s), .02);
  g.style.opacity = candidate ? '.35' : '';
  Object.assign(g.style, {width:Math.max(28, it[2]*s)+'px', height:Math.max(20, it[3]*s)+'px', left:e.clientX+'px', top:e.clientY+'px'});
  const lib = $('aside.lib');
  if (narrow() && lib.classList.contains('open') && e.clientX > lib.getBoundingClientRect().right) drawer(null);   // 拖出抽屉后自动收起
});
function endLibDrag(e, ok){
  if (!libDrag || e.pointerId !== libDrag.id) return;
  const d = libDrag; libDrag = null;
  d.el.classList.remove('dragging');
  if (d.ghost){
    d.ghost.remove();
    window.View3D?.showPlacementPreview(null);
    if (planPlacementPreview){ planPlacementPreview = null; renderFurn(); }
    if (ok) placeLibraryAsset(d.it,e.clientX,e.clientY,d.furniture);
    return;
  }
  if (!ok) return;
  if (window.desktop && toolUse === 'repeat'){ armLibraryAsset(d.it); return; }
  // 轻点：放到选中房间中心，否则放到画面中心（3D 取屏幕中心对应的地面位置）
  let p = null;
  if (ui.sel?.kind === 'room'){ const b = bbox(ROOMS.find(r => r.id===ui.sel.id).poly); p = {x:(b[0]+b[2])/2, y:(b[1]+b[3])/2}; }
  else if (is3D()){ const r = $('#stage').getBoundingClientRect(); p = window.View3D.groundAt(r.left + r.width/2, r.top + r.height/2); }
  if (!p) p = {x:view.x0 + svg.clientWidth/2/view.s, y:view.y0 + svg.clientHeight/2/view.s};
  addItem(d.it, p.x, p.y);
  closeDrawers();
}
addEventListener('pointerup', e => endLibDrag(e, true));
addEventListener('pointercancel', e => endLibDrag(e, false));

/* ======================= 导入导出 ======================= */
async function download(name, blob){
  if (window.desktop){
    try {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const res = await window.desktop.saveFile(name, bytes, /\.png$/i.test(name) ? 'png' : 'json');
      if (!res.saved && res.error) toast(tr('保存失败', 'Could not save'), 'error');
    } catch (err) { toast(tr('保存失败', 'Could not save'), 'error'); }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function exportPNG(){
  if (is3D()) return window.View3D.shot();
  const clone = svg.cloneNode(true), W = 3200, H = Math.round(W*BOUNDS.h/BOUNDS.w);
  clone.setAttribute('viewBox', `${BOUNDS.x} ${BOUNDS.y} ${BOUNDS.w} ${BOUNDS.h}`);
  clone.setAttribute('width', W); clone.setAttribute('height', H);
  clone.querySelector('#gSel').innerHTML = '';
  clone.querySelector('#gGrid').innerHTML = `<rect x="-20000" y="-20000" width="55000" height="55000" fill="${ui.layers.grid?'url(#grid)':'#f7f4ee'}"/>`;
  const bg = document.createElementNS('http://www.w3.org/2000/svg','rect');
  Object.entries({x:-20000,y:-20000,width:55000,height:55000,fill:'#f7f4ee'}).forEach(([k,v]) => bg.setAttribute(k,v));
  clone.insertBefore(bg, clone.querySelector('#gGrid'));
  const img = new Image();
  img.onload = () => {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    cv.getContext('2d').drawImage(img, 0, 0, W, H);
    cv.toBlob(b => download(tr('户型装修方案', 'floor-plan-design') + '.png', b));
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
}

/* ======================= 杂项 ======================= */
let toastT;
function toast(msg, kind = 'info'){
  // Ordinary editing feedback appears in the canvas. Asset operations report their result here.
  if (window.desktop && kind === 'info') return;
  const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800);
}

/* ======================= 2D / 3D 切换 ======================= */
let viewMode = '2d', switching = false;
let closeEditorDisplay = () => {};
const is3D = () => viewMode === '3d';
const TIPS = () => COARSE
  ? {'2d':tr('点或拖动家具库添加 · 单指拖动平移 · 双指缩放 · 选中家具后底部工具条可旋转 / 复制 / 删除', 'Tap or drag from the library · 1 finger pans · pinch zooms · bottom bar rotates / duplicates / deletes'),
     '3d':tr('单指旋转 · 双指缩放 / 平移 · 点家具或地面编辑 · 点门开关', '1 finger orbits · 2 fingers zoom / pan · tap furniture or floor to edit · tap doors to open')}
  : {'2d':tr('拖动左侧家具到平面图 · 滚轮缩放 · 拖动空白处平移 · T 切换 3D', 'Drag furniture onto the plan · scroll to zoom · drag empty space to pan · T for 3D'),
     '3d':tr('3D 场景与平面方案实时同步 · 右侧面板修改会立即生效 · T 返回 2D', '3D stays in sync with the plan · panel edits apply instantly · T for 2D')};
async function setView(m){
  if (m === viewMode || switching) return;
  if (!window.View3D) return toast(tr('3D 引擎仍在加载或加载失败（需要联网加载 three.js）', '3D engine is still loading or failed to load (three.js needs a network connection)'), 'error');
  cancelPlacementTarget();
  if (wallDetach || wallSelection.size > 1){ wallDetach = null; wallSelection.clear(); renderSel(); renderFab(); }
  switching = true; document.body.classList.add('busy');
  viewMode = m;
  closeEditorDisplay();
  if (m === '3d'){ if (ui.tool !== 'select') setTool('select'); ui.mA = null; document.body.classList.add('m3d'); await window.View3D.enter(); }
  else { window.View3D.setAllFloors(false); document.body.classList.remove('m3d'); await window.View3D.exit(); applyView(); }
  $('#tip').textContent = window.desktop ? '' : TIPS()[m];
  syncAllFloorsBtn(); syncSnap3dBtn();
  switching = false; document.body.classList.remove('busy');
}

document.querySelectorAll('.menu-pop .btn').forEach(b => b.addEventListener('click', () => b.closest('details').open = false));
document.querySelectorAll('#viewSeg .btn').forEach(b => b.onclick = () => setView(b.dataset.view));

document.querySelectorAll('#tools .btn').forEach(b => b.onclick = () => activateTool(b.dataset.tool));
document.querySelectorAll('#layers .btn').forEach(b => b.onclick = () => {
  const k = b.dataset.layer; ui.layers[k] = !ui.layers[k]; b.classList.toggle('on', ui.layers[k]);
  if (k === 'dims') $('#gDims').setAttribute('display', ui.layers.dims ? 'inline' : 'none');
  else if (k === 'wallSnap') syncSnap3dBtn();
  else renderAll();
});
$('#zoomIn').onclick = () => zoomCenter(1.25);
$('#zoomOut').onclick = () => zoomCenter(.8);
$('#fit').onclick = fitView;
$('#s60').onclick = () => { setRatio(60); toast(tr('已按 1:60 显示（与原始户型图同比例）', 'Showing at 1:60 (same scale as the original plan)')); };
$('#s100').onclick = () => setRatio(100);
$('#undo').onclick = undo; $('#redo').onclick = redo;
$('#clearAll').onclick = clearLayout;

/* 全屏：标准 API + Safari（iPad）的 webkit 前缀版本 */
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
function toggleFullscreen(){
  const de = document.documentElement;
  if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  else {
    const req = de.requestFullscreen || de.webkitRequestFullscreen;
    if (!req) return toast(tr('当前浏览器不支持网页全屏，可在 Safari 中「添加到主屏幕」后以全屏方式打开', 'Fullscreen is not supported here — in Safari, use "Add to Home Screen" to open it fullscreen'), 'error');
    Promise.resolve(req.call(de)).catch(() => toast(tr('无法进入全屏', 'Could not enter fullscreen'), 'error'));
  }
}
function syncFullscreen(){
  const on = !!fsEl(), b = $('#fullscreen');
  b.textContent = '⛶ ' + (on ? tr('退出全屏', 'Exit fullscreen') : tr('全屏', 'Fullscreen'));
  b.title = (on ? tr('退出全屏', 'Exit fullscreen') : tr('全屏', 'Fullscreen')) + ' (Shift+F)';
}
$('#fullscreen').onclick = toggleFullscreen;
['fullscreenchange', 'webkitfullscreenchange'].forEach(t => document.addEventListener(t, syncFullscreen));
// 已从主屏幕以独立 App 方式打开时本就是全屏，隐藏按钮
if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) $('#fullscreen').hidden = true;
$('#tgLib').onclick = () => drawer('lib');
$('#tgPanel').onclick = () => drawer('panel');
// 触屏上点菜单以外的地方收起「文件」菜单
document.addEventListener('pointerdown', e => { const m = $('details.menu'); if (m.open && !m.contains(e.target)) m.open = false; });
matchMedia('(max-width:1100px)').addEventListener('change', () => drawer(null));
drawer(null);                                  // 恢复上次的面板收起状态
$('#exportPng').onclick = exportPNG;
function exportJson(){ download(tr('户型装修方案', 'floor-plan-design') + '.json', new Blob([JSON.stringify(state, null, 2)], {type:'application/json'})); }
$('#exportJson').onclick = exportJson;
$('#importJson').onclick = () => $('#fileIn').click();
function importPlanText(txt){
  try { const s = JSON.parse(txt); if (!Array.isArray(s.furniture)) throw 0; const b = snap(); replaceState(fixState(s)); ui.sel = null; commit(b); renderAll(); toast(tr('方案已导入', 'Plan imported')); }
  catch(err){ toast(tr('文件格式不正确', 'Invalid file format'), 'error'); }
}
$('#fileIn').onchange = e => {
  const file = e.target.files[0]; if (!file) return;
  file.text().then(importPlanText);
  e.target.value = '';
};
function resetPlan(){ if (confirm(tr('恢复为默认设计方案？（可撤销）', 'Reset to the default design? (undoable)'))){ const b = snap(); replaceState(defaultState()); ui.sel = null; commit(b); renderAll(); } }
$('#reset').onclick = resetPlan;
// 横竖屏切换、表头换行等都会改变画布尺寸；尺寸从 0 恢复（如首次布局）时重新适应窗口
// 其余尺寸变化（收起 / 展开面板等）保持画面中心不动
let lastW = 0, lastH = 0;
new ResizeObserver(() => {
  const w = svg.clientWidth, h = svg.clientHeight; if (!w) return;
  if (!lastW) fitView();
  else { view.x0 -= (w - lastW)/2/view.s; view.y0 -= (h - lastH)/2/view.s; applyView(); }
  lastW = w; lastH = h;
}).observe(svg);

function setLang(l){
  setLangCode(l); try { window.desktop?.setLanguage(l); } catch(e) {}
  applyStaticLang(); syncFullscreen(); syncModeHint(); syncPaneBtns();
  const af = $('#allFloorsBtn'); if (af) af.textContent = tr('全楼','All floors');
  const sn = $('#snap3dBtn'); if (sn) sn.textContent = tr('吸附','Snap');
  buildLib(); syncDrawOpts(); renderFloorBar(); renderOpenings(); renderAll(); updatePlacementBar();
  $('#tip').textContent = window.desktop ? '' : TIPS()[viewMode];
  window.View3D?.relang();
  effects.langChanged?.();
}
$('#langSel').onclick = e => { const l = e.target.closest('[data-lang]')?.dataset.lang; if (l && l !== LANG) setLang(l); };


effects.renderAll = renderAll;
effects.toast = toast;
(window as any).select = select;
(window as any).closeDrawers = closeDrawers;
export { renderAll, select, closeDrawers, setView, is3D, setTool, drawer, fitView, zoomCenter, setRatio, toggleFullscreen, exportPNG, exportJson, importPlanText, resetPlan, clearLayout, duplicateSel, deleteSel, setLang, undo, redo, toast, download };
export { renderOpenings, renderDims, updateHeader };

function exposeE2E(){
  if (!new URLSearchParams(location.search).get('e2e')) return
  ;(window as any).__floorcraft = {
    get state(){ return state }, get ui(){ return ui }, get view(){ return view },
    getShell: () => structuredClone(shellNow()),
    toScreen(x, y){
      const pt = svg.createSVGPoint(); pt.x = x; pt.y = y
      const q = pt.matrixTransform(svg.getScreenCTM())
      return { x: q.x, y: q.y }
    },
    setTool, renderAll
  }
}

function installClearanceLayer(){
  if (window.desktop && !$('#clearanceBtn')){
    const layer = document.createElementNS('http://www.w3.org/2000/svg','g');
    layer.id = 'gClearance';
    layer.setAttribute('pointer-events','none');
    svg.insertBefore(layer,$('#gFurn'));
    const button = document.createElement('button');
    button.id = 'clearanceBtn';
    button.className = 'btn chip';
    button.dataset.en = 'Clearance';
    button.dataset.enTitle = 'Show estimated door, drawer and access space';
    button.textContent = '使用空间';
    button.title = '显示门扇、抽屉和操作所需的估算空间';
    button.setAttribute('aria-pressed','false');
    button.onclick = () => {
      showClearance = !showClearance;
      button.classList.toggle('on',showClearance);
      button.setAttribute('aria-pressed',String(showClearance));
      renderFurn();
    };
    $('#layers').append(button);
  }
}

export function bootPlanApp(){
  installClearanceLayer();
  syncPlacements();
  injectStructuralUi();
  if (window.desktop) closeEditorDisplay = installEditorChrome(activateTool,applyPlanTransform);

  applyStaticLang(); syncFullscreen();
  prepareLibForLevel();
  buildDefs(); buildLib(); renderOpenings(); renderDims();
  injectFloorBar();
  $('#tip').textContent = window.desktop ? '' : TIPS()['2d'];
  fitView(); renderAll();
  exposeE2E();
  if (!isLegacyShell() && !shellNow().walls.length){
    setTool('wall');
    drawer('lib', true);
    $('#lib').scrollTop = 0;
  }
}

/** Switch the editor to a different project document without reloading the page. */
export function applyProject(doc: ProjectDoc){
  setProjectDoc(doc)
  const lv = getLevel()
  cancelPlacementTarget()
  replaceState(fixState(lv.plan, lv.shell.rooms))
  undoStack.length = 0; redoStack.length = 0
  ui.sel = null; wallSelection.clear(); wallDetach = null; ui.mA = null; ui.mCur = null; wallDraft = null; openingDraft = null; wallGesture = null; openingGesture = null; clearDrawPreview()
  injectStructuralUi()
  injectFloorBar()
  prepareLibForLevel()
  setTool('select')
  buildLib(); renderOpenings(); renderDims(); fitView(); renderAll()
  if (!isLegacyShell() && !shellNow().walls.length){
    setTool('wall')
    drawer('lib', true)
    $('#lib').scrollTop = 0
  }
}

/** Rasterise the current 2D plan to a small PNG for the project gallery. */
export async function renderThumbnail(width = 640): Promise<Uint8Array | null> {
  try {
    const b = BOUNDS
    const h = Math.max(1, Math.round(width * b.h / b.w))
    const clone = svg.cloneNode(true) as SVGSVGElement
    clone.setAttribute('viewBox', `${b.x} ${b.y} ${b.w} ${b.h}`)
    clone.setAttribute('width', String(width))
    clone.setAttribute('height', String(h))
    ;['#gSel', '#gDims', '#gLabels', '#gMeasure'].forEach(sel => clone.querySelector(sel)?.replaceChildren())
    const grid = clone.querySelector('#gGrid')
    if (grid) grid.innerHTML = `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#f7f4ee"/>`
    const xml = new XMLSerializer().serializeToString(clone)
    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('thumbnail image failed'))
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml)
    })
    const cv = document.createElement('canvas')
    cv.width = width; cv.height = h
    const ctx = cv.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, width, h)
    const blob = await new Promise<Blob | null>(res => cv.toBlob(res, 'image/png'))
    if (!blob) return null
    return new Uint8Array(await blob.arrayBuffer())
  } catch {
    return null
  }
}
