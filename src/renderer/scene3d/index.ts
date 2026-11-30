// @ts-nocheck -- mechanically ported from reference/index.html (parity is enforced by tests)
import { onExternalModelLoad, renderExternalModel } from './external-models'
import { catalogCards, templateRef } from '../core/asset-library'
import type { Furniture, LibItem } from '../core/types'
import { DEFAULT_STOREY_HEIGHT } from '../../shared/project'
import { buildCatalogModel } from './catalog-models'
import { occlusionSamples, WallOcclusion } from './wall-occlusion'
import { carveCabinetRecesses, carveSinkOpening } from './cabinet-recesses'
import { cabinetLayouts } from '../core/catalog'
import { cutWall } from './wall-cutouts'
import { DragWallGuides } from './drag-wall-guides'
import { mountClearances, placedWallDistances } from '../core/wall-distances'
import { $ } from '../plan/dom'
import { ROOMS, WALLS, WALL_IDS, WINS, DOORS, SLIDES, LEVEL_REVISION, DEMO_WALL_RECTS } from '../core/data'
import { WORLD_ORIGIN } from '../core/env'
import { getLevel, getLevels, getProject } from '../core/shell'
import { walkStart } from '../core/walk-start'
import { gamepadSettings } from '../core/gamepad-settings'
import { browserWalkGamepad, walkGamepad } from './walk-gamepad'
import { effectiveFloorHoles } from '../core/levels'
import { openingGeometry, pointInPolygon, pointAt as samplePoint, normalAt, arcInfo, wallLength, wallSegmentOutline, wallCornerJoins, wallOutline, openingsByWall, solidWallIntervals } from '../core/wall-geometry'
import { state, ui, view, getF, snap, commit, currentPlacements } from '../core/state'
import { canRecess, canUseSurface, ceilingFits, ceilingItemHeight, defaultFurnitureHeight, footprint, furnitureHeight, placementContext, recessPlacement, requiresPlacement, resolvedPlacement, surfacePlacement, topHeight, usesCeiling, usesWorktopHeight, wallItemHeight, wallPlacement } from '../core/placement'
import { area, snapMove } from '../core/geometry'
import { COARSE, TAP } from '../core/env'
import { tr, nm } from '../core/i18n'
import { esc } from '../core/html'
import { cloneFurniture, renderAll, download, toast, placementTool, placingLibraryAsset, pickPlacementTarget, reportPlacementFailure, cancelPlacementTarget, selectedArchitectureGuides, wallDistanceOutlines } from '../plan/app'

/* ============================================================
 *  3D 场景（three.js）—— 与 2D 共用 state / ui，切换时带过渡动画：
 *  2D → 3D：3D 相机先以正俯视对齐当前 2D 视口（比例、位置一致），
 *           交叉淡入后镜头倾斜环绕、墙体从地面升起、家具随后立起；
 *  3D → 2D：反向——家具收起、墙体下沉、镜头回到正俯视并淡出到平面图。
 * ============================================================ */
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {PointerLockControls} from 'three/addons/controls/PointerLockControls.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {CSS2DRenderer, CSS2DObject} from 'three/addons/renderers/CSS2DRenderer.js';

const stage = $('#stage'), host = $('#view3d');
let OX = WORLD_ORIGIN[0], OY = WORLD_ORIGIN[1];       // 户型中心放在世界原点
// The full-wall button retains the reference data-cut value. Its geometry uses the active storey height.
const FULL_CUT = 2.8, FOV = 45;
const PENDING_PREVIEW_LIFT = .04;
const storeyMetres = (level = getLevel()) => level.storeyHeight / 1000;
const cutHeight = (level = getLevel()) => opt.cut === FULL_CUT ? storeyMetres(level) : Math.min(opt.cut, storeyMetres(level));
const wx = x => (x - OX) / 1000, wz = y => (y - OY) / 1000, M = v => v / 1000;
const SW = () => host.clientWidth, SH = () => host.clientHeight;
const opt = {cut:FULL_CUT, furn:true, labels:true, night:false, hour:10, mode:'orbit', wallOcclusion:true};

let inited = false, active = false, raf = 0, anim = null, fly = null;
let frameDirty = true;
function invalidateFrame(){ frameDirty = true; }
let renderer, labelRenderer, scene, camera, orbit, walkCtl, hemi, sun, ground, glassMat, wallMat, capMat, frameMat;
let archFloor, archUp, furnG, labelG, lampG, colliders = [], selKey = null, selHelper = null;
let dragWallGuides;
let furnitureGuidesActive = false, architectureGuideKey = '', guideRevision = 0;
const auxG = new THREE.Group();
const wallOcclusion = new WallOcclusion();
let wallOcclusionDirty = true;
let allFloorsOn = false, activeElevM = 0;
let sigArch = '', sigFurn = '', sigLabels = '', grow = 1, furnGrow = 1;
let furnTopY = 2.6, wallClipOn = false, furnClipOn = false, clipWallDirty = false, clipFurnDirty = false;
const clipMats = new Map();
const _furnBox = new THREE.Box3();
const furnitureCutBounds = new Map();
// 剖切面法线朝下：保留 y 较小的部分。过渡期把模型略抬离地面，避免底面和地砖共面。
const wallClip = new THREE.Plane(new THREE.Vector3(0, -1, 0), FULL_CUT);
const furnClip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 2.6);
const RISE_LIFT = .008;
const doors = [], keys = {};

/* ======================= 初始化 ======================= */
function init(){
  if (inited) return; inited = true;
  renderer = new THREE.WebGLRenderer({antialias:true, preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(SW(), SH());
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  host.prepend(renderer.domElement);
  labelRenderer = new CSS2DRenderer();
  labelRenderer.setSize(SW(), SH());
  Object.assign(labelRenderer.domElement.style, {position:'absolute', inset:'0', pointerEvents:'none'});
  host.appendChild(labelRenderer.domElement);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(FOV, SW()/SH(), .05, 300);
  orbit = new OrbitControls(camera, renderer.domElement);
  if (window.desktop) orbit.zoomSpeed = 2.8 * Math.max(1,Math.floor(devicePixelRatio));
  orbit.addEventListener('change', invalidateFrame);
  orbit.enableDamping = true; orbit.maxPolarAngle = Math.PI*.495; orbit.minDistance = 1.5; orbit.maxDistance = 45;
  walkCtl = new PointerLockControls(camera, host);
  walkCtl.addEventListener('lock', () => {
    if (opt.mode !== 'walk') walkCtl.unlock();
    syncWalkUI();
  });
  walkCtl.addEventListener('unlock', () => {
    clearWalkKeys();
    if (opt.mode === 'walk' && !connectedPad) leaveWalkFullscreen();
    syncWalkUI();
  });

  hemi = new THREE.HemisphereLight(0xfff8ee, 0xb9a88f, 1.1);
  sun = new THREE.DirectionalLight(0xfff1dd, 2.6);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(COARSE ? 2048 : 4096);   // 平板 GPU 用小一点的阴影贴图
  Object.assign(sun.shadow.camera, {left:-11, right:11, top:11, bottom:-11, near:1, far:60});
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({color:0xf2eee7, roughness:1}));
  ground.rotation.x = -Math.PI/2; ground.position.y = -0.015; ground.receiveShadow = true;
  scene.add(hemi, sun, sun.target, ground);

  const pm = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  envTex = pm.fromScene(room, .04).texture;
  room.dispose(); pm.dispose();
  glassMat = new THREE.MeshPhysicalMaterial({color:0xcfe6ef, roughness:.05, transparent:true, opacity:.28, depthWrite:false, side:THREE.DoubleSide});
  wallMat = mat('#f4f1eb', {roughness:.92}); capMat = mat('#34312d', {roughness:.9}); frameMat = mat('#5d6166', {roughness:.5, metalness:.4});

  archFloor = new THREE.Group(); archUp = new THREE.Group(); furnG = new THREE.Group(); labelG = new THREE.Group(); lampG = new THREE.Group();
  auxG.visible = false;
  scene.add(archFloor, archUp, furnG, labelG, lampG, auxG);
  if (window.desktop){ dragWallGuides = new DragWallGuides(); scene.add(dragWallGuides.group); }

  const cv = renderer.domElement; let downAt = null, look = null;
  cv.addEventListener('webglcontextrestored', invalidateFrame);
  cv.addEventListener('pointerdown', e => {
    if (!window.desktop || e.isPrimary && e.button === 0){
      downAt = {id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
    } else if (downAt) downAt.moved = true;
    window.closeDrawers();
    if (touchWalk && !look){ look = {id:e.pointerId, x:e.clientX, y:e.clientY}; cv.setPointerCapture(e.pointerId); }
  });
  cv.addEventListener('pointermove', e => {
    if (window.desktop && downAt?.id === e.pointerId &&
        Math.hypot(e.clientX-downAt.x,e.clientY-downAt.y) >= TAP) downAt.moved = true;
    if (!look || e.pointerId !== look.id) return;
    lookBy(e.clientX - look.x, e.clientY - look.y); look.x = e.clientX; look.y = e.clientY;
  });
  cv.addEventListener('pointercancel', e => {
    if (look?.id === e.pointerId) look = null;
    if (downAt?.id === e.pointerId) downAt = null;
  });

  // Capture furniture drags before OrbitControls can start moving the camera.
  let fdrag = null;
  host.addEventListener('pointerdown', e => {
    if (e.target !== cv || !e.isPrimary || (window.desktop && e.button !== 0) || anim || opt.mode !== 'orbit' || placementTool() || placingLibraryAsset()) return;
    const h = pick(e), f = h?.fid && getF(h.fid);
    if (!f) return;
    const selected = ui.sel?.kind === 'furn' && ui.sel.id === f.id;
    if (window.desktop && !selected) return;
    const g = groundAt(e.clientX, e.clientY);
    const targetMode = window.desktop && (['wall','recess'].includes(f.placement?.kind) ? f.placement.kind :
      usesCeiling(f.type) ? 'ceiling' : canUseSurface(f.type) ? 'surface' : null);
    if (!g && !targetMode) return;
    if (!selected) window.select?.({kind:'furn', id:f.id});
    fdrag = {
      id:f.id, pid:e.pointerId, sx:e.clientX, sy:e.clientY, ox:g ? g.x - f.cx : 0, oy:g ? g.y - f.cy : 0,
      before:snap(), initial:{...f}, moved:false, targetMode, candidate:null, error:null,
      allowFreePlacement:targetMode === 'surface' && !requiresPlacement(f.type) && f.placement?.kind !== 'surface',
      copy:!!window.desktop && (e.metaKey || e.ctrlKey), copyItem:null, copyReady:false,
      wallOutlines:window.desktop ? wallDistanceOutlines() : null,
      grabHeight:h.point ? h.point.y * 1000 - activeElevM * 1000 - (f.placement?.bottom ?? 0) : 0
    };
    orbit.enabled = false; fly = null; cv.setPointerCapture(e.pointerId);
  }, true);
  function updateFurnitureDrag(e){
    const original = getF(fdrag.id);
    if (!original) return;
    if (fdrag.copy && !fdrag.copyItem) fdrag.copyItem = cloneFurniture(original);
    const f = fdrag.copyItem ?? original;
    invalidateFrame();
    fdrag.moved = true; cv.style.cursor = 'grabbing';
    furnitureGuidesActive = true;
    const g = groundAt(e.clientX, e.clientY);
    if (fdrag.targetMode){
      const hit = placementAt(f,e.clientX,e.clientY,fdrag.targetMode,fdrag.grabHeight,
        ['wall','recess'].includes(f.placement?.kind) ? f.placement.wallId : undefined);
      fdrag.candidate = hit.furniture;
      fdrag.error = hit.error;
      showPlacementPreview(fdrag.candidate);
      if (fdrag.candidate || !fdrag.allowFreePlacement){
        if (fdrag.candidate) showDragWallDistances(fdrag.candidate);
        else if (g) showDragWallDistances({...f,cx:g.x-fdrag.ox,cy:g.y-fdrag.oy,placement:undefined});
        else dragWallGuides?.clear();
        return;
      }
    }
    if (!g){ dragWallGuides?.clear(); return; }
    [f.cx, f.cy] = snapMove(f, g.x - fdrag.ox, g.y - fdrag.oy,e.shiftKey);
    if (fdrag.copy){
      fdrag.copyReady = true;
      showPlacementPreview(f);
      showDragWallDistances(f);
      return;
    }
    if (!window.desktop){
      furnG.children.find(o => o.userData.fid === f.id)?.position.set(wx(f.cx), 0, wz(f.cy));
      return;
    }
    const ctx = currentPlacements();
    showDragWallDistances(f,ctx);
    for (const node of furnG.children){
      const item = ctx.furniture.get(node.userData.fid);
      if (item){
        const pose = resolvedPlacement(item,ctx);
        node.position.set(wx(pose.cx), pose.kind === 'pending' ? PENDING_PREVIEW_LIFT : M(pose.base), wz(pose.cy));
        node.rotation.y = -pose.rot * Math.PI/180;
      }
    }
  }
  function showDragWallDistances(f,ctx = currentPlacements()){
    if (!f || !fdrag.wallOutlines){ dragWallGuides?.clear(); return; }
    const pose = resolvedPlacement(f,ctx);
    dragWallGuides.show(placedWallDistances(f,fdrag.wallOutlines,ctx),activeElevM + M(pose.base) + .045,OX,OY,mountClearances(f,ctx),activeElevM);
  }
  cv.addEventListener('pointermove', e => {
    if (!fdrag || e.pointerId !== fdrag.pid || (!fdrag.moved && Math.hypot(e.clientX-fdrag.sx,e.clientY-fdrag.sy) < TAP)) return;
    updateFurnitureDrag(e);
  });
  const endF = e => {
    if (!fdrag || e.pointerId !== fdrag.pid) return;
    const cancel = e.type !== 'pointerup';
    if (fdrag.moved && !cancel && fdrag.targetMode) updateFurnitureDrag(e);
    const d = fdrag, f = d.copyItem ?? getF(d.id);
    fdrag = null; orbit.enabled = true; cv.style.cursor = '';
    dragWallGuides?.clear();
    furnitureGuidesActive = false; architectureGuideKey = '';
    invalidateFrame();
    showPlacementPreview(null);
    if (!f || !d.moved || (d.copy && !d.copyReady && !d.candidate)) return;
    if (!window.desktop){ commit(d.before); renderAll(); return; }
    if (cancel || (d.targetMode && !d.candidate && (!d.allowFreePlacement || d.error === 'fit'))){
      if (!d.copy) Object.assign(f,d.initial);
      if (!cancel) reportPlacementFailure(d.targetMode,d.error);
      sigFurn = ''; renderAll();
      return;
    }
    if (d.candidate) Object.assign(f,d.candidate);
    if (d.copy){
      state.furniture.push(f);
      ui.sel = {kind:'furn',id:f.id};
    }
    commit(d.before); renderAll();
  };
  cv.addEventListener('pointerup', endF); cv.addEventListener('pointercancel', endF);
  cv.addEventListener('lostpointercapture', endF);
  document.addEventListener('keydown',e => {
    if (window.desktop && e.key === 'Escape' && fdrag){
      endF({pointerId:fdrag.pid,type:'cancel'});
      e.preventDefault();
    }
  });

  cv.addEventListener('pointerup', e => {
    const tap = downAt && Math.hypot(e.clientX-downAt.x,e.clientY-downAt.y) <= TAP &&
      (!window.desktop || downAt.id === e.pointerId && !downAt.moved);
    if (window.desktop && downAt?.id === e.pointerId) downAt = null;
    if (look?.id === e.pointerId){
      look = null;
      if (tap){ const h = pick(e); if (h?.door && h.dist < 3.5) h.door.open = !h.door.open; }   // 漫游时点门开关
      return;
    }
    if (opt.mode === 'walk' && tap && e.button === 0 && !walkCtl.isLocked && !touchWalk && !connectedPad){
      startPointerWalk();
      return;
    }
    if (anim || opt.mode !== 'orbit' || !tap) return;
    if (placingLibraryAsset() && (!e.isPrimary || e.button !== 0)) return;
    if (pickPlacementTarget(e.clientX,e.clientY)) return;
    const h = pick(e);
    if (h?.door) h.door.open = !h.door.open;
    else if (h?.fid) window.select({kind:'furn', id:h.fid});
    else if (h?.structure) window.select(h.structure,e.metaKey || e.ctrlKey);
    else if (h?.room) window.select({kind:'room', id:h.room});
    else window.select(null);
  });
  new ResizeObserver(resizeView).observe(host);
  bindUI();
}

const viewportSize = new THREE.Vector2();
function resizeView(){
  const width = SW(), height = SH();
  if (!width || !height) return;
  renderer.getSize(viewportSize);
  if (width === viewportSize.x && height === viewportSize.y) return;
  invalidateFrame();
  renderer.setSize(width, height); labelRenderer.setSize(width, height);
  camera.aspect = width/height; camera.updateProjectionMatrix();
}

/* ======================= 材质 ======================= */
const matCache = new Map(), previewMatCache = new Map();
let previewing = false;
let envTex = null, envK = 1;
function mat(color, o = {}){
  const key = color + JSON.stringify(o);
  const cache = previewing ? previewMatCache : matCache;
  if (!cache.has(key)){
    const m = new THREE.MeshStandardMaterial({color, roughness:.7, ...o});
    // 金属 / 光滑表面挂环境反射，墙面等哑光材质不挂，避免整体变亮
    if (!previewing && envTex && (m.metalness > 0 || m.roughness < .4)){ m.envMap = envTex; m.userData.env = m.metalness > .5 ? 1 : .5; m.envMapIntensity = m.userData.env*envK; }
    cache.set(key, m);
  }
  return cache.get(key);
}
function rng(seed){ return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rgbK = (hex, k) => { const n = parseInt(hex.slice(1), 16); const f = v => Math.max(0, Math.min(255, Math.round(v*k))); return `rgb(${f(n>>16&255)},${f(n>>8&255)},${f(n&255)})`; };
// 地面贴图按真实尺寸平铺（UV 单位 = 米）
const TEX = {
  wood:{sx:1.8, sy:.36, base:'#d6b58a', rough:.55}, walnut:{sx:1.8, sy:.36, base:'#9a6f4b', rough:.5},
  tile800:{sx:.8, sy:.8, base:'#ebe6dd', grout:'#cfc6b7', rough:.3}, tile600:{sx:.6, sy:.6, base:'#dfe3e0', grout:'#bfc6c1', rough:.35},
  antislip:{sx:.3, sy:.3, base:'#d3d8d4', grout:'#aab2ac', rough:.8}, marble:{sx:1.2, sy:1.2, base:'#f2efe9', grout:'#d9d2c4', rough:.18},
  terrazzo:{sx:.5, sy:.5, base:'#e6dfd3', rough:.4}, carpet:{sx:.3, sy:.3, base:'#c6bfd2', rough:1},
};
const floorMats = {};
function floorMat(kind){
  if (floorMats[kind]) return floorMats[kind];
  const s = TEX[kind] || TEX.tile800, R = rng(kind.length*977 + 13), cv = document.createElement('canvas');
  const wood = kind === 'wood' || kind === 'walnut';
  cv.width = wood ? 1024 : 512; cv.height = wood ? 205 : 512;
  const g = cv.getContext('2d'), W = cv.width, Hh = cv.height;
  g.fillStyle = s.base; g.fillRect(0, 0, W, Hh);
  if (wood){
    const rowH = Hh/2, joints = [[W*2/3], [W/3]];
    for (let r = 0; r < 2; r++){
      let x0 = 0;
      [...joints[r], W].forEach(x1 => {
        g.fillStyle = rgbK(s.base, .9 + R()*.2); g.fillRect(x0, r*rowH, x1-x0, rowH);
        g.strokeStyle = rgbK(s.base, .8); g.globalAlpha = .35; g.lineWidth = 1.2;
        for (let k = 0; k < 7; k++){ const y = r*rowH + 6 + R()*(rowH-12); g.beginPath(); g.moveTo(x0, y);
          for (let x = x0; x <= x1; x += 40) g.lineTo(x, y + Math.sin(x*.02 + k)*2.5); g.stroke(); }
        g.globalAlpha = 1; g.fillStyle = rgbK(s.base, .62); g.fillRect(x1-1.5, r*rowH, 3, rowH); x0 = x1;
      });
      g.fillStyle = rgbK(s.base, .62); g.fillRect(0, r*rowH, W, 2.5);
    }
  } else if (kind === 'marble'){
    g.strokeStyle = 'rgba(160,150,135,.35)';
    for (let k = 0; k < 6; k++){ g.lineWidth = 1 + R()*3; g.beginPath(); g.moveTo(R()*W, 0); g.bezierCurveTo(R()*W, R()*Hh, R()*W, R()*Hh, R()*W, Hh); g.stroke(); }
  } else if (kind === 'terrazzo'){
    const cs = ['#b9a58c','#8fa3a0','#c9b7a2','#a88f76','#7e8a86'];
    for (let k = 0; k < 160; k++){ g.fillStyle = cs[k%5]; g.beginPath(); g.arc(R()*W, R()*Hh, 2 + R()*7, 0, 7); g.fill(); }
  } else {
    for (let k = 0; k < 1500; k++){ g.fillStyle = `rgba(0,0,0,${R()*.04})`; g.fillRect(R()*W, R()*Hh, 2, 2); }
  }
  if (s.grout){ g.fillStyle = s.grout; g.fillRect(0, 0, W, 3); g.fillRect(0, 0, 3, Hh); }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1/s.sx, 1/s.sy);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return floorMats[kind] = new THREE.MeshStandardMaterial({map:t, roughness:s.rough});
}

/* ======================= 几何小工具（y = 底面高度） ======================= */
const asMat = m => typeof m === 'string' ? mat(m) : m;
const sh = o => { o.castShadow = o.receiveShadow = true; return o; };
const mesh = (geo, m) => sh(new THREE.Mesh(geo, asMat(m)));
const rot = (o, x = 0, y = 0, z = 0) => { o.rotation.set(x, y, z); return o; };
function box(w, h, d, m, x = 0, y = 0, z = 0){
  const o = mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h/2, z); return o;
}
function rbox(w, h, d, m, x = 0, y = 0, z = 0, r = .04){
  const o = mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w/2-.001, h/2-.001, d/2-.001)), m); o.position.set(x, y + h/2, z); return o;
}
function cyl(rt, rb, h, m, x = 0, y = 0, z = 0, seg = 28){
  const o = mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y + h/2, z); return o;
}
// 旋转体：pts = [[半径, 高度], …] 自下而上，y = 底面
function lathe(pts, m, x = 0, y = 0, z = 0, seg = 40){
  const o = mesh(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(Math.max(r, 1e-4), h)), seg), m); o.position.set(x, y, z); return o;
}
// 两点之间的圆杆，r0 在 a 端、r1 在 b 端（收分椅腿、斜撑）
function rod(a, b, r0, m, r1 = r0, seg = 12){
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), o = mesh(new THREE.CylinderGeometry(r1, r0, A.distanceTo(B), seg), m);
  o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); return o;
}
// 沿曲线的圆管（水龙头、扶手、灯臂）
const tube = (pts, r, m, seg = 40) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'), seg, r, 10), m);
// 椭球（靠垫、叶片、豆袋），y = 中心
function blob(rx, ry, rz, m, x = 0, y = 0, z = 0, seg = 24){
  const o = mesh(new THREE.SphereGeometry(1, seg, Math.round(seg*.7)), m); o.scale.set(rx, ry, rz); o.position.set(x, y, z); return o;
}
// 水平圆环，y = 中心
function ring(R, r, m, x = 0, y = 0, z = 0){ const o = mesh(new THREE.TorusGeometry(R, r, 10, 48), m); o.rotation.x = Math.PI/2; o.position.set(x, y, z); return o; }
function rrect(w, d, r){
  const s = new THREE.Shape(), x = -w/2, y = -d/2; r = Math.min(r, w/2 - .001, d/2 - .001);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}
// 中空圆角框（浴缸、水槽沿、椅背框）：外 w×d、壁厚 t、高 h
function shell(w, d, h, t, r, m, x = 0, y = 0, z = 0){
  const s = rrect(w, d, r); s.holes.push(rrect(w - 2*t, d - 2*t, Math.max(.004, r - t)));
  const geo = new THREE.ExtrudeGeometry(s, {depth:h, bevelEnabled:false, curveSegments:10}); geo.rotateX(-Math.PI/2);
  const o = mesh(geo, m); o.position.set(x, y, z); return o;
}
const darker = (hex, k = .8) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
const lighter = (hex, k = .2) => '#' + new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), k).getHexString();
// 四条收分腿：inset 为距边距离，r 为腿底半径（顶部略粗）
const legs = (g, w, d, h, m, inset = .05, r = .02) => [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([a, b]) => g.add(rod([a*(w/2-inset), 0, b*(d/2-inset)], [a*(w/2-inset), h, b*(d/2-inset)], r*.7, m, r)));
const metal = () => mat('#cfd2d4', {metalness:.9, roughness:.25});
const chrome = () => mat('#eef0f2', {metalness:1, roughness:.08});
const hwMat = () => mat('#b9b3a8', {metalness:.85, roughness:.3});
const blackMetal = () => mat('#2b2b2d', {metalness:.6, roughness:.4});
const mirror = () => mat('#dfeaee', {metalness:.55, roughness:.06});
const ceramic = (o = {}) => mat('#fbfbf9', {roughness:.12, ...o});
const fabric = c => mat(c, {roughness:.96});
const woodM = c => mat(c, {roughness:.55});
const screenMat = (glow = '#1a2636') => mat('#0b0e13', {roughness:.1, metalness:.3, emissive:glow, emissiveIntensity:.35});
const glowMat = (c = '#fff4dc', e = '#ffdca0', k = .5) => mat(c, {emissive:e, emissiveIntensity:k, roughness:.9, side:THREE.DoubleSide});

// 拉手：y 为拉手中心，z 为门板正面
function pull(g, len, vert, x, y, z){
  const m = hwMat(), o = new THREE.Group();
  o.add(vert ? box(.01, len, .01, m, 0, -len/2, .028) : box(len, .01, .01, m, 0, -.005, .028));
  [-1, 1].forEach(s => o.add(vert ? box(.008, .008, .028, m, 0, s*(len/2 - .015) - .004, .014) : box(.008, .008, .028, m, s*(len/2 - .015), -.004, .014)));
  o.position.set(x, y, z); g.add(o);
}
function knob(g, x, y, z){ const k = cyl(.011, .014, .02, hwMat(), x, y - .01, z + .01, 16); k.rotation.x = Math.PI/2; g.add(k, blob(.014, .014, .008, hwMat(), x, y, z + .022, 12)); }
// 柜门 / 抽屉面板：x0..x0+w、y0..y0+h 区域内 nx 列 × ny 行，正面朝 +z（z = 柜体正面）
// hd：'bar' 金属拉手 | 'knob' 圆钮 | 'edge' 顶部隐形拉槽 | 'none'；hy：门拉手中心高度（null = 面板中部）
function fronts(g, x0, y0, w, h, z, nx, ny, m, hd = 'bar', hy = null){
  const gap = .005, pw = w/nx, ph = h/ny, fz = z + .018;
  g.add(box(w, h, .002, '#2a2724', x0 + w/2, y0, z + .001));                     // 缝隙里透出的暗色
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++){
    const cx = x0 + pw*(i + .5), yb = y0 + ph*j, drawer = ph < .4 && pw >= ph;
    g.add(rbox(pw - gap, ph - gap, .018, m, cx, yb + gap/2, z + .009, .003));
    if (hd === 'none') continue;
    if (hd === 'edge'){ g.add(box(pw - .05, .01, .006, '#3c3a37', cx, yb + ph - gap - .018, fz)); continue; }
    if (drawer){ hd === 'knob' ? knob(g, cx, yb + ph/2, fz) : pull(g, Math.min(.3, pw*.45), false, cx, yb + ph/2, fz); continue; }
    const len = Math.min(.45, ph*.35), hx = nx === 1 ? cx + pw/2 - .045 : (i % 2 ? cx - pw/2 + .04 : cx + pw/2 - .04);
    const y = Math.min(yb + ph - .05 - len/2, Math.max(yb + .05 + len/2, hy ?? yb + ph/2));
    hd === 'knob' ? knob(g, hx, y, fz) : pull(g, len, true, hx, y, fz);
  }
}
const vasePts = (r, h) => [[0, 0], [r*.65, 0], [r, h*.32], [r*.92, h*.62], [r*.42, h*.86], [r*.5, h]];
function vase(g, x, y, z, r, h, c, R, flowers = true){
  g.add(lathe(vasePts(r, h), mat(c, {roughness:.35, side:THREE.DoubleSide}), x, y, z, 32));
  if (!flowers) return;
  const cols = ['#f3e6d8', '#e8b4a0', '#f6d27a', '#ffffff'];
  for (let k = 0; k < 5; k++){
    const a = k*1.26 + R()*.4, s = .03 + R()*.05, top = [x + Math.cos(a)*s, y + h + .12 + R()*.14, z + Math.sin(a)*s];
    g.add(rod([x, y + h*.6, z], top, .003, '#6f8f4a', .003, 6), blob(.022, .018, .022, cols[k % 4], ...top, 12));
  }
}
function tableLamp(g, x, y, z, s = 1){
  g.add(lathe([[0, 0], [.06*s, 0], [.075*s, .05*s], [.08*s, .12*s], [.055*s, .2*s], [.018*s, .25*s], [.012*s, .3*s]], ceramic({roughness:.3}), x, y, z, 32));
  g.add(lathe([[.13*s, 0], [.1*s, .18*s]], glowMat('#f6ecd9', '#ffdca0', .35), x, y + .26*s, z, 40), blob(.03*s, .03*s, .03*s, glowMat('#fff', '#ffe2b0', 1), x, y + .31*s, z, 12));
}
const plate = (g, r, x, y, z) => g.add(lathe([[0, 0], [r*.6, 0], [r*.72, .008], [r, .02]], ceramic({side:THREE.DoubleSide}), x, y, z, 32));

/* ======================= 家具模型（局部坐标：背面朝 -z） ======================= */
const singleSinkDeck = .18;
const singleSinkBowl = (w,d) => [w*.86,d*.70];

function buildFurniture(f, ceiling = storeyMetres(), pose = null){
  const desktop = !!window.desktop;
  const g = new THREE.Group(), w = M(f.w), d = M(f.d), c = f.color || '#ddd', bz = -d/2, R = rng(Math.round(f.w*7 + f.d*13 + f.cx + f.cy));
  const external = desktop && f.type.startsWith('asset-');
  if (external) g.add(renderExternalModel(f.assetRef,[f.w,f.d,f.height ?? 800],c) ?? box(w,M(f.height ?? 800),d,c));
  else switch (f.type){
    case 'bed': case 'headlessbed': {
      const fr = woodM('#8d7258'), fab = fabric(c), fh = .3, mt = .22, top = fh + mt;
      g.add(box(w - .12, .06, d - .14, '#4a3e33', 0, 0, .03), rbox(w, fh - .06, d - .08, fr, 0, .06, .04, .015));        // 内缩踢脚 + 床箱
      if (f.type === 'bed'){
        const n = Math.max(3, Math.round(w/.28)), sw = (w - .04)/n;
        g.add(rbox(w, 1.08, .06, fr, 0, 0, bz + .03, .012));
        for (let i = 0; i < n; i++) g.add(rbox(sw - .006, .62, .06, fabric(darker(c, .8)), -w/2 + .02 + sw*(i + .5), .42, bz + .08, .025));
      }
      const md = d - .13, dd = md*.66, dz = d/2 - .015 - dd/2;
      g.add(rbox(w - .06, mt, md, '#f6f3ee', 0, fh, bz + .11 + md/2, .07));                                              // 床垫
      g.add(rbox(w + .02, .27, dd, fab, 0, top - .2, dz, .04), rbox(w + .024, .06, .22, fabric('#fbfaf7'), 0, top + .025, dz - dd/2 + .11, .025));   // 被子 + 翻边
      g.add(rbox(w + .05, .285, .42, fabric(darker(c, .62)), 0, top - .205, d/2 - .35, .03));                               // 床尾巾
      const np = w >= 1.3 ? 2 : 1, pw = (w - .16 - (np-1)*.06)/np;
      for (let i = 0; i < np; i++){
        const x = -w/2 + .08 + pw/2 + i*(pw + .06);
        g.add(rot(rbox(pw, .15, .42, fabric('#ffffff'), x, top - .01, bz + .34, .07), -.28), rot(rbox(pw*.62, .3, .1, fabric(i ? '#efe7da' : darker(c, .7)), x, top, bz + .54, .045), -.3));
      }
      break;
    }
    case 'sofa': case 'armchair': {
      const fab = fabric(c), dk = fabric(darker(c, .88)), a = Math.min(.18, w*.14), n = f.type === 'armchair' ? 1 : (w > 2.2 ? 3 : 2), cw = (w - 2*a)/n, bd = Math.min(.2, d*.24), lh = .12, sd = d - bd - .02;
      legs(g, w, d, lh, woodM('#3a3027'), .07, .018);
      g.add(rbox(w, .16, d, dk, 0, lh, 0, .03), rbox(w, .73, bd, dk, 0, lh, bz + bd/2, .06));
      [-1, 1].forEach(s => g.add(rbox(a, .5, d, dk, s*(w/2 - a/2), lh, 0, .07)));
      for (let i = 0; i < n; i++){
        const x = -w/2 + a + cw/2 + i*cw;
        g.add(rbox(cw - .012, .15, sd, fab, x, lh + .16, bz + bd + sd/2, .055), rot(rbox(cw - .03, .44, .16, fab, x, lh + .3, bz + bd + .08, .07), -.16));
      }
      if (n > 1) [-1, 1].forEach(s => g.add(rot(rbox(.42, .42, .12, fabric(s < 0 ? '#ece5d8' : darker(c, .7)), s*(w/2 - a - .26), lh + .32, bz + bd + .22, .06), -.3, s*-.25)));
      else g.add(rot(rbox(.4, .26, .1, fabric('#ece5d8'), 0, lh + .33, bz + bd + .2, .05), -.25));
      break;
    }
    case 'cornersofa': {
      const k = Math.min(.95, d*.56, w*.4), b = .2, fab = fabric(c), dk = fabric(darker(c, .88)), lh = .1, sw = (w - b - .2)/2;
      [[-w/2+.07, bz+.07], [w/2-.07, bz+.07], [w/2-.07, bz+k-.07], [-w/2+.07, d/2-.07], [-w/2+k-.07, d/2-.07], [-w/2+k-.07, bz+k-.07]]
        .forEach(([x, z]) => g.add(rod([x, 0, z], [x, lh, z], .012, woodM('#3a3027'), .018)));
      g.add(rbox(w, .18, k, dk, 0, lh, bz + k/2, .03), rbox(k, .18, d - k + .02, dk, -w/2 + k/2, lh, bz + k + (d - k)/2 - .01, .03));
      g.add(rbox(w, .72, b, dk, 0, lh, bz + b/2, .06), rbox(b, .72, d, dk, -w/2 + b/2, lh, 0, .06), rbox(.2, .5, k, dk, w/2 - .1, lh, bz + k/2, .07), rbox(k, .5, .2, dk, -w/2 + k/2, lh, d/2 - .1, .07));
      for (let i = 0; i < 2; i++){
        const x = -w/2 + b + sw/2 + i*sw;
        g.add(rbox(sw - .012, .15, k - b - .02, fab, x, lh + .18, bz + b + (k - b)/2, .055), rot(rbox(sw - .04, .42, .16, fab, x, lh + .3, bz + b + .07, .07), -.16));
      }
      g.add(rbox(k - b - .02, .15, d - k - .22, fab, -w/2 + b + (k - b)/2, lh + .18, bz + k + (d - k - .2)/2, .055));
      const L = d - .2 - b - .18, nl = Math.max(1, Math.round(L/.75));
      for (let i = 0; i < nl; i++) g.add(rot(rbox(.16, .42, L/nl - .03, fab, -w/2 + b + .07, lh + .3, bz + b + .18 + L/nl*(i + .5), .07), 0, 0, .16));
      g.add(rot(rbox(.42, .42, .12, fabric('#ece5d8'), -w/2 + b + .3, lh + .34, bz + b + .24, .06), -.35, .6), rot(rbox(.4, .4, .12, fabric(darker(c, .7)), w/2 - .5, lh + .34, bz + b + .2, .06), -.3, -.25));
      break;
    }
    case 'nightstand': {
      const wm = woodM(c);
      legs(g, w, d, .1, woodM('#5a4a3b'), .04, .014);
      g.add(rbox(w, .4, d - .02, wm, 0, .1, -.01, .012));
      fronts(g, -w/2 + .02, .12, w - .04, .36, d/2 - .02, 1, 2, wm, 'bar');
      if (!desktop){
        tableLamp(g, -w*.12, .5, -d*.12);
        g.add(box(.16, .025, .22, '#2f5d62', w*.24, .5, .04), box(.14, .02, .2, '#e6dccd', w*.24, .525, .04));
      }
      break;
    }
    case 'wardrobe': case 'cabinet': case 'shoecab': {
      const cm = mat(c, {roughness:.55}), fz = d/2 - .02;
      if (f.type === 'wardrobe'){
        const h = 2.2, n = Math.max(1, Math.round(w/.5));
        g.add(box(w - .02, .08, d - .06, '#4a4641', 0, 0, -.03), box(w, h - .08, d - .02, cm, 0, .08, -.01));
        fronts(g, -w/2, .08, w, h - .1, fz, n, 1, cm, 'bar', 1.05);
        g.add(box(w, .02, d - .02, darker(c, .9), 0, h - .02, -.01));
      } else if (f.type === 'shoecab'){
        const h = 1.0, y0 = .16, n = Math.max(1, Math.round(w/.45));
        g.add(box(w, h - y0, d - .02, cm, 0, y0, -.01), box(w - .04, .01, .03, glowMat('#fff7e6', '#ffe9c4', .8), 0, y0 - .01, fz - .06));   // 悬空 + 底部灯带
        fronts(g, -w/2, y0, w, h - y0, fz, n, 1, cm, 'edge');
        g.add(rbox(w + .01, .025, d, woodM(darker(c, .8)), 0, h, 0, .006));
        g.add(rbox(.22, .015, .14, woodM('#6b543f'), -w*.25, h + .025, 0, .006));
        vase(g, w*.28, h + .025, -.03, .05, .2, '#d8cfc2', R);
      } else {
        const h = .85, n = Math.max(1, Math.round(w/.5));
        legs(g, w, d, .1, woodM('#3a3027'), .05, .016);
        g.add(box(w, h - .13, d - .02, cm, 0, .1, -.01));
        fronts(g, -w/2, .62, w, .2, fz, n, 1, cm, 'bar');
        fronts(g, -w/2, .1, w, .52, fz, n, 1, cm, 'bar', .52);
        g.add(rbox(w + .02, .03, d + .01, woodM(darker(c, .78)), 0, h - .03, 0, .008));
        if (!desktop){
          vase(g, w*.3, h, 0, .07, .24, '#e9e2d6', R);
          g.add(rot(box(.3, .38, .02, woodM('#3a3027'), -w*.25, h, bz + .06), -.12), rot(box(.25, .33, .005, '#d9cfbf', -w*.25, h + .03, bz + .075), -.12));   // 靠墙画框
          g.add(lathe([[0, 0], [.05, 0], [.12, .06], [.13, .07]], mat('#b8a58c', {roughness:.5, side:THREE.DoubleSide}), 0, h, .02, 32));
          for (let k = 0; k < 3; k++) g.add(blob(.035, .035, .035, ['#d98c4a', '#c9ad4f', '#b5463a'][k], Math.cos(k*2.1)*.04, h + .045, .02 + Math.sin(k*2.1)*.04, 14));
        }
      }
      break;
    }
    case 'dresser': {
      const wm = woodM(c), r = Math.min(.34, w*.3);
      [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([a, b]) => g.add(rod([a*(w/2 - .04), 0, b*(d/2 - .04)], [a*(w/2 - .05), .58, b*(d/2 - .05)], .012, wm, .02)));
      g.add(box(w - .04, .14, d - .04, wm, 0, .58), rbox(w, .03, d, wm, 0, .72, 0, .008));
      fronts(g, -w/2 + .03, .585, w - .06, .13, d/2 - .02, 2, 1, wm, 'knob');
      const mr = new THREE.Mesh(new THREE.TorusGeometry(r, .018, 12, 64), woodM(darker(c, .7))); mr.position.set(0, .77 + r, bz + .04); sh(mr);
      const mg = new THREE.Mesh(new THREE.CircleGeometry(r, 64), mirror()); mg.position.set(0, .77 + r, bz + .035);
      g.add(mr, mg, box(.08, .03, .06, woodM(darker(c, .7)), 0, .75, bz + .04));
      [['#e7c9b5', .03, .09], ['#b9d0d8', .025, .12], ['#f0e3cf', .02, .07]].forEach(([cc, rr, hh], i) => g.add(cyl(rr, rr, hh, mat(cc, {roughness:.15, transparent:true, opacity:.8}), w*.25 + i*.06, .75, .02)));
      g.add(rbox(.16, .06, .1, woodM('#6b543f'), -w*.28, .75, .03, .01));
      const sz = d/2 + .25;
      [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([a, b]) => g.add(rod([a*.13, 0, sz + b*.13], [a*.12, .4, sz + b*.12], .01, wm, .014)));
      g.add(rbox(.34, .08, .34, fabric('#e8ddd0'), 0, .4, sz, .035));
      break;
    }
    case 'desk': {
      const tm = woodM(c), bm = blackMetal();
      g.add(rbox(w, .025, d, tm, 0, .72, 0, .006));
      [-1, 1].forEach(s => {
        const x = s*(w/2 - .06);
        g.add(box(.03, .72, .03, bm, x, 0, d/2 - .06), box(.03, .72, .03, bm, x, 0, bz + .06), box(.03, .03, d - .1, bm, x, 0, 0), box(.03, .03, d - .1, bm, x, .69, 0));
      });
      g.add(box(w - .12, .04, .015, bm, 0, .66, bz + .06), box(.4, .09, d - .12, tm, w/2 - .32, .63, 0));
      pull(g, .16, false, w/2 - .32, .675, d/2 - .06);
      if (!desktop){
        const my = .745, mz = bz + .15;
        g.add(rbox(.22, .012, .16, bm, 0, my, mz, .004), rod([0, my, mz - .02], [0, my + .2, mz - .03], .012, bm));
        g.add(rbox(.62, .37, .02, '#1d1d1f', 0, my + .12, mz - .04, .006), box(.6, .33, .002, screenMat('#27405c'), 0, my + .15, mz - .029));
        g.add(rbox(.42, .015, .13, '#e8e8ea', 0, my, .06, .004), rbox(.4, .004, .11, '#d2d2d6', 0, my + .014, .06, .002), blob(.03, .015, .05, '#e8e8ea', .3, my + .012, .07, 16));
        const lx = -w/2 + .15, lz = bz + .12;
        g.add(cyl(.07, .075, .02, bm, lx, my, lz, 28), tube([[lx, my + .02, lz], [lx, my + .3, lz + .03], [lx + .12, my + .42, lz + .1]], .008, bm));
        const hd = cyl(.02, .06, .1, bm, lx + .14, my + .34, lz + .12, 24); hd.rotation.x = .5; g.add(hd);
        g.add(cyl(.04, .038, .09, ceramic({roughness:.3}), w/2 - .15, my, .05, 20), rbox(.2, .015, .28, '#3b5566', -w/2 + .3, my, .1, .004));
      }
      break;
    }
    case 'chair': {
      const lw = woodM('#6b543f'), fab = fabric(c), sy = .44;
      [[-1, 1], [1, 1]].forEach(([s]) => g.add(rod([s*(w/2 - .04), 0, d/2 - .05], [s*(w/2 - .05), sy, d/2 - .07], .012, lw, .018)));
      [-1, 1].forEach(s => g.add(rod([s*(w/2 - .04), 0, bz + .03], [s*(w/2 - .05), .86, bz + .07], .012, lw, .018)));
      g.add(box(w - .08, .025, .02, lw, 0, .15, d/2 - .06), box(w - .08, .025, .02, lw, 0, .15, bz + .05));
      [-1, 1].forEach(s => g.add(box(.02, .025, d - .12, lw, s*(w/2 - .045), .18, 0)));
      g.add(box(w - .06, .04, d - .1, lw, 0, sy - .03, 0), rbox(w - .04, .05, d - .08, fab, 0, sy, .005, .022));
      g.add(rot(rbox(w - .08, .15, .025, lw, 0, .66, bz + .065, .012), -.12), rot(box(w - .08, .025, .02, lw, 0, .52, bz + .055), -.12));
      break;
    }
    case 'bookshelf': {
      const h = 1.8, t = .022, ns = 5, wm = woodM(c), sh0 = (h - .06 - t)/ns, cols = ['#b88a6a','#6f8f8a','#d9c08c','#9aa58c','#a8675e','#e6dccd','#7d8ea3','#c9bfae'];
      g.add(box(w, h, .012, woodM(darker(c, .85)), 0, 0, bz + .006), box(t, h, d, wm, -w/2 + t/2), box(t, h, d, wm, w/2 - t/2), box(w - 2*t, .06, d - .03, wm, 0, 0, .0));
      for (let s = 0; s <= ns; s++){
        const y = s < ns ? .06 + s*sh0 : h - t; g.add(box(w - 2*t, t, d - .012, wm, 0, y, .006));
        if (s === ns) break;
        const yb = y + t, end = w/2 - t - .01; let x = -w/2 + t + .01, deco = R() < .55 ? x + R()*(w - .45) : 99;
        while (x < end - .03){
          if (x >= deco){
            deco = 99;
            if (R() < .5) vase(g, x + .07, yb, 0, .045, .16, cols[Math.floor(R()*8)], R, false);
            else for (let k = 0; k < 3; k++) g.add(box(.2 - k*.02, .028, d*.7, mat(cols[Math.floor(R()*8)], {roughness:.8}), x + .1, yb + k*.028, .01));
            x += .2; continue;
          }
          if (R() < .07){ x += .03 + R()*.05; continue; }
          const bw = .018 + R()*.03, bh = Math.min(sh0 - t - .03, .17 + R()*.13), bd = d*(.62 + R()*.22);
          if (x + bw > end) break;
          g.add(box(bw, bh, bd, mat(cols[Math.floor(R()*8)], {roughness:.75}), x + bw/2, yb, d/2 - .015 - bd/2));
          x += bw + .002;
        }
      }
      break;
    }
    case 'baycushion':
      g.add(rbox(w, .08, d, fabric(c), 0, .45, 0, .03));
      g.add(rot(rbox(w - .1, .34, .14, fabric('#ffffff'), 0, .52, bz + .14, .06), .25), rot(rbox(w - .1, .34, .14, fabric('#f0e6d6'), 0, .52, d/2 - .14, .06), -.25));
      g.add(rbox(w*.8, .04, .3, fabric(darker(c, .7)), 0, .53, d*.12, .02), rbox(.28, .015, .2, woodM('#8d7258'), 0, .53, -d*.15, .006), cyl(.035, .03, .06, ceramic(), 0, .545, -d*.15, 20));
      break;
    case 'coffeetable': {
      const tm = mat(c, {roughness:.35}), lw = woodM('#3a3027');
      [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([a, b]) => g.add(rod([a*(w/2 - .05), 0, b*(d/2 - .05)], [a*(w/2 - .07), .365, b*(d/2 - .07)], .012, lw, .02)));
      g.add(rbox(w, .035, d, tm, 0, .365, 0, .015), rbox(w - .12, .02, d - .12, woodM(darker(c, .85)), 0, .12, 0, .006));
      g.add(box(.3, .03, .22, '#2f5d62', w*.2, .14, 0), box(.26, .025, .19, '#d9b36c', w*.2, .17, .01));
      if (!desktop){
        g.add(rbox(.38, .015, .24, woodM('#6b543f'), -w*.2, .4, 0, .006), box(.22, .025, .16, '#e6dccd', -w*.22, .415, 0));
        g.add(lathe([[0, 0], [.025, 0], [.035, .07], [.034, .08]], ceramic({side:THREE.DoubleSide}), -w*.12, .415, .06, 20));
        vase(g, w*.24, .4, -.05, .055, .18, '#e9e2d6', R);
      }
      break;
    }
    case 'tvstand': {
      const sm = mat(c, {roughness:.5}), n = Math.max(2, Math.round(w/.6));
      legs(g, w, d, .1, blackMetal(), .08, .012);
      g.add(rbox(w, .4, d - .02, sm, 0, .1, -.01, .01));
      fronts(g, -w/2 + .005, .105, w - .01, .39, d/2 - .02, n, 1, sm, 'edge');
      if (!desktop){
        g.add(rbox(1.45, .84, .025, mat('#18181a', {roughness:.4, metalness:.3}), 0, .95, bz + .03, .004), box(1.43, .81, .002, screenMat(), 0, .962, bz + .0435));
        g.add(rbox(.9, .06, .09, '#2a2a2c', 0, .5, -.02, .02), box(.86, .045, .002, fabric('#3a3a3c'), 0, .507, .026));
        vase(g, w/2 - .25, .5, 0, .06, .26, '#d8cfc2', R);
        g.add(box(.25, .035, .18, '#a9433b', -w/2 + .3, .5, 0), box(.22, .03, .16, '#e6dccd', -w/2 + .3, .535, 0));
      }
      break;
    }
    case 'rug':
      [[w, d, .01, c, 0], [w - .16, d - .16, .002, darker(c, .82), .01], [w - .26, d - .26, .002, lighter(c, .12), .0115]].forEach(([a, b, h, cc, y]) => {
        const r = box(a, h, b, mat(cc, {roughness:1}), 0, y + .002); r.castShadow = false; g.add(r);
      });
      break;
    case 'plant': {
      const r = Math.min(w, d)/2, H = .9 + r*1.6, pot = mat('#d9d2c5', {roughness:.6}), lm = [mat('#5f8f4e', {roughness:.6, side:THREE.DoubleSide}), mat('#79a862', {roughness:.6, side:THREE.DoubleSide})];
      g.add(lathe([[0, 0], [r*.4, 0], [r*.44, .02], [r*.54, .36], [r*.57, .4], [r*.52, .4], [r*.5, .37], [0, .37]], pot, 0, 0, 0, 36), cyl(r*.49, r*.49, .005, '#4a3a2c', 0, .368, 0, 28));
      g.add(rod([0, .37, 0], [.02, H*.62, -.01], .016, '#6b5540', .009));
      const N = 20 + Math.round(r*36), sc = Math.sqrt(r/.25);
      for (let k = 0; k < N; k++){
        const t = k/N, a = k*2.399 + R()*.3, len = (.14 + R()*.08)*(1.1 - t*.4)*sc, s0 = .03 + R()*.08*sc, p = new THREE.Group();
        p.position.set(0, H*(.42 + .58*t), 0); p.rotation.set(0, -a, .1 + t*.5 + R()*.3, 'YXZ');
        const lf = blob(len/2, .005, len*.27, lm[k % 2], s0 + len/2, 0, 0, 16); lf.rotation.z = -.3;
        p.add(box(s0, .005, .005, '#6f8f4a', s0/2, 0, 0), lf); g.add(p);
      }
      break;
    }
    case 'table': {
      const tm = mat(c, {roughness:.4}), lw = woodM(darker(c, .55)), ns = Math.max(1, Math.round(w/.62)), top = .75;
      [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([a, b]) => g.add(rod([a*(w/2 - .08), 0, b*(d/2 - .08)], [a*(w/2 - .1), .715, b*(d/2 - .1)], .016, lw, .026)));
      g.add(rbox(w, .035, d, tm, 0, .715, 0, .012), box(w - .22, .07, d - .22, lw, 0, .645));
      if (!desktop){
        g.add(box(w*.7, .003, .32, fabric('#b9a58c'), 0, top, 0));
        for (let i = 0; i < ns; i++) [-1, 1].forEach(s => {
          const x = -w/2 + w/ns*(i + .5), z = s*(d/2 - .17);
          g.add(box(.38, .003, .28, fabric('#e7dfd1'), x, top, z)); plate(g, .12, x, top + .003, z);
          g.add(cyl(.03, .026, .1, mat('#dfeef3', {transparent:true, opacity:.35, roughness:.05}), x + .15, top + .003, z - s*.1, 16));
        });
        vase(g, 0, top + .003, 0, .06, .2, '#e9e2d6', R);
      }
      break;
    }
    case 'roundtable': {
      const b = Math.min(.25, w*.3), lw = woodM('#4a3e33'), top = .75;
      g.add(lathe([[b, 0], [b, .015], [b*.8, .035], [.06, .12], [.045, .35], [.05, .6], [.12, .69], [.18, .715]], lw, 0, 0, 0, 40), cyl(w/2, w/2, .035, mat(c, {roughness:.4}), 0, .715, 0, 64));
      if (!desktop){
        for (let k = 0; k < 4; k++){ const a = k*Math.PI/2 + .4, rr = w/2 - .17; plate(g, .11, Math.cos(a)*rr, top, Math.sin(a)*rr); }
        vase(g, 0, top, 0, .05, .18, '#e9e2d6', R);
      }
      break;
    }
    case 'counter': {
      const cm = mat(c, {roughness:.45}), stone = mat('#dcd7cf', {roughness:.22}), n = Math.max(1, Math.round(w/.6)), fz = d/2 - .04;
      g.add(box(w - .01, .1, d - .1, '#4a4641', 0, 0, -.05), box(w, .72, d - .04, cm, 0, .1, -.02));
      fronts(g, -w/2, .64, w, .18, fz, n, 1, cm, 'bar'); fronts(g, -w/2, .1, w, .54, fz, n, 1, cm, 'bar', .56);
      g.add(rbox(w + .01, .04, d, stone, 0, .82, 0, .004));
      if (!desktop) g.add(box(w, .62, .01, mat('#efece6', {roughness:.3}), 0, .86, bz + .005));
      if (!desktop){
        g.add(box(w, .7, .33, cm, 0, 1.48, bz + .165)); fronts(g, -w/2, 1.48, w, .7, bz + .33, n, 1, cm, 'bar', 1.56);
        g.add(box(w - .04, .01, .02, glowMat('#fff7e6', '#ffe9c4', .8), 0, 1.47, bz + .29));
        if (w >= .8){
          g.add(rbox(.36, .018, .25, woodM('#c9a27a'), -w/2 + .3, .86, .0, .005));
          [.07, .06, .05].forEach((r, i) => g.add(cyl(r, r, .16 - i*.03, mat(['#e9e2d6', '#d6cfc3', '#bfb6a8'][i], {roughness:.4}), w/2 - .15 - i*.15, .86, bz + .1, 24)));
          g.add(cyl(.05, .045, .14, ceramic({roughness:.3}), w/2 - .6, .86, bz + .1, 20));
          for (let k = 0; k < 4; k++) g.add(rod([w/2 - .6, .9, bz + .1], [w/2 - .6 + (k - 1.5)*.018, 1.1, bz + .1 + (k % 2 - .5)*.02], .005, woodM('#8d7258'), .006, 6));
        }
      }
      break;
    }
    case 'stove': {
      const sm = mat('#b9bec3', {metalness:.8, roughness:.3});
      g.add(rbox(w, .012, d, mat('#0d0d0e', {roughness:.06, metalness:.3}), 0, .862, 0, .004));
      (w/d > 1.4 ? [[-w/4, 0], [w/4, 0]] : [[-w/4,-d/4],[w/4,-d/4],[-w/4,d/4],[w/4,d/4]]).forEach(([x, z]) => {
        g.add(cyl(.085, .09, .008, '#2b2b2b', x, .874, z, 32), cyl(.045, .05, .014, mat('#6b5a45', {metalness:.7, roughness:.35}), x, .874, z, 28), cyl(.028, .028, .022, '#1a1a1a', x, .874, z, 20));
        for (let k = 0; k < 5; k++){ const a = k*Math.PI*2/5; g.add(rot(box(.07, .014, .012, '#1c1c1c', x + Math.cos(a)*.1, .874, z + Math.sin(a)*.1), 0, -a)); }
        g.add(cyl(.02, .022, .018, '#222', x, .874, d/2 - .04, 20));
      });
      if (!desktop){
        g.add(rbox(w, .06, .5, sm, 0, 1.55, bz + .25, .01), box(.3, .72, .26, sm, 0, 1.61, bz + .13));
        g.add(rot(box(w - .02, .3, .008, mat('#15181b', {roughness:.05, metalness:.5}), 0, 1.58, bz + .38), -.9), box(.16, .012, .003, mat('#101214', {emissive:'#6fd0ff', emissiveIntensity:.6}), 0, 1.575, bz + .502));
      }
      break;
    }
    case 'ksinksingle': {
      const [bw,bd] = singleSinkBowl(w,d), deck = singleSinkDeck;
      const steel = mat(c,{metalness:.82,roughness:.27}), cm = chrome();
      const rim = rrect(w,d,.014);
      rim.holes.push(rrect(bw-.006,bd-.006,.017));
      const rimGeo = new THREE.ExtrudeGeometry(rim,{depth:.008,bevelEnabled:false});
      rimGeo.rotateX(-Math.PI/2);
      const rimMesh = mesh(rimGeo,steel); rimMesh.position.y = deck; g.add(rimMesh);
      g.add(shell(bw,bd,deck,.004,.023,steel),rbox(bw,.009,bd,steel,0,0,0,.004));
      g.add(cyl(Math.min(.026,w*.12,d*.12),Math.min(.026,w*.12,d*.12),.003,cm,0,.009,0,24));
      const rear = -d*.438, spout = rear+d*.32;
      g.add(cyl(Math.min(.022,d*.06),Math.min(.024,d*.07),.027,cm,0,deck+.008,rear,24),
        tube([[0,deck+.03,rear],[0,deck+.23,rear],[0,deck+.275,rear+d*.12],[0,deck+.23,spout],[0,deck+.19,spout]],.012,cm));
      break;
    }
    case 'ksink': {
      const st = mat('#c7ccd1', {metalness:.85, roughness:.28}), inner = mat('#9aa1a8', {metalness:.8, roughness:.35}), two = w >= .75, bw = two ? w*.42 : w*.7, bd = d*.66;
      g.add(box(w, .008, d, st, 0, .862, 0));
      (two ? [-w*.23, w*.23] : [0]).forEach(x => g.add(shell(bw, bd, .02, .015, .04, st, x, .862, .03), box(bw - .03, .002, bd - .03, inner, x, .87, .03), cyl(.03, .03, .003, chrome(), x, .872, .03, 20)));
      const fx = two ? 0 : w*.3, cm = chrome();
      g.add(cyl(.025, .028, .03, cm, fx, .87, bz + .06, 20), tube([[fx, .9, bz + .06], [fx, 1.12, bz + .06], [fx, 1.17, bz + .1], [fx, 1.14, bz + .18], [fx, 1.08, bz + .2]], .012, cm));
      g.add(rot(box(.012, .012, .09, cm, fx + .035, .98, bz + .09), -.3));
      break;
    }
    case 'fridge': {
      const fm = mat(c, {metalness:.45, roughness:.28}), h = 1.8, fz = d/2 - .05;
      g.add(box(w - .02, .06, d - .06, '#2a2c2e', 0, 0, -.03), rbox(w, h - .06, d - .05, fm, 0, .06, -.025, .02), box(w - .01, h - .07, .003, '#2a2c2e', 0, .065, fz + .0015));
      if (w > .85){
        [-1, 1].forEach(s => { g.add(rbox(w/2 - .004, h - .08, .04, fm, s*w/4, .07, fz + .023, .012)); pull(g, .8, true, s*.035, 1.05, fz + .043); });
        g.add(box(.1, .14, .003, screenMat('#2a6f8f'), -w/4, 1.25, fz + .044));
      } else {
        g.add(rbox(w - .006, 1.06, .04, fm, 0, .72, fz + .023, .012), rbox(w - .006, .64, .04, fm, 0, .07, fz + .023, .012));
        pull(g, .5, true, -w/2 + .06, 1.05, fz + .043); pull(g, w*.5, false, 0, .64, fz + .043);
        g.add(box(.08, .1, .003, screenMat('#2a6f8f'), w*.22, 1.4, fz + .044));
      }
      break;
    }
    case 'toilet': {
      const cer = ceramic(), Rb = w*.45, zc = bz + d*.62, kz = (d*.37)/Rb, cm = chrome();
      g.add(rbox(w*.88, .4, d*.24, cer, 0, .36, bz + d*.12, .04), rbox(w*.92, .03, d*.27, cer, 0, .76, bz + d*.135, .012), cyl(.022, .022, .006, cm, 0, .79, bz + d*.135, 20));
      const ped = lathe([[0, 0], [Rb*.62, 0], [Rb*.66, .02], [Rb*.56, .12], [Rb*.62, .22], [Rb*.92, .33], [Rb, .37]], cer, 0, 0, zc, 40);
      const seat = cyl(Rb*1.01, Rb*1.01, .022, mat('#f4f4f2', {roughness:.2}), 0, .37, zc, 40), lid = cyl(Rb*.97, Rb*.99, .02, mat('#f4f4f2', {roughness:.2}), 0, .392, zc, 40);
      ped.scale.z = seat.scale.z = lid.scale.z = kz; g.add(ped, seat, lid);
      [-1, 1].forEach(s => g.add(box(.03, .02, .03, cm, s*w*.18, .39, zc - Rb*kz - .005)));
      break;
    }
    case 'vanity': {
      const vm = mat(c, {roughness:.5}), stone = mat('#fafafa', {roughness:.18}), nb = w >= 1.1 ? 2 : 1, cd = d - .04, cm = chrome();
      g.add(rbox(w, .45, cd, vm, 0, .33, bz + cd/2, .008));
      fronts(g, -w/2 + .005, .335, w - .01, .44, d/2 - .04, nb, 2, vm, 'edge');
      g.add(rbox(w, .03, d, stone, 0, .78, 0, .006));
      const rb = Math.min(.19, w/nb*.36);
      for (let i = 0; i < nb; i++){
        const x = nb === 1 ? 0 : (i ? w/4 : -w/4);
        g.add(lathe([[0, 0], [rb*.55, 0], [rb*.85, .03], [rb, .1], [rb*.97, .12]], ceramic({side:THREE.DoubleSide}), x, .81, .03, 40), cyl(.018, .018, .003, cm, x, .812, .03, 16));
        g.add(cyl(.02, .022, .02, cm, x, .81, bz + .06, 16), tube([[x, .83, bz + .06], [x, 1.03, bz + .06], [x, 1.07, bz + .11], [x, 1.03, bz + .15]], .01, cm), rot(box(.01, .01, .06, cm, x, 1.05, bz + .04), .4));
      }
      const mw = Math.min(w*.9, nb*.7);
      g.add(rbox(mw + .02, .82, .02, glowMat('#fff7e6', '#ffe9c4', .9), 0, 1.14, bz + .01, .01), box(mw, .8, .01, mirror(), 0, 1.15, bz + .025));
      g.add(cyl(.028, .028, .12, mat('#c8b8a6', {roughness:.3}), w/2 - .08, .81, bz + .1, 16), rbox(.18, .03, .12, fabric('#e9e2d6'), -w/2 + .12, .81, .05, .012));
      break;
    }
    case 'shower': {
      const cm = chrome(), x = -w/4;
      g.add(rbox(w, .05, d, mat('#f4f4f2', {roughness:.3}), 0, 0, 0, .01), box(w*.6, .003, .05, mat('#9aa1a8', {metalness:.8, roughness:.3}), 0, .05, bz + .08));
      [[w, .01, 0, d/2 - .005], [.01, d, w/2 - .005, 0]].forEach(([gw, gd, px, pz]) => { const p = box(gw, 1.95, gd, glassMat, px, .05, pz); p.castShadow = false; g.add(p); });
      g.add(box(.02, 1.95, .02, frameMat, w/2 - .01, .05, d/2 - .01), box(.02, 1.95, .03, frameMat, -w/2 + .01, .05, d/2 - .005), box(.03, 1.95, .02, frameMat, w/2 - .005, .05, bz + .01));
      g.add(box(w, .015, .02, frameMat, 0, 1.985, d/2 - .005), box(.02, .015, d, frameMat, w/2 - .005, 1.985, 0));
      g.add(rbox(.14, .1, .04, cm, x, 1.0, bz + .02, .01), rod([x, 1.1, bz + .03], [x, 1.95, bz + .03], .012, cm));
      g.add(tube([[x, 1.95, bz + .03], [x, 2.02, bz + .06], [x, 2.03, bz + .22]], .01, cm), rbox(.24, .012, .24, cm, x, 2.02, bz + .25, .004));
      g.add(rot(cyl(.015, .02, .2, cm, x + .1, 1.25, bz + .05, 16), .25), blob(.03, .012, .03, cm, x + .1, 1.47, bz + .08, 16));
      g.add(box(.26, .012, .1, ceramic(), w/2 - .2, 1.2, bz + .05));
      [['#e6dccd', .03, .18], ['#2f5d62', .025, .15], ['#f4f4f2', .028, .12]].forEach(([cc, r, hh], i) => g.add(cyl(r, r, hh, mat(cc, {roughness:.3}), w/2 - .28 + i*.07, 1.212, bz + .05, 16)));
      break;
    }
    case 'bathtub': {
      const cer = ceramic(), h = .56, t = .07, cm = chrome();
      g.add(shell(w, d, h, t, .14, cer), box(w - .1, .12, d - .1, cer, 0, 0, 0), box(w - 2*t + .004, .004, d - 2*t + .004, mat('#bfe0ea', {roughness:.03, transparent:true, opacity:.6}), 0, .4, 0));
      const fx = w/2 - t/2;
      g.add(tube([[fx, h - .02, 0], [fx, h + .1, 0], [fx - .06, h + .13, 0], [fx - .13, h + .09, 0]], .014, cm));
      [-1, 1].forEach(s => g.add(cyl(.02, .02, .04, cm, fx, h, s*.1, 16)));
      g.add(rot(rbox(.08, .16, .3, cer, -w/2 + t + .06, h - .12, 0, .04), 0, 0, -.5), rbox(.22, .05, .16, fabric('#e9e2d6'), fx - .05, h, d/2 - .1, .02));
      break;
    }
    case 'washer': case 'dryer': {
      const bm = mat(c, {roughness:.35}), R0 = Math.min(w, d)*.25, fz = d/2 - .02;
      g.add(box(w - .02, .04, d - .04, '#8f969b', 0, 0, -.02), rbox(w, .81, d - .02, bm, 0, .04, -.01, .025));
      g.add(box(w - .04, .1, .006, lighter(c, .3), 0, .72, fz + .003), rbox(.18, .07, .01, bm, -w/2 + .12, .735, fz + .006, .004));
      g.add(box(.12, .035, .003, screenMat('#1f6f6a'), w*.14, .745, fz + .007));
      const kn = cyl(.03, .03, .02, chrome(), -w*.02, .75, fz + .016, 28); kn.rotation.x = Math.PI/2; g.add(kn);
      const dr = new THREE.Mesh(new THREE.CircleGeometry(R0, 40), mat('#1b1f22', {roughness:.6})); dr.position.set(0, .4, fz + .004); g.add(dr);
      const rg = new THREE.Mesh(new THREE.TorusGeometry(R0 + .02, .022, 14, 48), mat('#c7cfd5', {metalness:.7, roughness:.25})); rg.position.set(0, .4, fz + .016); sh(rg); g.add(rg);
      const Rs = R0*1.42, cap = new THREE.Mesh(new THREE.SphereGeometry(Rs, 32, 12, 0, Math.PI*2, 0, .78), mat(f.type === 'dryer' ? '#4a4038' : '#26343d', {roughness:.04, metalness:.2, transparent:true, opacity:.8}));
      cap.rotation.x = Math.PI/2; cap.position.set(0, .4, fz + .012 - Rs*Math.cos(.78)); g.add(cap);
      g.add(box(w - .06, .004, .003, '#b9c3ca', 0, .08, fz + .002));
      break;
    }
    case 'crib': {
      const wm = woodM(c);
      g.add(rbox(w - .09, .12, d - .09, fabric('#ffffff'), 0, .3, 0, .04), box(w - .06, .025, d - .06, wm, 0, .28));
      [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([a, b]) => g.add(rbox(.045, .95, .045, wm, a*(w/2 - .022), 0, b*(d/2 - .022), .008), blob(.028, .028, .028, wm, a*(w/2 - .022), .97, b*(d/2 - .022), 14)));
      [-1, 1].forEach(s => {
        const z = s*(d/2 - .022), x = s*(w/2 - .022);
        g.add(rbox(w - .05, .035, .03, wm, 0, .88, z, .008), rbox(w - .05, .035, .03, wm, 0, .25, z, .008), rbox(.03, .035, d - .05, wm, x, .88, 0, .008), rbox(.03, .035, d - .05, wm, x, .25, 0, .008));
        for (let p = -w/2 + .09; p < w/2 - .05; p += .075) g.add(rod([p, .28, z], [p, .88, z], .009, wm, .009, 8));
        for (let p = -d/2 + .09; p < d/2 - .05; p += .075) g.add(rod([x, .28, p], [x, .88, p], .009, wm, .009, 8));
      });
      g.add(rbox(w*.5, .03, d - .14, fabric('#f3d9c9'), w*.12, .42, 0, .015), rbox(.3, .06, .2, fabric('#fbfaf7'), -w/2 + .22, .42, 0, .03));
      const bx = -w*.3 + .1, bear = '#c9a27a';
      g.add(blob(.05, .06, .045, bear, bx, .5, .12), blob(.045, .042, .04, bear, bx, .59, .12), blob(.016, .016, .01, bear, bx - .032, .625, .12), blob(.016, .016, .01, bear, bx + .032, .625, .12));
      break;
    }
    case 'beanbag': {
      const fab = mat(c, {roughness:.95});
      g.add(blob(w*.5, .3, d*.5, fab, 0, .3, 0, 40), blob(w*.42, .22, d*.22, fab, 0, .5, bz + d*.26, 32));
      break;
    }
    case 'sidetable': {
      const r = Math.min(w, d)/2, bm = blackMetal();
      g.add(lathe([[r*.55, 0], [r*.55, .012], [.03, .035], [.018, .3], [.025, .5], [.08, .52]], bm, 0, 0, 0, 40), cyl(r, r*.98, .025, mat(c, {roughness:.35}), 0, .52, 0, 48));
      if (!desktop){
        g.add(box(.16, .02, .12, '#4f6b8a', -r*.25, .545, 0));
        vase(g, r*.35, .545, -r*.1, .035, .12, '#e9e2d6', R, false);
      }
      break;
    }
    case 'tablelamp': {
      tableLamp(g,0,0,0,Math.min(w,d)/.26);
      break;
    }
    case 'floorlamp': {
      const r = Math.min(w, d)/2, lm = mat(c, {roughness:.35, metalness:.5});
      g.add(lathe([[0, 0], [r*.55, 0], [r*.58, .012], [r*.5, .03], [.02, .035]], lm, 0, 0, 0, 40), rod([0, .03, 0], [0, 1.36, 0], .011, lm));
      g.add(lathe([[r*.85, 0], [r*.55, .36]], glowMat('#f6ecd9', '#ffdca0', .45), 0, 1.22, 0, 48), blob(.035, .035, .035, glowMat('#fff', '#ffe2b0', 1.2), 0, 1.36, 0, 12));
      g.add(ring(r*.85, .004, lm, 0, 1.22, 0), ring(r*.55, .004, lm, 0, 1.58, 0));
      break;
    }
    case 'island': {
      const cm = mat(c, {roughness:.45}), stone = mat('#dcd7cf', {roughness:.2}), cd = d - .3, n = Math.max(1, Math.round((w - .1)/.6)), cab = new THREE.Group(), fz = cd/2 - .03;
      cab.add(box(w - .12, .1, cd - .08, '#4a4641', 0, 0, -.04), box(w - .1, .74, cd - .03, cm, 0, .1, -.015));
      fronts(cab, -w/2 + .05, .64, w - .1, .2, fz, n, 1, cm, 'bar'); fronts(cab, -w/2 + .05, .1, w - .1, .54, fz, n, 1, cm, 'bar', .56);
      cab.rotation.y = Math.PI; cab.position.z = bz + cd/2; g.add(cab);                    // 柜门朝 -z，+z 侧留出吧台挑空
      g.add(rbox(w, .05, d, stone, 0, .84, 0, .006));
      [-1, 1].forEach(s => g.add(box(.04, .84, d, stone, s*(w/2 - .02), 0, 0)));             // 瀑布式侧板
      if (!desktop){
        g.add(lathe([[0, 0], [.06, 0], [.14, .06], [.15, .07]], mat('#6b543f', {roughness:.5, side:THREE.DoubleSide}), w*.22, .89, 0, 32));
        for (let k = 0; k < 4; k++) g.add(blob(.04, .04, .04, ['#d98c4a', '#9fbf5a', '#b5463a', '#e6c14f'][k], w*.22 + Math.cos(k*1.6)*.05, .935 + (k === 3 ? .04 : 0), Math.sin(k*1.6)*.05, 14));
        vase(g, -w*.25, .89, -.05, .05, .22, '#e9e2d6', R);
      }
      break;
    }
    case 'barstool': {
      const r = Math.min(w, d)/2, bm = blackMetal(), sy = .7;
      [[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([a, b]) => g.add(rod([a*r*.72, 0, b*r*.72], [a*r*.4, sy, b*r*.4], .011, bm)));
      g.add(ring(Math.SQRT2*r*(.72 - .32*.4), .008, bm, 0, .28, 0), cyl(r*.55, r*.55, .02, bm, 0, sy - .01, 0, 32));
      g.add(lathe([[0, 0], [r*.85, 0], [r*.95, .02], [r*.97, .045], [r*.9, .07], [0, .075]], mat(c, {roughness:.6}), 0, sy, 0, 40));
      break;
    }
    case 'waterheater': {
      const r = Math.min(d/2, .23), L = w - .06, yc = 1.95, zc = bz + r + .02, tm = mat(c, {roughness:.35}), cp = mat('#cfd4d8', {roughness:.4});
      const tank = mesh(new THREE.CylinderGeometry(r, r, L, 40), tm); tank.rotation.z = Math.PI/2; tank.position.set(0, yc, zc); g.add(tank);
      [-1, 1].forEach(s => g.add(blob(.035, r*.99, r*.99, cp, s*L/2, yc, zc, 32), box(.05, r*1.1, .02, '#9a9ea3', s*L*.3, yc - r*.55, bz + .01)));
      g.add(rbox(.2, .09, .02, '#e7eaec', L*.18, yc - .05, zc + r*.93, .008), box(.07, .03, .002, screenMat('#2f8f7a'), L*.18 - .04, yc - .02, zc + r*.93 + .011));
      [[-L*.3, '#3b7bbf'], [-L*.18, '#c0463a']].forEach(([x, cc]) => g.add(rod([x, yc - r*.8, zc], [x, 1.3, zc], .012, metal()), cyl(.02, .02, .03, cc, x, 1.5, zc, 12)));
      break;
    }
    case 'tv': {
      if (desktop){
        const th = w*.5625, stand = pose?.kind !== 'wall', yb = stand ? .07 : 0;
        const screen = mat('#18181a', {roughness:.4, metalness:.3}), glass = screenMat('#1f2b3a');
        const bodyDepth = Math.min(d*.68, .06), z = stand ? 0 : (d-bodyDepth)/2;
        g.add(rbox(w, th, bodyDepth, screen, 0, yb, z, .005),
          box(w - .016, th - .022, .002, glass, 0, yb + .014, z+bodyDepth/2+.001));
        if (stand){
          const baseDepth = M(footprint(f,'surface')[1]);
          for (const side of [-1,1]){
            const x = side*w*.34;
            g.add(rbox(w*.084,.018,baseDepth,blackMetal(),x,0,0,.007),
              box(w*.03,.061,.025,blackMetal(),x,.014,0));
          }
        } else {
          g.add(box(w*.28,.18,Math.max(.008,d-bodyDepth),blackMetal(),0,th*.40,-bodyDepth/2));
        }
        break;
      }
      const th = w*.5625, yb = 1.2 - th/2, z = bz + .03;
      g.add(rbox(w*.6, th*.6, .03, '#222', 0, yb + th*.2, bz + .015, .01));
      g.add(rbox(w, th, .025, mat('#18181a', {roughness:.4, metalness:.3}), 0, yb, z + .01, .004), box(w - .016, th - .022, .002, screenMat('#1f2b3a'), 0, yb + .014, z + .0235), box(.04, .006, .002, '#8a8a8e', 0, yb + .004, z + .0235));
      break;
    }
    case 'aircon': {
      const am = mat(c, {roughness:.3}), h = 1.8, fz = d/2 - .005;
      g.add(rbox(w, .06, d, '#cfd3d6', 0, 0, 0, .015), rbox(w - .01, h - .06, d - .01, am, 0, .06, 0, .06));
      g.add(rbox(w - .06, 1.0, .01, mat(lighter(c, .4), {roughness:.12}), 0, .22, fz, .005), box(w - .1, .42, .01, '#3d4145', 0, 1.28, fz));
      for (let i = 0; i < 8; i++) g.add(rot(box(w - .11, .012, .03, '#e4e7ea', 0, 1.3 + i*.05, fz + .008), -.35));
      g.add(box(.1, .035, .003, mat('#101214', {emissive:'#4fb3a5', emissiveIntensity:.7}), 0, 1.12, fz + .006));
      for (let i = 0; i < 8; i++) g.add(box(w - .12, .005, .004, '#b9bfc4', 0, .09 + i*.015, fz + .002));
      break;
    }
    case 'acwall': {
      const h = .3, am = mat(c, {roughness:.3}), s = new THREE.Shape();
      s.moveTo(0, .02); s.lineTo(0, h); s.lineTo(d*.75, h); s.quadraticCurveTo(d, h, d, h*.55); s.quadraticCurveTo(d, 0, d*.55, 0); s.lineTo(.02, 0); s.lineTo(0, .02);
      const geo = new THREE.ExtrudeGeometry(s, {depth:w - .02, bevelEnabled:true, bevelThickness:.01, bevelSize:.006, bevelSegments:3, curveSegments:16});
      geo.rotateY(-Math.PI/2); geo.translate((w - .02)/2, 2.2, bz); g.add(mesh(geo, am));
      g.add(box(w - .12, .004, .07, '#3a3d40', 0, 2.19, bz + d*.55), rot(box(w - .12, .008, .06, am, 0, 2.18, bz + d*.72), .35));
      g.add(box(.06, .018, .002, mat('#101214', {emissive:'#4fb3a5', emissiveIntensity:.7}), w*.3, 2.2 + h*.5, bz + d + .007));
      for (let i = 0; i < 6; i++) g.add(box(w - .12, .003, .008, '#d5d9dc', 0, 2.2 + h + .006, bz + .03 + i*.022));
      break;
    }
    case 'dishwasher': {
      const dm = mat(c, {metalness:.55, roughness:.28}), fz = d/2 - .02;
      g.add(box(w - .01, .08, d - .07, '#3a3834', 0, 0, -.035), box(w - .005, .76, d - .03, '#8b9095', 0, .08, -.015));
      g.add(rbox(w - .006, .7, .02, dm, 0, .085, fz, .004), box(w - .006, .055, .02, '#26282a', 0, .785, fz));
      for (let i = 0; i < 4; i++) g.add(box(.012, .006, .002, mat('#101214', {emissive:i ? '#6fd0ff' : '#7fe08a', emissiveIntensity:.8}), w*.1 + i*.03, .81, fz + .011));
      pull(g, w*.6, false, 0, .74, fz + .01);
      break;
    }
    case 'ovencol': {
      const cm = mat(c, {roughness:.5}), h = 2.1, fz = d/2 - .02, frm = mat('#1c1d1f', {roughness:.3, metalness:.5}), gl = mat('#0b0c0d', {roughness:.03, metalness:.6});
      g.add(box(w - .02, .08, d - .06, '#4a4641', 0, 0, -.03), box(w, h - .08, d - .02, cm, 0, .08, -.01));
      fronts(g, -w/2, .08, w, .6, fz, 1, 2, cm, 'bar'); fronts(g, -w/2, 1.78, w, h - 1.8, fz, 1, 1, cm, 'bar', 1.84);
      [[.7, .58], [1.3, .46]].forEach(([y, ah]) => {
        g.add(box(w - .02, ah - .01, .02, frm, 0, y, fz + .01), box(w - .1, ah*.52, .003, gl, 0, y + ah*.1, fz + .021), box(w - .04, .06, .003, '#2a2c2e', 0, y + ah - .075, fz + .021));
        g.add(box(.08, .022, .002, mat('#101214', {emissive:'#ff9a3c', emissiveIntensity:.7}), 0, y + ah - .056, fz + .023));
        pull(g, w*.7, false, 0, y + ah*.72, fz + .02);
      });
      break;
    }
    case 'purifier': {
      const pm = mat(c, {roughness:.45}), h = .72;
      g.add(rbox(w, h, d, pm, 0, 0, 0, Math.min(w, d)*.2), rbox(w - .05, .006, d - .05, '#8d959b', 0, h - .002, 0, .02));
      for (let i = 0; i < 7; i++) g.add(box(w - .07, .004, .006, '#6f777d', 0, h + .002, -d/2 + .05 + i*(d - .1)/6));
      g.add(rbox(w - .06, .42, .006, fabric('#c8ccd0'), 0, .06, d/2 - .001, .01));
      const rg = new THREE.Mesh(new THREE.TorusGeometry(.03, .004, 8, 32), mat('#101214', {emissive:'#4fb3a5', emissiveIntensity:.8})); rg.position.set(0, .6, d/2 + .002); g.add(rg);
      break;
    }
    case 'officechair': {
      const r = Math.min(w, d)*.46, dk = darker(c, .75), bm = mat('#2b2b2d', {roughness:.45}), cm = chrome();
      for (let k = 0; k < 5; k++){
        const a = k*Math.PI*2/5, tx = Math.sin(a)*r*.95, tz = Math.cos(a)*r*.95;
        g.add(rod([0, .1, 0], [tx, .07, tz], .022, bm, .014, 10), cyl(.008, .008, .03, bm, tx, .04, tz, 8), rot(cyl(.026, .026, .03, '#111', tx, .026 - .015, tz, 16), 0, a, Math.PI/2));
      }
      g.add(cyl(.05, .06, .05, bm, 0, .08, 0, 20), cyl(.025, .025, .22, cm, 0, .12, 0, 16), cyl(.036, .036, .12, bm, 0, .12, 0, 16), rbox(.22, .05, .22, bm, 0, .34, .02, .01));
      g.add(rbox(w*.78, .03, d*.72, bm, 0, .38, .04, .01), rbox(w*.8, .08, d*.74, fabric(c), 0, .4, .05, .035));
      g.add(tube([[0, .36, 0], [0, .38, bz + .12], [0, .6, bz + .07]], .02, bm));
      const bf = shell(w*.72, .6, .03, .025, .08, bm); bf.rotation.x = Math.PI/2 - .12; bf.position.set(0, .88, bz + .06); g.add(bf);
      g.add(rot(box(w*.68, .56, .006, mat(dk, {roughness:.85, transparent:true, opacity:.88, side:THREE.DoubleSide}), 0, .6, bz + .085), -.12), rot(rbox(w*.5, .08, .03, fabric(c), 0, .66, bz + .11, .015), -.12));
      g.add(rod([-.05, 1.14, bz + .025], [-.05, 1.22, bz + .015], .008, bm), rod([.05, 1.14, bz + .025], [.05, 1.22, bz + .015], .008, bm), rbox(w*.45, .12, .05, fabric(dk), 0, 1.2, bz + .02, .025));
      [-1, 1].forEach(s => g.add(box(.035, .22, .035, bm, s*w*.4, .42, .04), rbox(.07, .03, d*.4, bm, s*w*.4, .63, .04, .012)));
      break;
    }
    case 'piano': {
      const pk = mat(c, {roughness:.12, metalness:.1}), bd = d*.5, kz = bz + bd, h = 1.25, kd = d*.22 - .03, iv = mat('#faf8f3', {roughness:.3}), eb = mat('#111', {roughness:.25}), kw = (w - .12)/52;
      g.add(box(w, h, bd, pk, 0, 0, bz + bd/2), rbox(w + .02, .03, bd + .03, pk, 0, h, bz + bd/2 + .01, .008));
      [-1, 1].forEach(s => g.add(rbox(.06, .13, kd + .06, pk, s*(w/2 - .03), .6, kz + (kd + .06)/2, .01), box(.05, .6, .05, pk, s*(w/2 - .08), 0, kz + kd + .01), box(.06, .04, d - bd, pk, s*(w/2 - .08), 0, kz + (d - bd)/2)));
      g.add(box(w - .12, .08, kd + .05, pk, 0, .6, kz + (kd + .05)/2), box(w - .12, .1, .03, pk, 0, .68, kz + .015));
      for (let i = 0; i < 52; i++){
        const x = -w/2 + .06 + kw*(i + .5); g.add(box(kw - .0015, .022, kd, iv, x, .68, kz + .03 + kd/2));
        if (i < 51 && 'ACDFG'.includes('ABCDEFG'[i % 7])) g.add(box(kw*.58, .02, kd*.62, eb, x + kw/2, .7, kz + .03 + kd*.31));
      }
      g.add(rot(box(w*.42, .18, .012, pk, 0, .84, kz + .012), -.25));
      [-.06, 0, .06].forEach(x => g.add(box(.025, .012, .07, mat('#c9a35a', {metalness:.9, roughness:.3}), x, .05, kz + .03)));
      const mt = cyl(.0, .05, .2, woodM('#5a3e2b'), w*.3, h + .03, bz + bd/2, 4); mt.rotation.y = Math.PI/4; g.add(mt);
      g.add(rot(box(.14, .18, .015, woodM('#c9a27a'), -w*.3, h + .03, bz + .06), -.15), rot(box(.11, .14, .002, '#9fb3c2', -w*.3, h + .05, bz + .07), -.15));
      break;
    }
    case 'treadmill': {
      const tm = mat(c, {roughness:.55}), bm = mat('#2a2a2c', {roughness:.5}), al = mat('#9a9ea3', {metalness:.6, roughness:.4});
      g.add(rbox(w, .14, d - .25, tm, 0, .03, .125, .03), box(w - .16, .006, d - .5, '#141414', 0, .17, .15));
      [-1, 1].forEach(s => g.add(box(.07, .008, d - .45, al, s*(w/2 - .05), .17, .15)));
      [bz + .06, d/2 - .06].forEach(z => [-1, 1].forEach(s => g.add(box(.06, .03, .06, bm, s*(w/2 - .06), 0, z))));
      g.add(rbox(w, .22, .32, tm, 0, 0, bz + .16, .05));
      [-1, 1].forEach(s => g.add(rod([s*(w/2 - .06), .15, bz + .2], [s*(w/2 - .06), 1.15, bz + .3], .025, bm, .022), tube([[s*(w/2 - .06), 1.0, bz + .28], [s*(w/2 - .06), 1.0, bz + .5], [s*(w/2 - .07), .97, bz + .62]], .018, bm)));
      const cg = new THREE.Group(); cg.position.set(0, 1.2, bz + .31); cg.rotation.x = -.5;
      cg.add(rbox(w*.8, .2, .08, bm, 0, -.1, 0, .02), box(w*.4, .11, .004, screenMat('#2a5d8f'), 0, -.055, .041)); g.add(cg);
      break;
    }
    /* ---- desktop additions ---- */
    case 'bunkbed': {
      const wood = woodM(darker(c, .7)), h = 1.8;
      [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx, sz]) => g.add(box(.06, h, .06, wood, sx*(w/2-.04), 0, sz*(d/2-.04))));
      [.35, 1.3].forEach(y => g.add(rbox(w-.1, .12, d-.1, fabric(y > 1 ? c : darker(c, .85)), 0, y, 0, .03), rbox(w-.2, .18, d-.35, '#f6f3ee', 0, y + .12, .08, .05), rbox(w-.18, .32, .08, wood, 0, y + .12, bz + .1, .02)));
      for (let i = 0; i < 6; i++) g.add(box(.04, .05, .34, wood, w/2 - .02, .18 + i*.26, bz + .3));
      break;
    }
    case 'sofabed': {
      const fab = fabric(c), dk = fabric(darker(c, .85)), bd = Math.min(.2, d*.22), lh = .1;
      legs(g, w, d, lh, woodM('#3a3027'), .06, .016);
      g.add(rbox(w, .18, d, dk, 0, lh, 0, .03), rbox(w, .68, bd, dk, 0, lh, bz + bd/2, .06));
      g.add(rbox(w - .06, .15, d - bd - .04, fab, 0, lh + .18, bz + bd + (d-bd)/2, .06));
      g.add(rbox(w*.92, .14, d*.55, fabric('#f6f1e8'), 0, lh + .35, d/2 - d*.3, .05));
      g.add(rbox(.12, .48, d, dk, -w/2 + .06, lh, 0, .04), rbox(.12, .48, d, dk, w/2 - .06, lh, 0, .04));
      break;
    }
    case 'tatami': {
      g.add(rbox(w, .32, d, woodM(darker(c, .8)), 0, 0, 0, .03));
      const nx = Math.max(2, Math.round(w/.9)), nz = Math.max(2, Math.round(d/.9));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) g.add(box(w/nx - .02, .035, d/nz - .02, fabric(i%2 ? c : darker(c, .94)), -w/2 + w/nx*(i+.5), .32, -d/2 + d/nz*(j+.5)));
      g.add(box(w - .1, .08, .24, woodM('#8d7258'), 0, .36, d/2 - .18));
      break;
    }
    case 'bedbench': {
      const wood = woodM(darker(c, .55));
      [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx, sz]) => g.add(rod([sx*(w/2-.08), 0, sz*(d/2-.08)], [sx*(w/2-.08), .4, sz*(d/2-.08)], .018, wood)));
      g.add(rbox(w, .1, d, fabric(c), 0, .4, 0, .03), rbox(w - .08, .05, d - .08, fabric(lighter(c, 1.15)), 0, .45, 0, .02));
      break;
    }
    case 'chest': {
      const cm = woodM(c), fz = d/2 - .01;
      g.add(box(w, .06, d - .04, darker(c, .75), 0, 0, -.02), box(w, 1.14, d - .02, cm, 0, .06, -.01));
      fronts(g, -w/2, .06, w, 1.08, fz, 1, 5, cm, 'bar');
      break;
    }
    case 'mirror': {
      g.add(box(w*.08, .06, d*.7, woodM('#6b5d4c'), -w*.2, 0, 0), box(w*.08, 1.62, .06, woodM('#6b5d4c'), -w*.2, .04, bz + .05));
      g.add(rbox(w*.62, 1.5, .04, mat('#dfeaee', {metalness:.7, roughness:.03}), w*.08, .12, bz + .06, .03));
      break;
    }
    case 'clothesrack': {
      const wm = metal();
      [[-1,-1],[1,-1]].forEach(([sx]) => g.add(box(.035, 1.55, .035, wm, sx*(w/2-.06), 0, bz + .06), box(.5, .04, .04, wm, sx*(w/2-.06), 0, bz + .24)));
      g.add(rod([-w/2 + .06, 1.5, bz + .06], [w/2 - .06, 1.5, bz + .06], .018, wm));
      for (let i = 0; i < 5; i++) g.add(rot(rbox(.28, .75, .03, fabric(i%2 ? '#c9ced3' : '#d9c3a3'), -w/2 + .18 + i*.19, .72, bz + .1, .01), 0, 0, 0));
      break;
    }
    case 'changingtable': {
      const wm = woodM('#d9c3a3');
      g.add(box(w, .06, d, wm, 0, .82, 0), box(w*.94, .1, d*.9, fabric('#f7f4ee'), 0, .88, 0));
      [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx, sz]) => g.add(rod([sx*(w/2-.07), 0, sz*(d/2-.07)], [sx*(w/2-.07), .8, sz*(d/2-.07)], .025, wm)));
      g.add(box(w*.9, .12, .04, wm, 0, .98, bz + .03));
      break;
    }
    case 'chaise': {
      const fab = fabric(c), dk = fabric(darker(c, .86));
      legs(g, w, d, .1, woodM('#3a3027'), .07, .018);
      g.add(rbox(w, .18, d, dk, 0, .1, 0, .04), rbox(w*.7, .14, d - .1, fab, w*.06, .28, 0, .06), rbox(w*.28, .55, d, dk, -w*.34, .1, 0, .07));
      g.add(rot(rbox(w*.6, .16, d - .12, fabric('#efe7da'), w*.1, .42, 0, .06), 0, 0, 0));
      break;
    }
    case 'screen': {
      const n = 3, pw = w/n;
      for (let i = 0; i < n; i++) g.add(rot(rbox(pw - .03, 1.75, .04, fabric(i%2 ? darker(c, .9) : c), -w/2 + pw*(i+.5), 0, 0, .02), 0, (i%2 ? .22 : -.22), 0));
      break;
    }
    case 'fireplace': {
      const st = mat('#cfc6b8', {roughness:.6});
      g.add(box(w, 1.0, d, st, 0, 0, 0), box(w*.62, .55, d*.5, '#2a2622', 0, .12, d*.2));
      g.add(box(w*.46, .34, .02, mat('#1a1512', {emissive:'#e07a32', emissiveIntensity:.55}), 0, .16, d*.46));
      g.add(box(w, .06, d + .12, mat('#8d7258', {roughness:.5}), 0, 1.0, 0));
      break;
    }
    case 'pouf': g.add(lathe([[0,0],[w*.48,0],[w*.5,.18],[w*.4,.38],[0,.42]], fabric(c), 0, 0, 0, 32)); break;
    case 'laddershelf': {
      const wm = woodM(c);
      [[-1],[1]].forEach(([sx]) => g.add(rod([sx*(w/2-.06), 0, bz + .1], [sx*(w/2-.06), 1.78, -bz + .1], .022, wm)));
      [.35, .85, 1.35, 1.75].forEach((y, i) => g.add(box(w - i*.12, .035, d - i*.03, wm, 0, y, 0)));
      break;
    }
    case 'aquarium': {
      g.add(box(w, .62, d, woodM(darker(c, .6)), 0, 0, 0));
      g.add(box(w - .06, .62, d - .06, glassMat, 0, .62, 0));
      g.add(box(w - .12, .34, d - .12, mat('#79b6c9', {transparent:true, opacity:.35, roughness:.15}), 0, .62, 0));
      g.add(rbox(.05, .05, .05, mat('#e07a32'), w*.2, .72, d*.1, .01), rbox(.06, .04, .02, mat('#f0c070'), -w*.2, .7, .0, .01));
      break;
    }
    case 'grandfatherclock': {
      const wm = woodM(c);
      g.add(box(w, 2.0, d, wm, 0, 0, 0), box(w*.7, 1.1, .02, mat('#2a2622'), 0, .55, d/2 - .005));
      g.add(cyl(Math.min(w*.3, .16), Math.min(w*.3, .16), .02, ceramic(), 0, 1.55, d/2, 32));
      g.add(box(w*.5, .32, .02, glassMat, 0, .6, d/2 - .02));
      break;
    }
    case 'magazinerack': {
      const wm = woodM(c);
      g.add(box(w, .03, d, wm, 0, .02, 0), box(w*.06, .9, d, wm, -w/2 + .03, 0, 0), box(w*.06, .9, d, wm, w/2 - .03, 0, 0));
      for (let i = 0; i < 4; i++) g.add(rot(rbox(.03, .5, d - .05, fabric(i%2 ? '#e7dfd1' : '#c9ced3'), -w/2 + .12 + i*.16, .08, 0, .005), .16, 0, 0));
      break;
    }
    case 'winecab': {
      const cm = woodM(c), fz = d/2 - .01;
      g.add(box(w, 1.8, d, cm, 0, 0, 0), box(w - .04, 1.5, .02, mat('#2a2622'), 0, .15, fz));
      for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) g.add(cyl(.035, .035, .3, mat('#5b2f2f', {roughness:.35}), -w/2 + .18 + k*.21, .25 + r*.36, fz + .08, 16));
      break;
    }
    case 'wallcab': {
      const cm = woodM(c), y = 1.5;
      g.add(box(w, .7, d, cm, 0, y, 0), box(w - .04, .66, .02, mat('#efe9df', {roughness:.6}), 0, y + .02, d/2 - .005));
      fronts(g, -w/2, y + .02, w, .64, d/2, 2, 1, cm, 'bar');
      break;
    }
    case 'coffeemachine': {
      g.add(rbox(w, .4, d, mat('#c9ced3', {metalness:.4, roughness:.35}), 0, 0, 0, .03));
      g.add(box(w*.62, .16, .02, mat('#2c3033'), 0, .28, d/2 - .005), box(w*.36, .03, .12, metal(), 0, .18, d/2 + .02));
      g.add(cyl(.04, .035, .08, ceramic(), 0, .06, d/2 - .06, 20));
      break;
    }
    case 'banquette': {
      const fab = fabric(c), dk = fabric(darker(c, .85)), bd = d*.24;
      g.add(rbox(w, .42, d, dk, 0, 0, 0, .04), rbox(w, .55, bd, dk, 0, .42, bz + bd/2, .05));
      for (let i = 0; i < 4; i++) g.add(rbox(w/4 - .04, .14, d - bd - .05, fab, -w/2 + w/4*(i+.5), .42, bz + bd + (d-bd)/2, .05));
      break;
    }
    case 'cart': {
      const wm = metal(), y = .78;
      g.add(box(w, .04, d, woodM(c), 0, y, 0), box(w, .04, d, woodM(c), 0, .35, 0));
      [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx, sz]) => g.add(rod([sx*(w/2-.06), 0, sz*(d/2-.06)], [sx*(w/2-.06), y, sz*(d/2-.06)], .018, wm)));
      [[-1],[1]].forEach(([sx]) => g.add(cyl(.05, .05, .03, blackMetal(), sx*(w/2-.06), .05, d/2, 20)));
      break;
    }
    case 'highchair': {
      const wm = woodM(c);
      g.add(box(w*.8, .05, d*.8, wm, 0, .52, 0), box(w*.76, .32, .05, wm, 0, .57, bz + .12));
      [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx, sz]) => g.add(rod([sx*(w/2-.06), 0, sz*(d/2-.06)], [sx*(w/2-.08), .52, sz*(d/2-.08)], .02, wm)));
      g.add(box(w*.9, .03, d*.5, fabric('#efe3d0'), 0, .68, d*.12));
      break;
    }
    case 'kitchenshelf': {
      const wm = metal();
      [[-1],[1]].forEach(([sx]) => g.add(box(.03, 1.55, d, wm, sx*(w/2-.03), 0, 0)));
      [.1, .55, 1.0, 1.45].forEach(y => g.add(box(w, .03, d, woodM(c), 0, y, 0)));
      break;
    }
    case 'potrack': {
      const wm = metal(), y = 1.55;
      g.add(box(w, .03, .03, wm, 0, y, 0), box(.03, .03, d, wm, -w/2 + .05, y, 0), box(.03, .03, d, wm, w/2 - .05, y, 0));
      for (let i = 0; i < 4; i++) g.add(cyl(.09, .07, .12, metal(), -w/2 + .2 + i*.2, y - .18, 0, 20), rod([-w/2 + .2 + i*.2, y, 0], [-w/2 + .2 + i*.2, y - .12, 0], .005, wm));
      break;
    }
    case 'mirrorcab': {
      const cm = woodM(c), y = 1.2;
      g.add(box(w, .7, d, cm, 0, y, 0), box(w - .04, .62, .02, mirror(), 0, y + .04, d/2 - .005));
      break;
    }
    case 'towelrack': {
      const wm = metal(), y = 1.2;
      g.add(rod([-w/2, y, 0], [w/2, y, 0], .012, wm));
      g.add(rbox(w*.3, .5, .03, fabric('#f7f4ee'), -w*.2, .78, 0, .01), rbox(w*.28, .4, .03, fabric('#e9e5de'), w*.2, .86, 0, .01));
      break;
    }
    case 'showerbench': {
      const wm = woodM(c);
      [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx, sz]) => g.add(rod([sx*(w/2-.05), 0, sz*(d/2-.05)], [sx*(w/2-.05), .42, sz*(d/2-.05)], .02, wm)));
      for (let i = 0; i < 4; i++) g.add(box(w, .03, d/4 - .02, wm, 0, .43, -d/2 + d/4*(i+.5)));
      break;
    }
    case 'squattoilet': {
      g.add(box(w, .05, d, ceramic(), 0, 0, 0), box(w, .18, d*.35, ceramic(), 0, .05, bz + d*.18));
      const sh = new THREE.Shape(); sh.absellipse(0, 0, w*.3, d*.3, 0, Math.PI*2);
      const geo = new THREE.ExtrudeGeometry(sh, {depth:.2, bevelEnabled:false}); geo.rotateX(-Math.PI/2);
      const bowl = mesh(geo, ceramic({roughness:.2})); bowl.position.set(0, .05, d*.08); g.add(bowl);
      break;
    }
    case 'urinal': {
      g.add(rbox(w*.8, .55, d*.5, ceramic(), 0, .3, bz + .18, .06), box(w*.5, .2, .03, mat('#dfeaee', {roughness:.1}), 0, .55, bz + .05));
      break;
    }
    case 'mopsink': {
      g.add(box(w, .55, d, ceramic(), 0, 0, 0), box(w - .1, .12, d - .1, mat('#9aa0a5'), 0, .45, 0));
      g.add(rod([w*.3, .55, bz + .12], [w*.3, .85, bz + .12], .012, chrome()));
      break;
    }
    case 'bathheater': {
      const y = ceiling - .15;
      g.add(box(w, .1, d, ceramic(), 0, y, 0));
      [[.3,.3],[.7,.3],[.3,.7],[.7,.7]].forEach(([a,b]) => g.add(cyl(.045, .045, .02, glowMat('#fff4dc', '#ffdca0', .6), -w/2 + w*a, y - .02, -d/2 + d*b, 20)));
      break;
    }
    case 'bathshelf': {
      const y = 1.0;
      g.add(box(w, .03, d, woodM(c), 0, y, 0));
      for (let i = 0; i < 3; i++) g.add(cyl(.035, .035, .16, mat(['#e9e5de','#c9ced3','#dfeaee'][i]), -w/2 + .12 + i*w*.28, y + .03, 0, 16));
      break;
    }
    case 'wallfaucet': {
      const cm = chrome();
      g.add(box(.07, .14, .014, cm, 0, .02, bz));
      g.add(tube([[0, .1, bz + .008], [0, .13, bz + .05], [0, .13, d/2 - .035], [0, .07, d/2 - .012]], .011, cm));
      g.add(rod([0, .14, bz + .03], [.05, .18, bz + .02], .006, cm));
      break;
    }
    case 'showerhead': {
      const cm = chrome();
      g.add(box(.05, .05, .016, cm, 0, .06, bz));
      g.add(tube([[0, .09, bz], [0, .16, bz + .08], [0, .12, d/2 - .07], [0, .03, d/2 - .02]], .012, cm));
      g.add(cyl(.1, .1, .016, cm, 0, .012, d/2 - .045, 28));
      break;
    }
    case 'bibcock': {
      const cm = chrome();
      g.add(box(.038, .06, .012, cm, 0, .03, bz));
      g.add(tube([[0, .06, bz + .006], [0, .1, d * .2], [0, .05, d/2 - .012]], .008, cm));
      g.add(cyl(.014, .014, .04, cm, 0, .1, d * .12, 12));
      break;
    }
    case 'showermixer': {
      const cm = chrome();
      g.add(box(w * .78, .22, .016, cm, 0, .01, bz));
      g.add(cyl(.028, .028, .022, cm, -w * .2, .08, bz + .016, 16), cyl(.028, .028, .022, cm, w * .2, .08, bz + .016, 16));
      g.add(tube([[0, .07, bz + .01], [0, .05, d/2 - .01]], .009, cm));
      break;
    }
    case 'microwave': {
      g.add(rbox(w, .3, d, mat('#c9ced3', {metalness:.35, roughness:.35}), 0, 0, 0, .02));
      g.add(box(w*.6, .2, .02, mat('#2c3033'), -w*.12, .06, d/2 - .005), box(w*.3, .2, .02, mat('#1a1c1e'), w*.28, .06, d/2 - .005));
      break;
    }
    case 'oven': {
      g.add(box(w, .6, d, mat('#2f2f2f', {roughness:.35, metalness:.35}), 0, 0, 0));
      g.add(box(w - .04, .38, .02, mat('#0b0c0d', {roughness:.05, metalness:.6}), 0, .12, d/2 - .005));
      g.add(box(w*.8, .025, .02, metal(), 0, .52, d/2 + .01));
      [[-.3],[0],[.3]].forEach(([x]) => g.add(cyl(.022, .022, .02, metal(), w*x*.5, .57, d/2, 16)));
      break;
    }
    case 'hood': {
      const y = 1.55;
      g.add(box(w, .18, d*.72, mat(c, {metalness:.5, roughness:.3}), 0, y, 0), box(w*.5, .45, d*.4, mat('#c9ced3', {metalness:.4}), 0, y + .18, 0));
      g.add(box(w*.85, .03, d*.55, mat('#3a3a3c', {metalness:.6}), 0, y - .02, 0));
      break;
    }
    case 'ricecooker': {
      g.add(lathe([[0,0],[w*.46,0],[w*.5,.12],[w*.42,.26],[0,.28]], ceramic(), 0, 0, 0, 32));
      g.add(cyl(.03, .03, .02, mat('#7fe08a', {emissive:'#7fe08a', emissiveIntensity:.5}), w*.28, .26, d*.3, 16));
      break;
    }
    case 'waterdispenser': {
      g.add(rbox(w, .78, d, mat(c, {roughness:.35}), 0, 0, 0, .04));
      g.add(cyl(w*.14, w*.14, .36, mat('#bfe0ee', {transparent:true, opacity:.6, roughness:.1}), -w*.18, .8, 0, 24), cyl(w*.14, w*.14, .36, mat('#bfe0ee', {transparent:true, opacity:.6, roughness:.1}), w*.18, .8, 0, 24));
      break;
    }
    case 'dehumidifier': {
      g.add(rbox(w, .58, d, mat(c, {roughness:.4}), 0, .08, 0, .05));
      for (let i = 0; i < 6; i++) g.add(box(w*.7, .01, .01, '#9aa0a5', 0, .35 + i*.03, d/2 - .005));
      [[-1],[1]].forEach(([sx]) => g.add(cyl(.04, .04, .04, blackMetal(), sx*(w/2-.08), .04, d/2 - .08, 16)));
      break;
    }
    case 'fan': {
      g.add(cyl(w*.4, w*.44, .06, mat(c, {roughness:.5}), 0, 0, 0, 32), rod([0, .06, 0], [0, 1.05, 0], .022, metal()));
      for (let k = 0; k < 3; k++) g.add(rot(rbox(.16, .02, .34, mat('#dfe4e8', {roughness:.3}), 0, 1.15, .17, .02), 0, k*Math.PI*2/3, 0));
      g.add(cyl(.06, .06, .08, metal(), 0, 1.12, 0, 20));
      break;
    }
    case 'robotvacuum': {
      g.add(cyl(w*.46, w*.46, .08, mat(c, {roughness:.25, metalness:.3}), 0, 0, 0, 40));
      g.add(box(w*.55, .03, .04, mat('#7fe08a', {emissive:'#7fe08a', emissiveIntensity:.4}), 0, .065, d*.35));
      break;
    }
    case 'filecab': {
      const cm = mat(c, {roughness:.4, metalness:.35}), fz = d/2 - .01;
      g.add(box(w, 1.75, d, cm, 0, 0, 0));
      for (let i = 0; i < 4; i++){ const y = .04 + i*.43; g.add(box(w - .04, .4, .02, mat('#dfe4e8', {roughness:.5}), 0, y, fz), box(w*.4, .03, .03, metal(), 0, y + .28, fz + .02)); }
      break;
    }
    case 'printer': {
      g.add(rbox(w, .28, d, mat(c, {roughness:.45}), 0, 0, 0, .03), box(w*.66, .03, d*.4, '#f7f4ee', 0, .22, bz + d*.3));
      g.add(box(w*.56, .04, d*.3, mat('#2c3033'), 0, .3, d*.1));
      break;
    }
    case 'gamingchair': {
      const fab = fabric(c), dk = fabric(darker(c, .72));
      for (let k = 0; k < 5; k++) g.add(rod([0, .06, 0], [Math.cos(k*Math.PI*2/5)*.32, .04, Math.sin(k*Math.PI*2/5)*.32], .018, blackMetal()));
      g.add(rod([0, .1, 0], [0, .4, 0], .025, metal()), rbox(w*.62, .12, d*.62, fab, 0, .4, 0, .05), rot(rbox(w*.66, .86, .1, dk, 0, .5, bz + .18, .05), -.12), rbox(.1, .32, d*.5, fabric(darker(c, .85)), -w*.34, .48, 0, .04), rbox(.1, .32, d*.5, fabric(darker(c, .85)), w*.34, .48, 0, .04));
      break;
    }
    case 'easel': {
      const wm = woodM(c);
      g.add(rod([-w*.35, 0, d*.35], [0, 1.6, 0], .02, wm), rod([w*.35, 0, d*.35], [0, 1.6, 0], .02, wm), rod([0, 0, -d*.4], [0, 1.5, 0], .02, wm));
      g.add(rot(rbox(w*.66, 1.0, .03, '#fbf8f2', 0, .65, -.02, .01), -.16), box(w*.7, .04, .16, wm, 0, .55, .05));
      break;
    }
    case 'yogamat': g.add(rbox(w, .006, d, fabric(c), 0, 0, 0, .003), cyl(d*.28, d*.28, w*.06, fabric(darker(c, .85)), -w/2 + w*.06, .003, 0, 24)); break;
    case 'dumbbellrack': {
      const wm = blackMetal();
      g.add(box(w, .05, d*.8, wm, 0, .05, 0), box(.05, .8, .05, wm, -w/2 + .05, 0, -d/2 + .1), box(.05, .8, .05, wm, w/2 - .05, 0, -d/2 + .1));
      for (let i = 0; i < 4; i++) g.add(rod([-w/2 + .15 + i*.22, .5, bz + .12], [-w/2 + .15 + i*.22, .5, d/2 - .12], .03, metal()));
      break;
    }
    case 'pooltable': {
      const wood = woodM('#5a3b2a'), felt = mat('#2f7a5a', {roughness:.9});
      g.add(box(w, .12, d, felt, 0, .72, 0), box(w, .7, d, wood, 0, 0, 0));
      [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx, sz]) => g.add(box(.1, .72, .1, wood, sx*(w/2-.1), 0, sz*(d/2-.1))));
      for (const [sx,sz] of [[-1,-1],[1,-1],[-1,1],[1,1]]) g.add(cyl(.05,.05,.02, blackMetal(), sx*(w/2-.12), .84, sz*(d/2-.12), 16));
      g.add(cyl(.03,.03,.05, ceramic(), w*.18, .84, 0, 16));
      break;
    }
    case 'digitalpiano': {
      g.add(box(w, .12, d, mat(c, {roughness:.5}), 0, .62, 0), box(w*.94, .04, d*.72, '#faf8f3', 0, .64, .05));
      for (let i = 0; i < 20; i++) g.add(box(.025, .01, d*.5, '#1a1a1a', -w*.45 + w*.9*i/20, .69, .04));
      g.add(box(.06, .6, .06, woodM('#3a3027'), -w*.38, 0, 0), box(.06, .6, .06, woodM('#3a3027'), w*.38, 0, 0));
      break;
    }
    case 'column': {
      const h = ceiling;
      g.add(box(w, .1, d, mat('#8d7258', {roughness:.6}), 0, 0, 0), box(w*.88, h - .2, d*.88, mat(c, {roughness:.62}), 0, .1, 0), box(w, .1, d, mat('#8d7258', {roughness:.6}), 0, h - .1, 0));
      break;
    }
    case 'stairs': {
      const n = 16, rise = ceiling / n, run = d / n, tread = woodM(c);
      for (let i = 0; i < n; i++){
        g.add(box(w, (i+1)*rise, run, i%2 ? tread : woodM(darker(c,.92)), 0, 0, -d/2 + run*(i+.5)));
      }
      for (const side of [-1,1]){
        const x = side*w*.454, rail = hwMat();
        for (const step of [0, 5, 10, 15]){
          const y = (step+1)*rise, z = -d/2 + (step+.5)*run;
          g.add(rod([x,y,z],[x,y+.82,z],.013,rail));
        }
        g.add(rod([x,rise+.82,-d/2+run/2],[x,ceiling+.82,d/2-run/2],.024,rail));
      }
      break;
    }
    default: g.add(buildCatalogModel(f, mat, ceiling) ?? box(w, .8, d, c));
  }
  // Mounted models use a common contact plane. Worktops measure from the
  // model's floor plane to the working surface; other items use their mesh span.
  const mounted = ['surface','wall','ceiling','recess'].includes(pose?.kind);
  const pending = pose?.kind === 'pending';
  if (desktop && !external && (mounted || pending || f.height !== undefined || f.type === 'ksinksingle')){
    const bounds = new THREE.Box3().setFromObject(g,true);
    if (!bounds.isEmpty()){
      const ceilingMount = pose?.kind === 'ceiling';
      const rearMount = ['wall','recess'].includes(pose?.kind);
      const worktop = usesWorktopHeight(f.type);
      const anchor = ceilingMount || f.type === 'ceilingbeam' ? bounds.max.y : worktop && !mounted && !pending ? 0 : bounds.min.y;
      const nativeHeight = worktop ? M(defaultFurnitureHeight(f,ceiling*1000)) - (mounted ? bounds.min.y : 0) : bounds.max.y-bounds.min.y;
      const requested = M(furnitureHeight(f,ceiling*1000));
      const ratio = (f.height !== undefined || pose?.kind === 'wall') && nativeHeight > .0001 ? requested/nativeHeight : 1;
      const y = f.type === 'ksinksingle' ? (mounted ? 0 : .862)-singleSinkDeck*ratio
        : ceilingMount ? M(ceilingItemHeight(f)) : mounted || pending ? 0 : anchor;
      for (const piece of g.children){
        piece.position.y += y/ratio-anchor;
        if (rearMount) piece.position.z += -d/2-bounds.min.z;
      }
      g.scale.y = ratio;
    }
  }
  if (f.mirrored) g.scale.x = -1;
  g.position.set(wx(f.cx), M(pose?.base ?? 0), wz(f.cy));
  g.rotation.y = -f.rot * Math.PI/180;       // 平面顺时针旋转 → 绕 Y 轴负向
  g.userData.fid = f.id;
  return g;
}

/* ======================= 建筑 ======================= */
export function furniturePreviewModel(tuple: LibItem){
  const [type, name, w, d, color] = tuple;
  const record = catalogCards.get(tuple);
  const item = record?.item;
  const assetRef = record && templateRef(record);
  const height = item?.kind === 'object' && assetRef && (item.model ||
    item.dimensions[2] !== Math.round(defaultFurnitureHeight({type,w,d} as Furniture))) ? item.dimensions[2] : undefined;
  previewing = true;
  try {
    const model = buildFurniture({type, name, w, d, color, height, assetRef, cx:OX, cy:OY, rot:0}, DEFAULT_STOREY_HEIGHT / 1000);
    return model;
  } finally {
    previewing = false;
  }
}

function clearGroup(g){ g.traverse(o => { if (o.geometry && !o.userData.sharedAssetGeometry) o.geometry.dispose(); }); g.clear(); }
function wallBox([x0, y0, x1, y1], yb, yt, m, wallId, cuts = []){
  if (yt - yb <= .001) return;
  const outline = [[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
  const wallKey = wallId ?? `legacy:${x0},${y0},${x1},${y1}`;
  if (extrudeWallCutouts(outline,yb,yt,[capMat,wallMat],archUp,wallKey,undefined,cuts)) return;
  const o = new THREE.Mesh(new THREE.BoxGeometry(M(x1-x0), yt-yb, M(y1-y0)), m || [wallMat, wallMat, capMat, wallMat, wallMat, wallMat]);
  o.position.set(wx((x0+x1)/2), (yb+yt)/2, wz((y0+y1)/2)); o.castShadow = o.receiveShadow = true; archUp.add(o);
  if (wallId) o.userData.mountWall = wallId;
  o.userData.occlusionWalls = [wallId ?? `legacy:${x0},${y0},${x1},${y1}`];
  // 漫游辅助：墙体棱线 + 踢脚线，让相邻墙面、墙角一眼可分（仅漫游模式显示）
  const ln = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry), edgeMat); ln.position.copy(o.position); ln.userData.walkOnly = true; ln.visible = opt.mode === 'walk'; archUp.add(ln);
  if (yb <= .001){
    const p = o.geometry.parameters, sh = Math.min(.12, yt), sk = new THREE.Mesh(new THREE.BoxGeometry(p.width + .02, sh, p.depth + .02), skirtMat);
    sk.position.set(o.position.x, sh/2, o.position.z); sk.userData.walkOnly = true; sk.visible = opt.mode === 'walk'; archUp.add(sk);
  }
}
const edgeMat = new THREE.LineBasicMaterial({color:0x6f675b}), skirtMat = new THREE.MeshStandardMaterial({color:'#8b7f6e', roughness:.6});
function shapeOf(poly, flip){ const s = new THREE.Shape(); poly.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](wx(x), flip ? wz(y) : -wz(y))); return s; }

function extrudeWallInterval(w, t0, t1, y0, y1, material, target = archUp, cuts = []){
  if (t1 - t0 < 1e-5 || y1 - y0 <= .002) return;
  return extrudeWallOutline(wallSegmentOutline(w,t0,t1),y0,y1,material,target,w.id,undefined,cuts);
}

function extrudeWallCutouts(poly,y0,y1,material,target,wallId,joiningWalls,cuts){
  const pieces = cuts.length && cutWall(poly,y0*1000,y1*1000,cuts);
  if (!pieces) return false;
  for (const {outline,bottom,top} of pieces){
    extrudeWallOutline(outline,M(bottom),M(top),material,target,wallId,joiningWalls);
  }
  return true;
}

function extrudeWallOutline(poly, y0, y1, material, target, wallId, joiningWalls, cuts = []){
  if (y1-y0 <= .002) return;
  if (extrudeWallCutouts(poly,y0,y1,material,target,wallId,joiningWalls,cuts)) return;
  const geo = new THREE.ExtrudeGeometry(shapeOf(poly), { depth: y1 - y0, bevelEnabled: false });
  geo.rotateX(-Math.PI/2);
  geo.translate(0, y0, 0);
  const m = mesh(geo, material);
  if (wallId && material !== glassMat){
    m.userData.mountWall = wallId;
    m.userData.occlusionWalls = [wallId];
  } else if (joiningWalls){
    m.userData.occlusionWalls = joiningWalls;
    m.userData.occlusionJoin = true;
  }
  target.add(m);
  return m;
}

function addFloorHoles(shape, roomPoly, holes, flip = false){
  for (const h of holes){
    const [x0, y0, x1, y1] = h.rect;
    if (!pointInPolygon([(x0 + x1) / 2, (y0 + y1) / 2], roomPoly)) continue;
    const path = new THREE.Path();
    const z0 = (flip ? 1 : -1)*wz(y0), z1 = (flip ? 1 : -1)*wz(y1);
    path.moveTo(wx(x1), z0);
    path.lineTo(wx(x0), z0);
    path.lineTo(wx(x0), z1);
    path.lineTo(wx(x1), z1);
    path.closePath();
    shape.holes.push(path);
  }
}

function buildCustomStructure(shell, target = archUp, withColliders = true, cut = cutHeight(), cuts = []){
  const wallMats = [capMat, wallMat];
  const doorMat = mat('#8b6f52', { roughness: .5 });
  const openings = openingsByWall(shell.openings);
  for (const w of shell.walls){
    const top = Math.min(w.height / 1000, cut);
    const ops = openings.get(w.id) ?? [];
    for (const [t0,t1] of solidWallIntervals(w,ops)) extrudeWallInterval(w,t0,t1,0,top,wallMats,target,cuts);
    for (const o of ops){
      const g = openingGeometry(w, o);
      const head = o.kind === 'passage' && o.fullHeight ? top : Math.min((o.head ?? 2100) / 1000, top);
      const sill = Math.min((o.sill ?? 0) / 1000, head);
      if (top > head + .002) extrudeWallInterval(w, g.t0, g.t1, head, top, wallMats, target,cuts);
      const thin = { ...w, thickness: 24 };
      let panel;
      if (o.kind === 'window'){
        if (sill > .002) extrudeWallInterval(w, g.t0, g.t1, 0, sill, wallMats, target,cuts);
        panel = extrudeWallInterval(thin,g.t0,g.t1,sill,head,glassMat,target);
      } else if (o.kind === 'slide'){
        panel = extrudeWallInterval(thin,g.t0,g.t1,0,head,glassMat,target);
      } else if (o.kind === 'door' && o.leaf !== false){
        panel = extrudeWallInterval(thin,g.t0,g.t1,0,head,doorMat,target);
      }
      if (panel) panel.userData.openingId = o.id;
    }
    if (withColliders){
      const pad = Math.max(.12, M(w.thickness) / 2);
      for (const [start,end] of solidWallIntervals(w,ops.filter(o => o.kind === 'passage' && o.fullHeight))){
        const n = Math.max(1,Math.ceil((end-start)*wallLength(w)/180));
        let a = samplePoint(w,start);
        for (let i=1;i<=n;i++){
          const b = samplePoint(w,start+(end-start)*i/n);
          colliders.push([Math.min(wx(a[0]),wx(b[0]))-pad, Math.min(wz(a[1]),wz(b[1]))-pad,
            Math.max(wx(a[0]),wx(b[0]))+pad, Math.max(wz(a[1]),wz(b[1]))+pad]);
          a = b;
        }
      }
    }
  }
  for (const {walls,outline} of wallCornerJoins(shell.walls)){
    const top = Math.min(cut,walls[0].height/1000,walls[1].height/1000);
    extrudeWallOutline(outline,0,top,wallMats,target,undefined,walls.map(w => w.id),cuts);
  }
}

function buildLevelMassing(level, group){
  const shell = level.shell;
  const holes = effectiveFloorHoles(getProject(), level.id);
  const ctx = window.desktop ? placementContext(getProject(),level) : null;
  const cuts = sceneFurnitureCuts(ctx);
  for (const r of shell.rooms){
    const shape = shapeOf(r.poly);
    if (r.counted !== false) addFloorHoles(shape, r.poly, holes);
    const geo = new THREE.ShapeGeometry(shape); geo.rotateX(-Math.PI/2);
    const m = new THREE.Mesh(geo, floorMat(level.plan.rooms?.[r.id]?.mat ?? r.mat));
    m.receiveShadow = true; m.userData.floor = true; m.userData.levelElev = level.elevation; group.add(m);
  }
  if (shell.template === 'demo' && !shell.edited){
    DEMO_WALL_RECTS.forEach((w, i) => {
      if (level.plan.demolished.includes('w' + i)) return;
      const [x0, y0, x1, y1, kind] = w;
      const h = kind === 'low' ? 1 : storeyMetres(level);
      const outline = [[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
      if (extrudeWallCutouts(outline,0,h,wallMat,group,'w'+i,undefined,cuts)) return;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(M(x1 - x0), h, M(y1 - y0)), wallMat);
      mesh.position.set(wx((x0 + x1) / 2), h / 2, wz((y0 + y1) / 2));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.occlusionWalls = ['w'+i];
      group.add(mesh);
    });
  } else {
    buildCustomStructure(shell, group, false, cutHeight(level), cuts);
  }
  for (const model of buildFurnitureModels(level.plan.furniture,ctx,storeyMetres(level),false)) group.add(model);
}

function buildAllFloorsAux(){
  invalidateWallOcclusion();
  clearGroup(auxG);
  const project = getProject();
  const activeId = getLevel().id;
  for (const lv of project.levels){
    if (lv.id === activeId) continue;
    const g = new THREE.Group();
    g.position.y = lv.elevation / 1000;
    g.userData.occlusionLevel = lv.id;
    buildLevelMassing(lv, g);
    auxG.add(g);
  }
  auxG.visible = allFloorsOn;
}

function applyAllFloorsVisibility(){
  activeElevM = allFloorsOn ? getLevel().elevation / 1000 : 0;
  archFloor.position.y = activeElevM;
  labelG.position.y = activeElevM;
  lampG.position.y = activeElevM;
  auxG.visible = allFloorsOn;
  const minElev = Math.min(...getLevels().map(l => l.elevation));
  const setFloors = (root) => root.traverse(o => {
    if (o.userData.floor) o.visible = !allFloorsOn || o.userData.levelElev <= minElev;
    if (o.userData.ceiling) o.visible = !allFloorsOn && opt.cut === FULL_CUT;
  });
  setFloors(archFloor); setFloors(archUp); setFloors(auxG);
  ground0.constant = activeElevM;
  applyGrow();
}

function wholePose(){
  const levels = getLevels();
  let height = 0, size = 0;
  for (const lv of levels){
    height = Math.max(height, (lv.elevation + lv.storeyHeight) / 1000);
    size = Math.max(size, lv.shell.bounds.w / 1000, lv.shell.bounds.h / 1000);
  }
  const target = new THREE.Vector3(0, height * .45, 0);
  const dist = Math.max(size * 1.35, height * 1.7) + 3;
  // Low oblique angle so upper slabs do not hide the floors below.
  return pose(target, new THREE.Vector3(target.x + dist * .28, target.y + dist * .38, target.z + dist * 1.0));
}

function setAllFloors(v){
  const next = !!v;
  if (!inited){ allFloorsOn = next; return; }
  if (next === allFloorsOn) return;
  allFloorsOn = next;
  if (allFloorsOn){
    sync(true);
    if (opt.mode === 'walk') setMode('orbit');
    flyTo(wholePose(), 900);
  } else {
    invalidateWallOcclusion();
    auxG.visible = false;
    clearGroup(auxG);
    applyAllFloorsVisibility();
    flyTo(isoWhole(), 900);
  }
}

const lampMaterial = new THREE.MeshStandardMaterial({color:'#fff', emissive:'#fff2d6', emissiveIntensity:.3});
function buildArch(cuts){
  invalidateWallOcclusion();
  clearGroup(archFloor); clearGroup(archUp); clearGroup(lampG); doors.length = 0; colliders = [];
  OX = WORLD_ORIGIN[0]; OY = WORLD_ORIGIN[1];
  const top = cutHeight(), ceiling = storeyMetres();
  const holeDefs = effectiveFloorHoles(getProject(), getLevel().id);
  const ceilingOpenings = window.desktop ? currentPlacements().ceilingHoles.map(rect => ({rect})) : [];
  ROOMS.forEach(r => {
    const m = floorMat(state.rooms[r.id]?.mat ?? r.mat), bay = r.counted === false;
    const shape = shapeOf(r.poly);
    if (!bay) addFloorHoles(shape, r.poly, holeDefs);
    const geo = bay ? new THREE.ExtrudeGeometry(shape, {depth:.45, bevelEnabled:false}) : new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI/2);
    const fl = new THREE.Mesh(geo, bay ? [m, mat('#e9e4da')] : m);
    fl.receiveShadow = true; fl.userData.room = r.id;
    fl.userData.floor = true; fl.userData.levelElev = getLevel().elevation;
    if (bay){ fl.castShadow = true; archUp.add(fl); } else archFloor.add(fl);
    // 天花：法线朝下，只在室内仰视时可见
    const ceilingShape = shapeOf(r.poly, true);
    if (!bay) addFloorHoles(ceilingShape,r.poly,ceilingOpenings,true);
    const cg = new THREE.ShapeGeometry(ceilingShape); cg.rotateX(Math.PI/2);
    const ceil = new THREE.Mesh(cg, mat('#fbfaf7', {roughness:1})); ceil.position.y = ceiling; ceil.visible = top >= ceiling;
    ceil.userData.ceiling = true; archUp.add(ceil);
    if (r.at){
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .02, 32), lampMaterial);
      lamp.position.set(wx(r.at[0]), ceiling - .012, wz(r.at[1])); lamp.visible = top >= ceiling; lampG.add(lamp);
      const pl = new THREE.PointLight(0xffd9a8, 0, 7, 1.6); pl.position.set(wx(r.at[0]), ceiling - .25, wz(r.at[1])); lampG.add(pl);
    }
  });
  const level = getLevel();
  if (level.shell.template === 'custom' || level.shell.edited){
    buildCustomStructure(level.shell,archUp,true,top,cuts);
    clipWallDirty = true; applyLight(); applyGrow();
    return;
  }
  [...DOORS, ...SLIDES].forEach(d => { const [x0, y0, x1, y1] = d.rect; const s = box(M(x1-x0), .012, M(y1-y0), mat('#d8d0c0', {roughness:.3}), wx((x0+x1)/2), 0, wz((y0+y1)/2)); s.castShadow = false; archFloor.add(s); });
  WALLS.forEach((w, i) => {
    if (state.demolished.includes(WALL_IDS[i] ?? 'w'+i)) return;
    wallBox(w, 0, w[4] === 'low' ? Math.min(1, top) : top, undefined, WALL_IDS[i] ?? 'w'+i,cuts);
    colliders.push([wx(w[0]), wz(w[1]), wx(w[2]), wz(w[3])]);
  });
  // 门洞、飘窗洞口上方过梁
  [...DOORS.map(d => [d.rect, 2.1]), ...SLIDES.map(s => [s.rect, s.v ? 2.4 : 2.1]), [[10270,800,10510,2600], 2.4], [[10270,4260,10510,5740], 2.4]]
    .forEach(([r, h]) => { if (top > h) wallBox(r,h,top,undefined,undefined,cuts); });
  WINS.forEach((r, i) => {
    const sill = i === 0 ? 1.4 : i >= 6 ? .45 : .9, head = 2.4;
    wallBox(r,0,Math.min(sill,top),undefined,undefined,cuts);
    if (top > head) wallBox(r,head,top,undefined,undefined,cuts);
    colliders.push([wx(r[0]), wz(r[1]), wx(r[2]), wz(r[3])]);
    const gTop = Math.min(head, top); if (gTop <= sill) return;
    const [x0, y0, x1, y1] = r, hz = (x1-x0) >= (y1-y0), L = M(hz ? x1-x0 : y1-y0), gh = gTop - sill, cx = wx((x0+x1)/2), cz = wz((y0+y1)/2);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(hz ? L : .01, gh, hz ? .01 : L), glassMat); pane.position.set(cx, sill + gh/2, cz); archUp.add(pane);
    const n = Math.max(1, Math.round(L/.9));
    for (let k = 0; k <= n; k++){ const t = -L/2 + k*L/n, mu = new THREE.Mesh(new THREE.BoxGeometry(hz ? .04 : .06, gh, hz ? .06 : .04), frameMat);
      mu.position.set(cx + (hz ? t : 0), sill + gh/2, cz + (hz ? 0 : t)); mu.castShadow = true; archUp.add(mu); }
    [sill + .02, gTop - .02].forEach(y => { const tr = new THREE.Mesh(new THREE.BoxGeometry(hz ? L : .06, .04, hz ? .06 : L), frameMat); tr.position.set(cx, y, cz); archUp.add(tr); });
  });
  DOORS.forEach(d => {
    const pivot = new THREE.Group(), L = M(d.len), dh = Math.min(2.05, top);
    pivot.position.set(wx(d.h[0]), 0, wz(d.h[1]));
    const leaf = box(L, dh, .04, mat(d.entry ? '#6b4f3a' : '#efe6d8', {roughness:.5}), L/2);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(.03, 12, 8), metal()); knob.position.set(L - .07, Math.min(1, dh - .05), 0); knob.scale.z = 2.2;
    pivot.add(leaf, knob);
    const ang = v => Math.atan2(-v[1], v[0]), door = {pivot, a0:ang(d.c), a1:ang(d.o), open:true};
    if (door.a1 - door.a0 > Math.PI) door.a1 -= Math.PI*2; if (door.a0 - door.a1 > Math.PI) door.a1 += Math.PI*2;
    door.cur = door.a1; pivot.rotation.y = door.cur; leaf.userData.door = knob.userData.door = door;
    doors.push(door); archUp.add(pivot);
  });
  SLIDES.forEach(({rect:[x0, y0, x1, y1], v}) => {
    const L = M(v ? y1-y0 : x1-x0), ph = Math.min(v ? 2.4 : 2.1, top), pl = L*.55;
    [[-1, -.02], [1, .02]].forEach(([s, off]) => {
      const c = s < 0 ? -L/2 + pl/2 : L/2 - pl/2, x = v ? wx((x0+x1)/2) + off : wx(x0) + L/2 + c, z = v ? wz(y0) + L/2 + c : wz((y0+y1)/2) + off;
      const p = new THREE.Mesh(new THREE.BoxGeometry(v ? .02 : pl, ph, v ? pl : .02), glassMat); p.position.set(x, ph/2, z); archUp.add(p);
      [ph - .03, .03].forEach(y => { const fr = new THREE.Mesh(new THREE.BoxGeometry(v ? .04 : pl, .05, v ? pl : .04), frameMat); fr.position.set(x, y, z); archUp.add(fr); });
      [-1, 1].forEach(e => { const fr = new THREE.Mesh(new THREE.BoxGeometry(.04, ph, .04), frameMat); fr.position.set(v ? x : x + e*pl/2, ph/2, v ? z + e*pl/2 : z); archUp.add(fr); });
    });
  });
  clipWallDirty = true; applyLight(); applyGrow();
}

function invalidateWallOcclusion(){
  if (!window.desktop) return;
  wallOcclusion.clear();
  wallOcclusionDirty = true;
}

function updateWallOcclusion(dt,now){
  if (!window.desktop) return false;
  const horizontal = Math.hypot(camera.position.x-orbit.target.x,camera.position.z-orbit.target.z);
  if (!opt.wallOcclusion || opt.mode !== 'orbit' || anim || stage.classList.contains('animating') ||
      horizontal < Math.abs(camera.position.y-orbit.target.y)*.18 || placementTool() === 'wall'){
    return wallOcclusion.restore();
  }
  if (wallOcclusionDirty){
    const level = getLevel(), origin = [OX,OY];
    const groups = [{root:archUp,levelId:level.id,samples:occlusionSamples(level,origin,activeElevM)}];
    if (allFloorsOn) for (const root of auxG.children){
      const floor = getLevels().find(l => l.id === root.userData.occlusionLevel);
      if (floor) groups.push({root,levelId:floor.id,samples:occlusionSamples(floor,origin,floor.elevation/1000)});
    }
    wallOcclusion.setModel(groups);
    wallOcclusionDirty = false;
  }
  return wallOcclusion.update(camera,dt,now);
}

const pendingMaterial = new THREE.MeshBasicMaterial({color:0xb5653a, transparent:true, opacity:.26, depthWrite:false});
const placementPreviewMaterial = new THREE.MeshBasicMaterial({color:0xb5653a, transparent:true, opacity:.48, depthWrite:false});
function tintPlacementPreview(model){
  model.traverse(o => { if (o.isMesh){ o.material = placementPreviewMaterial; o.castShadow = false; } });
}

function buildPlacedModel(f, ctx, ceiling, showPending){
  const pose = ctx && resolvedPlacement(f,ctx);
  if (pose?.kind !== 'pending') return buildFurniture(pose ? {...f,...pose} : f,ceiling,pose);
  if (!showPending) return null;
  const group = new THREE.Group();
  // Keep the real silhouette and sizing even before a support has been chosen.
  const preview = buildFurniture({...f,...pose},ceiling,pose);
  group.position.copy(preview.position).setY(PENDING_PREVIEW_LIFT);
  group.rotation.copy(preview.rotation);
  preview.position.set(0,0,0); preview.rotation.set(0,0,0);
  delete preview.userData.fid;
  tintPlacementPreview(preview);
  const marker = new THREE.Mesh(new THREE.BoxGeometry(M(Math.max(160,f.w)),.035,M(Math.max(160,f.d))),pendingMaterial);
  group.add(marker,preview);
  group.userData.fid = f.id; group.userData.pending = true; group.visible = opt.mode !== 'walk';
  return group;
}

const applianceBays = new Set(['applianceniche','ovencavity','dishwasherbay','fridgehousing']);
const cabinetHosts = new Set(['counter','island','cabinet','wallcab','cornerbasecab','pantrypullout','ovencol','platehutch']);

function buildFurnitureModels(items,ctx,ceiling,showPending){
  const cabinets = [], bays = [], models = [], sinks = [];
  const byId = new Map();
  for (const f of items){
    const model = buildPlacedModel(f,ctx,ceiling,showPending);
    if (!model) continue;
    models.push(model);
    if (!ctx || model.userData.pending) continue;
    const dimensions = {model,width:M(f.w),depth:M(f.d),height:M(defaultFurnitureHeight(f,ceiling*1000))};
    byId.set(f.id,model);
    if (f.type === 'ksinksingle' && f.placement?.kind === 'surface' && resolvedPlacement(f,ctx).kind === 'surface'){
      sinks.push({model,hostId:f.placement.hostId,bowl:singleSinkBowl(dimensions.width,dimensions.depth)});
    }
    if (applianceBays.has(f.type)) bays.push(dimensions);
    else if (cabinetHosts.has(f.type) || cabinetLayouts.has(f.type)) cabinets.push(dimensions);
  }
  carveCabinetRecesses(cabinets,bays);
  for (const {model,hostId,bowl} of sinks){
    const host = byId.get(hostId);
    if (host) carveSinkOpening(host,model,...bowl,singleSinkDeck);
  }
  return models;
}

function buildFurn(){
  clearGroup(furnG);
  const ctx = window.desktop ? currentPlacements() : null;
  for (const model of buildFurnitureModels(state.furniture,ctx,storeyMetres(),true)) furnG.add(model);
  furnG.scale.y = 1; furnG.position.y = 0; selKey = null;
  if (furnG.children.length){
    _furnBox.setFromObject(furnG);
    furnTopY = Number.isFinite(_furnBox.max.y) ? Math.max(_furnBox.max.y, .4) + .02 : 2.6;
  } else furnTopY = 2.6;
  clipFurnDirty = true; applyGrow();
}

function buildLabels(){
  labelG.children.slice().forEach(o => { o.element.remove(); labelG.remove(o); });
  ROOMS.filter(r => r.at).forEach(r => {
    const el = document.createElement('div'); el.className = 'rlabel';
    el.innerHTML = `${esc(nm(state.rooms[r.id].name))}<small>${area(r.poly).toFixed(1)}m²</small>`;
    const o = new CSS2DObject(el); o.position.set(wx(r.at[0]), cutHeight() + .15, wz(r.at[1])); o.visible = labelG.visible; labelG.add(o);
  });
  const counted = ROOMS.filter(r => r.counted !== false);
  $('#roomList').innerHTML = counted.map(r => `<button data-room="${r.id}"><span>${esc(nm(state.rooms[r.id].name))}</span><small>${area(r.poly).toFixed(2)} m²</small></button>`).join('')
    + `<button data-room="__all"><span>${tr('全屋', 'Whole home')}</span><small>${counted.reduce((a, r) => a + area(r.poly), 0).toFixed(2)} m²</small></button>`;
  document.querySelectorAll('#roomList button').forEach(b => b.onclick = () => {
    document.querySelectorAll('#roomList button').forEach(x => x.classList.toggle('on', x === b));
    if (opt.mode === 'walk') setMode('orbit');
    b.dataset.room === '__all' ? flyTo(isoWhole()) : flyToRoom(b.dataset.room);
  });
}

function sceneFurnitureCuts(ctx){
  if (!ctx || !ctx.walls.size) return [];
  const candidates = [...ctx.furniture.values()].filter(f => canRecess(f.type));
  if (!candidates.length) return [];
  const walls = [...ctx.walls.values()].map(wallOutline);
  const wallBounds = walls.map(outline => {
    const x = outline.map(p => p[0]), y = outline.map(p => p[1]);
    return [Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)];
  });
  return candidates.flatMap(f => {
    const pose = resolvedPlacement(f,ctx);
    if (!['floor','surface','recess'].includes(pose.kind)) return [];
    const {cx,cy,rot} = pose, angle = rot*Math.PI/180, c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    const x = (f.w*c+f.d*s)/2+100, y = (f.w*s+f.d*c)/2+100;
    if (!wallBounds.some(([x0,y0,x1,y1]) => cx+x>x0 && cx-x<x1 && cy+y>y0 && cy-y<y1)) return [];
    const key = JSON.stringify([f.type,f.w,f.d,f.height,!!f.mirrored,ctx.ceiling,pose.kind]);
    let bounds = furnitureCutBounds.get(key);
    if (!bounds){
      const model = buildFurniture({...f,...pose,cx:OX,cy:OY,rot:0},M(ctx.ceiling),{...pose,base:0});
      bounds = new THREE.Box3().setFromObject(model,true);
      clearGroup(model);
      if (furnitureCutBounds.size >= 256) furnitureCutBounds.clear();
      furnitureCutBounds.set(key,bounds);
    }
    if (bounds.isEmpty()) return [];
    const {min,max} = bounds;
    // Use the mesh bounds so inset cabinet doors, overhanging tops and feet fit the cut.
    return [{center:[cx,cy],angle,left:min.x*1000-2,right:max.x*1000+2,
      back:min.z*1000+1,front:max.z*1000-1,bottom:pose.base+min.y*1000-2,top:pose.base+max.y*1000+2}];
  });
}

// 只重建变化的部分
let cutDemolition = '', wallCuts = [], wallCutSignature = '';
function sync(force){
  if (!inited || (!active && !force)) return;
  const f = JSON.stringify([state.furniture, storeyMetres(), window.desktop ? LEVEL_REVISION : null]);
  if (window.desktop){
    const demolition = JSON.stringify(state.demolished);
    if (force || f !== sigFurn || demolition !== cutDemolition){
      cutDemolition = demolition;
      wallCuts = sceneFurnitureCuts(currentPlacements());
      wallCutSignature = JSON.stringify(wallCuts);
    }
  }
  const a = JSON.stringify([state.rooms, state.demolished, opt.cut, LEVEL_REVISION, wallCutSignature]);
  const l = JSON.stringify([state.rooms, opt.cut, LEVEL_REVISION]);
  const archChanged = force || a !== sigArch;
  const furnChanged = force || f !== sigFurn;
  const labelsChanged = force || l !== sigLabels;
  if (archChanged || furnChanged) guideRevision++;
  if (archChanged){ sigArch = a; buildArch(wallCuts); }
  if (furnChanged){ sigFurn = f; buildFurn(); }
  if (labelsChanged){ sigLabels = l; buildLabels(); invalidateFrame(); }
  if (allFloorsOn && archChanged){
    buildAllFloorsAux();
    applyAllFloorsVisibility();
  }
}

// CSS2DRenderer 只看标签自身的 visible，不继承父级，所以逐个设置
function showLabels(v){ invalidateFrame(); labelG.visible = v; labelG.children.forEach(o => o.visible = v); }
// 升起用水平剖切，不用 scale.y。压扁会把天花、床、地毯、柜底和地砖叠进不到 1mm，
// 镜头每动一帧深度胜者就翻转，看起来像背景色闪烁，碎边则是三角面穿插。
function clippedMat(src, plane, id){
  const key = src.uuid + '|' + id;
  let m = clipMats.get(key);
  if (!m){
    m = src.clone();
    m.clippingPlanes = [plane]; m.clipShadows = true;
    m.side = THREE.DoubleSide;   // 剖开顶部后仍能看见实体底面，而不是透出地板
    clipMats.set(key, m);
  }
  return m;
}
const asClipped = (src, plane, id) => Array.isArray(src) ? src.map(m => clippedMat(m, plane, id)) : clippedMat(src, plane, id);
function bindClip(group, plane, id, on){
  group.traverse(o => {
    if (!o.material) return;
    if (!o.userData.baseMat) o.userData.baseMat = o.material;
    o.material = on ? asClipped(o.userData.baseMat, plane, id) : o.userData.baseMat;
  });
}
function applyGrow(){
  if (!inited) return;
  invalidateFrame();
  archUp.scale.y = furnG.scale.y = 1;
  const wallTop = cutHeight();
  const wallOn = grow < 1, furnOn = furnGrow < 1;
  wallClip.constant = grow * wallTop + (wallOn ? RISE_LIFT : 0);
  furnClip.constant = furnGrow * furnTopY + (furnOn ? RISE_LIFT : 0);
  if (wallOn !== wallClipOn || clipWallDirty){ wallClipOn = wallOn; clipWallDirty = false; bindClip(archUp, wallClip, 'wall', wallOn); }
  if (furnOn !== furnClipOn || clipFurnDirty){ furnClipOn = furnOn; clipFurnDirty = false; bindClip(furnG, furnClip, 'furn', furnOn); }
  archUp.position.y = activeElevM + (wallOn ? RISE_LIFT : 0);
  furnG.position.y = activeElevM + (furnOn ? RISE_LIFT : 0);
  archUp.visible = !wallOn || grow > .02;
  furnG.visible = opt.furn && (!furnOn || furnGrow > .02);
  lampG.visible = grow > .99;
}

/* ======================= 日照 / 夜景 ======================= */
function applyLight(){
  invalidateFrame();
  const t = (opt.hour - 6) / 12, az = Math.PI * (.15 + t*.7), el = Math.sin(Math.PI*t) * 1.05 + .15, warm = 1 - Math.sin(Math.PI*t);
  sun.position.set(Math.cos(az)*18, Math.sin(el)*20 + 3, -Math.sin(az)*10 + 8); sun.target.position.set(0, 0, 0);
  sun.color.setHSL(.09, .5 + warm*.4, .92 - warm*.12);
  sun.intensity = opt.night ? .05 : 1.4 + Math.sin(Math.PI*t)*1.6;
  hemi.intensity = opt.night ? .12 : 1.1;
  scene.background = new THREE.Color(opt.night ? 0x1c2130 : 0xf7f4ee);
  ground.material.color.set(opt.night ? 0x2a2e38 : 0xf2eee7);
  lampMaterial.emissiveIntensity = opt.night ? 2 : .3;
  lampG.children.forEach(o => { if (o.isPointLight) o.intensity = opt.night ? 6 : 0; });
  renderer.toneMappingExposure = opt.night ? 1.25 : 1.05;
  envK = opt.night ? .15 : 1; matCache.forEach(m => { if (m.envMap) m.envMapIntensity = m.userData.env*envK; });
  clipMats.forEach(m => { if (m.envMap && m.userData.env) m.envMapIntensity = m.userData.env*envK; });
  const h = Math.floor(opt.hour), m = Math.round((opt.hour - h)*60);
  $('#sunT').textContent = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
}

/* ======================= 相机位姿 / 动画 ======================= */
const ease = t => t < .5 ? 4*t*t*t : 1 - (-2*t + 2)**3/2;
const clamp01 = t => Math.max(0, Math.min(1, t));
const pose = (t, p) => ({t, p});
// 与当前 2D 视口完全重合的正俯视位姿：透视相机在该高度下，地面可视高度 = 2D 视口高度
function planPose(){
  const cx = view.x0 + SW()/2/view.s, cy = view.y0 + SH()/2/view.s, visH = SH()/view.s/1000;
  const dist = visH / 2 / Math.tan(FOV/2*Math.PI/180), t = new THREE.Vector3(wx(cx), 0, wz(cy));
  return pose(t, new THREE.Vector3(t.x, dist, t.z + 1e-4));
}
function isoFrom(P){
  const d = THREE.MathUtils.clamp(P.p.y, 5, 30), dir = new THREE.Vector3(.3, .82, .49).normalize();
  return pose(P.t.clone(), P.t.clone().addScaledVector(dir, d));
}
const isoWhole = () => pose(new THREE.Vector3(0, 0, 0), new THREE.Vector3(5.5, 15.5, 10));
const topWhole = () => pose(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 19, 1e-4));
const curPose = () => pose(orbit.target.clone(), camera.position.clone());
// 以目标点为中心做球坐标插值：镜头沿弧线倾斜环绕，而不是直线穿越
function camTween(A, B, e){
  const t = A.t.clone().lerp(B.t, e);
  const sa = new THREE.Spherical().setFromVector3(A.p.clone().sub(A.t)), sb = new THREE.Spherical().setFromVector3(B.p.clone().sub(B.t));
  let dth = sb.theta - sa.theta; dth = Math.atan2(Math.sin(dth), Math.cos(dth));
  const s = new THREE.Spherical(sa.radius + (sb.radius - sa.radius)*e, sa.phi + (sb.phi - sa.phi)*e, sa.theta + dth*e);
  camera.position.copy(t).add(new THREE.Vector3().setFromSpherical(s)); camera.lookAt(t); orbit.target.copy(t);
}
function setPose(P){ camera.position.copy(P.p); orbit.target.copy(P.t); camera.lookAt(P.t); }
function animate(dur, fn){ return new Promise(res => { anim = {t0:performance.now(), dur, fn, res}; }); }
const wait = ms => new Promise(r => setTimeout(r, ms));
function flyTo(B, dur = 900){ fly = {t0:performance.now(), dur, A:curPose(), B}; }
function flyToRoom(id){
  const r = ROOMS.find(r => r.id === id), xs = r.poly.map(p => p[0]), ys = r.poly.map(p => p[1]);
  const t = new THREE.Vector3(wx((Math.min(...xs)+Math.max(...xs))/2), activeElevM + .6, wz((Math.min(...ys)+Math.max(...ys))/2));
  const size = M(Math.max(Math.max(...xs)-Math.min(...xs), Math.max(...ys)-Math.min(...ys)));
  const dir = camera.position.clone().sub(orbit.target).setY(0); if (dir.lengthSq() < .01) dir.set(.6, 0, .8); dir.normalize();
  const dist = size*1.3 + 2.2;
  flyTo(pose(t, new THREE.Vector3(t.x + dir.x*dist*.7, dist*1.05, t.z + dir.z*dist*.7)));
}

/* ======================= 进入 / 退出 3D ======================= */
async function enter(){
  init(); active = true;
  resizeView();
  sync(true);
  opt.mode = 'orbit'; orbit.enabled = false; showLabels(false); syncWallOcclusionButton();
  const A = planPose(), B = isoFrom(A);
  grow = 0; furnGrow = 0; applyGrow(); setPose(A);
  stage.classList.add('animating');
  startLoop(); renderer.render(scene, camera);
  stage.classList.add('is3d');                       // 交叉淡入：此刻 3D 画面与 2D 平面完全重合
  await wait(420);
  await animate(1700, t => {
    camTween(A, B, ease(clamp01(t/.85)));
    grow = ease(clamp01((t - .1)/.55));
    furnGrow = ease(clamp01((t - .45)/.5));
    applyGrow();
  });
  orbit.enabled = true; showLabels(opt.labels);
  stage.classList.remove('animating');
}
async function exit(){
  wallOcclusion.restore();
  dragWallGuides?.clear();
  architectureGuideKey = '';
  if (opt.mode === 'walk'){
    opt.mode = 'orbit'; stopWalk(); syncModeBtns();
    const dir = new THREE.Vector3(); camera.getWorldDirection(dir); orbit.target.copy(camera.position).addScaledVector(dir, 3).setY(0);
  }
  fly = null; orbit.enabled = false; showLabels(false); stage.classList.add('animating');
  const A = curPose(), B = planPose();
  await animate(1300, t => {
    camTween(A, B, ease(clamp01((t - .1)/.9)));
    furnGrow = 1 - ease(clamp01(t/.45));
    grow = 1 - ease(clamp01((t - .2)/.6));
    applyGrow();
  });
  stage.classList.remove('is3d');                    // 此刻 3D 已压平为正俯视，与 2D 重合后淡出
  await wait(450);
  active = false; cancelAnimationFrame(raf); raf = 0;
  stage.classList.remove('animating');
  grow = furnGrow = 1; applyGrow();
}

/* ======================= 选择 / 拾取 ======================= */
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
function pick(e){
  if (!e) ptr.set(0, 0);
  else { const r = renderer.domElement.getBoundingClientRect(); ptr.set((e.clientX - r.left)/r.width*2 - 1, -(e.clientY - r.top)/r.height*2 + 1); }
  ray.setFromCamera(ptr, camera);
  const hits = ray.intersectObjects([...(opt.furn ? [furnG] : []), archUp, archFloor], true);
  const shell = getLevel().shell;
  const editable = window.desktop && opt.mode === 'orbit' && (shell.edited || shell.template === 'custom');
  let behind;
  for (const h of hits){
    let o = h.object;
    if (window.desktop && !visibleToPlacement(o)) continue;
    const structure = editable && (o.userData.openingId ? {kind:'opening',id:o.userData.openingId}
      : o.userData.mountWall ? {kind:'wall',id:o.userData.mountWall} : null);
    if (window.desktop && wallOcclusion.isFaded(o)){ behind ||= structure; continue; }
    if (structure) return {structure};
    if (o.material === glassMat) continue;
    if (o.userData.door) return {door:o.userData.door, dist:h.distance};
    if (o.userData.room) return behind ? {structure:behind} : {room:o.userData.room};
    while (o && !o.userData.fid && o !== scene) o = o.parent;
    if (o?.userData.fid) return {fid:o.userData.fid, point:h.point};
    return null;                                     // 被墙体挡住
  }
  return behind ? {structure:behind} : null;
}
function placementRay(x,y){
  const r = renderer.domElement.getBoundingClientRect();
  if (x < r.left || x > r.right || y < r.top || y > r.bottom) return false;
  ptr.set((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2);
  ray.setFromCamera(ptr,camera);
  return true;
}

function visibleToPlacement(object){
  for (let o = object; o; o = o.parent) if (!o.visible) return false;
  return true;
}

function furnitureRoot(object){
  for (let o = object; o && o !== furnG; o = o.parent) if (o.userData.fid) return o;
  return null;
}

function placementAt(f,x,y,mode,grabHeight,wallId){
  const invalid = {furniture:null,error:'target'};
  if (!active || anim || opt.mode !== 'orbit' || !placementRay(x,y)) return invalid;
  const ctx = currentPlacements();
  if (mode === 'ceiling'){
    const g = groundAt(x,y);
    if (!g) return invalid;
    const candidate = {...f,cx:g.x,cy:g.y,placement:{kind:'ceiling'}};
    return ceilingFits(candidate,ctx) ? {furniture:candidate} : {furniture:null,error:'fit'};
  }
  const hits = ray.intersectObjects([furnG,archUp,archFloor],true);
  for (const hit of hits){
    const {object,point,face} = hit;
    if (!visibleToPlacement(object)) continue;
    const node = furnitureRoot(object);
    if (node?.userData.fid === f.id || node?.userData.pending) continue;
    // A ceiling seen from above is hidden by the planning camera. Actual walls
    // and glass still stop picking, including doors and window openings.
    if (object.userData.ceiling) continue;
    if (mode === 'surface' && wallOcclusion.isFaded(object)) continue;
    const pt = [point.x*1000+OX,point.z*1000+OY];
    const height = (point.y-activeElevM)*1000;
    if (mode === 'surface' && node){
      const host = ctx.furniture.get(node.userData.fid);
      const top = host && topHeight(host);
      if (top === undefined || !face) return invalid;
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
      const bottom = mode === 'recess' ? f.placement?.bottom ?? 0
        : grabHeight === undefined ? Math.max(0,height-wallItemHeight(f)/2) : height-grabHeight;
      const place = mode === 'recess' ? recessPlacement : wallPlacement;
      const placement = place(f,ctx,wall.id,pt,side>0 ? 1 : -1,bottom);
      if (wallId && placement?.side !== f.placement.side) return invalid;
      return placement ? {furniture:{...f,placement}} : {furniture:null,error:'fit'};
    }
    return invalid;
  }
  return invalid;
}

let placementPreview = null, placementPreviewKey = '';
function showPlacementPreview(f){
  if (!scene) return;
  if (!f){
    if (placementPreview){ invalidateFrame(); scene.remove(placementPreview); clearGroup(placementPreview); placementPreview = null; }
    placementPreviewKey = '';
    return;
  }
  const pose = resolvedPlacement(f,currentPlacements());
  const key = [f.id,f.type,f.w,f.d,f.height,pose.kind].join(':');
  if (key !== placementPreviewKey){
    showPlacementPreview(null);
    placementPreview = buildFurniture({...f,...pose},storeyMetres(),pose);
    tintPlacementPreview(placementPreview);
    scene.add(placementPreview);
    placementPreviewKey = key;
  }
  invalidateFrame();
  placementPreview.position.set(wx(pose.cx),activeElevM+M(pose.base),wz(pose.cy));
  placementPreview.rotation.y = -pose.rot*Math.PI/180;
}

// 屏幕点 → 地面（y = 0）上的户型坐标 mm；s = 该处每 mm 对应的屏幕像素，用于拖放时的幽灵图大小
const ground0 = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function groundAt(x, y){
  if (!active || anim) return null;
  const r = renderer.domElement.getBoundingClientRect(), hit = new THREE.Vector3();
  ptr.set((x - r.left)/r.width*2 - 1, -(y - r.top)/r.height*2 + 1);
  ray.setFromCamera(ptr, camera);
  ground0.constant = -activeElevM;
  if (!ray.ray.intersectPlane(ground0, hit) || hit.distanceTo(camera.position) > 60) return null;
  // 视线先碰到墙体（或飘窗台）时，落点取碰到的位置，而不是穿过墙落到看不见的墙后
  const wall = ray.intersectObjects([archUp, archFloor], true).find(h => h.object.material !== glassMat && h.object.visible &&
    (!window.desktop || !wallOcclusion.isFaded(h.object)));
  if (wall && wall.distance < hit.distanceTo(camera.position) - .01) hit.set(wall.point.x, activeElevM, wall.point.z);
  const px = v => new THREE.Vector2(v.x*r.width/2, v.y*r.height/2), a = px(hit.clone().project(camera));
  const s = Math.max(a.distanceTo(px(hit.clone().add(new THREE.Vector3(1, 0, 0)).project(camera))),
                     a.distanceTo(px(hit.clone().add(new THREE.Vector3(0, 0, 1)).project(camera)))) / 1000;
  return {x:hit.x*1000 + OX, y:hit.z*1000 + OY, s};
}
function updateSel(){
  const key = ui.sel?.kind === 'furn' ? ui.sel.id : '';
  if (key !== selKey){
    invalidateFrame();
    selKey = key;
    if (selHelper){ scene.remove(selHelper); selHelper.dispose(); selHelper = null; }
    const g = key && furnG.children.find(g => g.userData.fid === key);
    if (g){ selHelper = new THREE.BoxHelper(g, 0xb5653a); scene.add(selHelper); }
  }
}

function updateArchitectureGuides(){
  if (!dragWallGuides || furnitureGuidesActive) return;
  const selected = opt.mode === 'orbit' && !anim && !stage.classList.contains('animating') &&
    !placementTool() && !placingLibraryAsset() ? ui.sel : null;
  const key = selected ? `${selected.kind}:${selected.id}:${guideRevision}:${activeElevM}` : '';
  if (key === architectureGuideKey) return;
  architectureGuideKey = key;
  invalidateFrame();
  const guide = selected && selectedArchitectureGuides();
  if (guide) dragWallGuides.show(guide.distances,activeElevM+M(guide.base)+.045,OX,OY,guide.vertical,activeElevM);
  else dragWallGuides.clear();
}

/* ======================= 漫游 ======================= */
// 触屏漫游：左下虚拟摇杆移动，在画面上拖动转向（iPad 不支持鼠标指针锁定）
const HINT_ORBIT = () => COARSE ? tr('单指旋转 · 双指缩放 / 平移 · 点选家具后可拖动摆放 · 点门开关', '1 finger orbits · 2 fingers zoom / pan · select furniture to drag it · tap doors to open')
  : tr('左键旋转 · 右键平移 · 滚轮缩放 · 选中家具后拖动可摆放 · 点击门开关', 'Left-drag orbits · right-drag pans · scroll zooms · select furniture to drag it · click doors to open');
const HINT_TOUCHWALK = () => tr('左下摇杆移动 · 拖动画面转向 · 点门开关', 'Joystick moves · drag to look · tap doors to open');
const HINT_WALK = () => tr('WASD 移动 · 鼠标转向 · Shift 快走 · E 开关门', 'WASD moves · mouse looks · Shift runs · E opens doors');
function syncHint3d(){
  let hint = HINT_ORBIT();
  if (opt.mode === 'walk'){
    hint = touchWalk ? HINT_TOUCHWALK() : HINT_WALK();
    if (walkFullscreen()){
      if (!pointerWalking() && !touchWalk){
        hint = COARSE ? tr('点按画面开始漫游 · Esc 退出全屏', 'Tap the scene to start · Esc exits fullscreen')
          : tr('点击画面启用鼠标转向 · Esc 退出全屏', 'Click the scene for mouse look · Esc exits fullscreen');
      } else hint += tr(' · Esc 退出全屏', ' · Esc exits fullscreen');
    } else if (!touchWalk) hint += tr(' · Esc 暂停', ' · Esc pauses');
  }
  $('#hint3d').textContent = hint;
}
let touchWalk = false;
let nativeGamepads = [], connectedPad = null, heldPadButtons = 0, syncPadButtons = false;
const WALK_PAD_BUTTONS = {interact:1, exit:2, fullscreen:4};
let enteringWalkFullscreen = false;
window.desktop?.onNativeGamepads(pads => { nativeGamepads = pads; });
const joy = {x:0, y:0, id:null}, eul = new THREE.Euler(0, 0, 0, 'YXZ');
const pointerWalking = () => document.pointerLockElement === host;
const walkFullscreen = () => (document.fullscreenElement || document.webkitFullscreenElement) === host;

function syncWalkUI(){
  const walking = opt.mode === 'walk', locked = pointerWalking(), full = walkFullscreen();
  const gamepadMode = walking && !!connectedPad;
  host.classList.toggle('walking', walking);
  $('#walkActions').hidden = !walking;
  $('#walkOverlay').style.display = walking && !locked && !touchWalk && !gamepadMode && !full ? 'flex' : 'none';
  $('#cross').style.display = walking && (locked || gamepadMode) ? 'block' : 'none';
  $('#joy').style.display = walking && touchWalk ? 'block' : 'none';
  $('#hint3d').hidden = gamepadMode;
  $('#walkPadMode').hidden = !gamepadMode;
  if (gamepadMode){
    $('#walkPadModeTitle').textContent = connectedPad.nintendo
      ? tr('Switch 手柄模式', 'Switch Controller Mode') : tr('手柄模式', 'Controller Mode');
    $('#walkPadHint').textContent = connectedPad.nintendo
      ? tr('左摇杆移动 · 右摇杆转向 · ZR 快走 · A 开关门', 'Left stick moves · Right stick looks · ZR runs · A toggles doors')
      : tr('左摇杆移动 · 右摇杆转向 · 右扳机快走 · 下方键开关门', 'Left stick moves · Right stick looks · Right trigger runs · Bottom button toggles doors');
  }
  const fullscreen = $('#walkFullscreen');
  const fullscreenLabel = full ? tr('退出全屏', 'Exit fullscreen') : tr('全屏', 'Fullscreen');
  $('#walkFullscreen span').textContent = fullscreenLabel;
  fullscreen.title = full ? tr('退出全屏（Esc）', 'Exit fullscreen (Esc)') : fullscreenLabel;
  const fullscreenKey = $('#walkFullscreen kbd'), exitKey = $('#walkExit kbd');
  fullscreenKey.hidden = !(gamepadMode && (window.desktop || full));
  fullscreenKey.textContent = connectedPad?.nintendo ? '+' : 'Start';
  exitKey.hidden = !gamepadMode;
  exitKey.textContent = connectedPad?.nintendo ? 'B' : tr('右侧键', 'Right button');
  syncHint3d();
}

function leaveWalkFullscreen(){
  if (!walkFullscreen()) return;
  const leave = document.exitFullscreen || document.webkitExitFullscreen;
  void Promise.resolve(leave?.call(document)).catch(() => {});
}

function toggleWalkFullscreen(){
  if (walkFullscreen()){ leaveWalkFullscreen(); return; }
  if (enteringWalkFullscreen) return;
  const request = host.requestFullscreen || host.webkitRequestFullscreen;
  if (!request){
    toast(tr('当前浏览器不支持漫游全屏', 'Fullscreen walkthrough is unavailable in this browser'), 'error');
    return;
  }
  enteringWalkFullscreen = true;
  void Promise.resolve(request.call(host)).then(() => {
    if (opt.mode !== 'walk') leaveWalkFullscreen();
  }).catch(() => toast(tr('无法进入漫游全屏', 'Could not enter fullscreen walkthrough'), 'error'))
    .finally(() => { enteringWalkFullscreen = false; });
}

function rotateWalkView(yaw, pitch){
  eul.setFromQuaternion(camera.quaternion);
  eul.y += yaw; eul.x = THREE.MathUtils.clamp(eul.x + pitch, -1.35, 1.35);
  camera.quaternion.setFromEuler(eul);
}
function lookBy(dx, dy){ rotateWalkView(dx * .005, dy * .005); }
function startPointerWalk(){
  if (connectedPad) return;
  if (COARSE || !host.requestPointerLock){ startTouchWalk(); return; }
  void Promise.resolve(host.requestPointerLock()).catch(() => {
    if (opt.mode === 'walk') startTouchWalk();
  });
}
function startTouchWalk(){
  if (touchWalk || connectedPad) return;
  touchWalk = true;
  syncWalkUI();
}
function clearWalkKeys(){ for (const key in keys) delete keys[key]; }
function stopTouchWalk(){
  touchWalk = false; joy.x = joy.y = 0; joy.id = null; $('#joy i').style.transform = '';
}
function stopWalk(){
  if (pointerWalking()) walkCtl.unlock();
  leaveWalkFullscreen();
  clearWalkKeys();
  stopTouchWalk();
  connectedPad = null; heldPadButtons = 0; syncPadButtons = false;
  syncWalkUI();
}
function bindJoystick(){
  const el = $('#joy'), knob = $('#joy i'), R = 50;
  const upd = e => {
    const r = el.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width/2), dy = e.clientY - (r.top + r.height/2);
    const L = Math.hypot(dx, dy); if (L > R){ dx *= R/L; dy *= R/L; }
    joy.x = dx/R; joy.y = dy/R; knob.style.transform = `translate(${dx}px,${dy}px)`;
  };
  el.addEventListener('pointerdown', e => { e.preventDefault(); joy.id = e.pointerId; el.setPointerCapture(e.pointerId); upd(e); });
  el.addEventListener('pointermove', e => { if (e.pointerId === joy.id) upd(e); });
  const end = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
function setMode(m){
  if (m !== 'orbit') cancelPlacementTarget();
  if (anim || stage.classList.contains('animating') || opt.mode === m) return;
  if (m === 'walk' && allFloorsOn) setAllFloors(false);
  opt.mode = m;
  if (m !== 'orbit') wallOcclusion.restore();
  syncWallOcclusionButton();
  if (window.desktop) for (const node of furnG.children) if (node.userData.pending) node.visible = m !== 'walk'; syncModeBtns();
  if (m === 'walk'){
    window.select(null);
    if (opt.cut !== FULL_CUT){ opt.cut = FULL_CUT; syncCutBtns(); sync(); }
    orbit.enabled = false; fly = null;
    const level = getLevel();
    if (level.shell.template === 'demo' && !level.shell.edited){
      camera.position.set(wx(4200),1.6,wz(8755)); camera.lookAt(wx(7000),1.5,wz(8755));
    } else {
      const holes = effectiveFloorHoles(getProject(),level.id).map(h => h.rect);
      const { position, target } = walkStart(level,([x,y]) => blocked(wx(x),wz(y)),holes);
      const eye = Math.min(1.6,storeyMetres(level)-.25);
      camera.position.set(wx(position[0]),eye,wz(position[1]));
      camera.lookAt(wx(target[0]),eye-.10,wz(target[1]));
    }
    syncWalkController(findWalkGamepad());
    syncWalkUI();
  } else {
    stopWalk(); orbit.enabled = true;
    orbit.target.set(0, 0, 0); flyTo(isoWhole());
  }
  showLabels(opt.labels && m === 'orbit');
  archUp.traverse(o => { if (o.userData.walkOnly) o.visible = m === 'walk'; });
}
function blocked(x, z, r = .22){
  for (const [x0, z0, x1, z1] of colliders) if (x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r) return true;
  for (const d of doors){
    const a = d.pivot.rotation.y, px = d.pivot.position.x, pz = d.pivot.position.z, ex = px + Math.cos(a)*.9, ez = pz - Math.sin(a)*.9;
    const t = clamp01(((x-px)*(ex-px) + (z-pz)*(ez-pz)) / ((ex-px)**2 + (ez-pz)**2));
    if (Math.hypot(x - (px + t*(ex-px)), z - (pz + t*(ez-pz))) < r*.8) return true;
  }
  return false;
}
function toggleWalkDoor(){
  const h = pick();
  if (h?.door && h.dist < 2.5) h.door.open = !h.door.open;
}

function findWalkGamepad(){
  const pads = nativeGamepads.length ? nativeGamepads : Array.from(navigator.getGamepads?.() ?? [])
    .filter(pad => pad?.connected && pad.mapping === 'standard' && pad.axes.length >= 4).map(browserWalkGamepad);
  return pads.find(pad => pad.id === connectedPad?.id) ?? pads.find(pad => pad.nintendo) ?? pads[0] ?? null;
}
function walkPadButtons(pad){
  if (!pad) return 0;
  return (pad.interact ? WALK_PAD_BUTTONS.interact : 0) |
    (pad.exit ? WALK_PAD_BUTTONS.exit : 0) |
    (pad.fullscreen ? WALK_PAD_BUTTONS.fullscreen : 0);
}
function syncWalkController(pad){
  if (pad?.id === connectedPad?.id) return false;
  connectedPad = pad;
  heldPadButtons = walkPadButtons(pad);
  if (pad){
    clearWalkKeys();
    stopTouchWalk();
    if (pointerWalking()) walkCtl.unlock();
  }
  return true;
}
function readWalkPad(){
  const pad = findWalkGamepad();
  if (syncWalkController(pad)) syncWalkUI();
  if (!pad) return null;
  const buttons = walkPadButtons(pad);
  const pressed = syncPadButtons ? 0 : buttons & ~heldPadButtons;
  heldPadButtons = buttons;
  syncPadButtons = false;
  if (pressed & WALK_PAD_BUTTONS.exit){ setMode('orbit'); return null; }
  if (pressed & WALK_PAD_BUTTONS.interact) toggleWalkDoor();
  if (pressed & WALK_PAD_BUTTONS.fullscreen && (window.desktop || walkFullscreen())) toggleWalkFullscreen();
  return walkGamepad(pad, gamepadSettings);
}

function stepWalk(dt){
  if (!document.hasFocus()){ syncPadButtons = true; return; }
  const pad = readWalkPad();
  if (opt.mode !== 'walk') return;
  if (!pointerWalking() && !touchWalk && !pad && !walkFullscreen()) return;
  if (pad && (pad.yaw || pad.pitch)) rotateWalkView(pad.yaw * 2.4 * dt, pad.pitch * 1.75 * dt);
  const sp = (keys.ShiftLeft || keys.ShiftRight || pad?.run ? 2.6 : 1.4) * dt, fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x), mv = new THREE.Vector3();
  if (keys.KeyW || keys.ArrowUp) mv.add(fwd); if (keys.KeyS || keys.ArrowDown) mv.sub(fwd);
  if (keys.KeyD || keys.ArrowRight) mv.add(right); if (keys.KeyA || keys.ArrowLeft) mv.sub(right);
  if (touchWalk){ mv.addScaledVector(fwd, -joy.y).addScaledVector(right, joy.x); }
  if (pad){ mv.addScaledVector(fwd, pad.forward).addScaledVector(right, pad.strafe); }
  const mag = Math.min(1, mv.length());        // 摇杆推得越远走得越快
  if (mag < .05) return;
  mv.normalize().multiplyScalar(sp * mag);
  const p = camera.position;
  if (!blocked(p.x + mv.x, p.z)) p.x += mv.x;
  if (!blocked(p.x, p.z + mv.z)) p.z += mv.z;
}
addEventListener('keydown', e => {
  if (!active || opt.mode !== 'walk' || connectedPad || e.target.matches?.('input,select,textarea')) return;
  keys[e.code] = true;
  if (e.code === 'KeyE' && !e.repeat) toggleWalkDoor();
});
addEventListener('keyup', e => delete keys[e.code]);
addEventListener('blur', () => { clearWalkKeys(); syncPadButtons = true; });

/* ======================= 工具栏 ======================= */
function syncModeBtns(){ document.querySelectorAll('#modes3d .btn').forEach(b => b.classList.toggle('on', b.dataset.mode === opt.mode)); }
function syncCutBtns(){ document.querySelectorAll('[data-cut]').forEach(b => b.classList.toggle('on', +b.dataset.cut === opt.cut)); }
function syncWallOcclusionButton(){
  const button = $('#wallOcclusionBtn');
  if (!button) return;
  button.textContent = tr('遮挡墙半透明','Fade blocking walls');
  button.title = tr('在鸟瞰斜视中淡化挡住室内视线的墙体','Fade walls that block interior views while orbiting');
  button.disabled = opt.mode !== 'orbit';
  button.classList.toggle('on',opt.wallOcclusion);
  button.setAttribute('aria-pressed',String(opt.wallOcclusion));
}
function syncWalkTexts(){
  const t = COARSE
    ? [tr('点击开始，从入户门进入', 'Tap to start at the front door'), tr('左下摇杆移动 · 在画面上拖动转向', 'Joystick moves · drag on screen to look'),
       tr('点门开关 · 点「退出漫游」回到鸟瞰', 'Tap doors to open · "Exit walk" returns to orbit')]
    : [tr('点击开始，从入户门进入', 'Click to start at the front door'),
       tr('<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> 移动 · 鼠标转向 · <kbd>Shift</kbd> 快走', '<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> move · mouse looks · <kbd>Shift</kbd> runs'),
       tr('<kbd>E</kbd> 开关正前方的门 · <kbd>Esc</kbd> 暂停', '<kbd>E</kbd> opens the door ahead · <kbd>Esc</kbd> pauses')];
  if (window.desktop) t[0] = COARSE ? tr('点按开始漫游','Tap to start walking') : tr('点击开始漫游','Click to start walking');
  t.forEach((h, i) => $('#wo' + (i + 1)).innerHTML = h);
  syncWalkUI();
}
function bindUI(){
  document.querySelectorAll('#modes3d .btn').forEach(b => b.onclick = () => setMode(b.dataset.mode));
  // 触屏设备用摇杆漫游；桌面端锁定鼠标，锁定失败时也退回到摇杆
  $('#walkOverlay').onclick = startPointerWalk;
  document.addEventListener('pointerlockerror', () => { if (active && opt.mode === 'walk') startTouchWalk(); });
  $('#walkFullscreen').onclick = toggleWalkFullscreen;
  $('#walkExit').onclick = () => setMode('orbit');
  let wasWalkFullscreen = false;
  for (const event of ['fullscreenchange', 'webkitfullscreenchange']){
    document.addEventListener(event, () => {
      const fullscreen = walkFullscreen();
      if (wasWalkFullscreen && !fullscreen && pointerWalking()) walkCtl.unlock();
      wasWalkFullscreen = fullscreen;
      resizeView();
      syncWalkUI();
    });
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && walkFullscreen()){
      e.preventDefault();
      leaveWalkFullscreen();
    }
  }, true);
  bindJoystick();
  syncWalkTexts();
  $('#vIso').onclick = () => { if (opt.mode === 'walk') setMode('orbit'); else flyTo(isoWhole()); };
  $('#vTop').onclick = () => { if (opt.mode === 'walk') setMode('orbit'); flyTo(topWhole()); };
  document.querySelectorAll('[data-cut]').forEach(b => b.onclick = () => { if (opt.mode === 'walk') return; opt.cut = +b.dataset.cut; syncCutBtns(); sync(); });
  document.querySelectorAll('#toggles3d .btn[data-t]').forEach(b => b.onclick = () => {
    invalidateFrame();
    const k = b.dataset.t; opt[k] = !opt[k]; b.classList.toggle('on', opt[k]);
    if (k === 'furn'){ furnG.visible = opt.furn; if (!opt.furn && ui.sel?.kind === 'furn') window.select(null); }
    if (k === 'labels') showLabels(opt.labels && opt.mode === 'orbit' && !anim);
    if (k === 'night') applyLight();
  });
  if (window.desktop){
    const button = document.createElement('button');
    button.className = 'btn chip';
    button.id = 'wallOcclusionBtn';
    button.onclick = () => {
      invalidateFrame();
      opt.wallOcclusion = !opt.wallOcclusion;
      if (!opt.wallOcclusion) wallOcclusion.restore();
      syncWallOcclusionButton();
    };
    $('#toggles3d').append(button);
    syncWallOcclusionButton();
  }
  $('#sun').oninput = e => { opt.hour = +e.target.value; applyLight(); };
}

/* ======================= 主循环 ======================= */
const clock = new THREE.Clock();
const renderedPosition = new THREE.Vector3(), renderedRotation = new THREE.Quaternion();
function startLoop(){ if (!raf){ clock.getDelta(); raf = requestAnimationFrame(loop); } }

function advanceDoors(dt){
  let moved = false;
  for (const door of doors){
    const target = door.open ? door.a1 : door.a0;
    if (door.cur === target) continue;
    const delta = target - door.cur;
    door.cur = Math.abs(delta) < .0001 ? target : door.cur + delta * Math.min(1,dt*6);
    door.pivot.rotation.y = door.cur;
    moved = true;
  }
  return moved;
}

function loop(){
  raf = requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), .05), now = performance.now();
  if (anim){ const t = clamp01((now - anim.t0)/anim.dur); anim.fn(t); if (t >= 1){ const r = anim.res; anim = null; r(); } }
  else if (fly){ const t = clamp01((now - fly.t0)/fly.dur); camTween(fly.A, fly.B, ease(t)); if (t >= 1) fly = null; }
  else if (opt.mode === 'orbit') orbit.update();
  else stepWalk(dt);
  if (advanceDoors(dt)) invalidateFrame();
  if (updateWallOcclusion(dt,now)) invalidateFrame();
  updateSel();
  updateArchitectureGuides();
  // Keep polling controls and gamepads, but submit a frame only when the scene changes.
  if (!frameDirty && camera.position.distanceToSquared(renderedPosition) < 1e-12 &&
      1-Math.abs(camera.quaternion.dot(renderedRotation)) < 1e-12) return;
  frameDirty = false;
  renderedPosition.copy(camera.position);
  renderedRotation.copy(camera.quaternion);
  if (selHelper){
    selHelper.visible = furnGrow >= 1;
    if (selHelper.visible) selHelper.update();
  }
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
}

function shot(){
  const name = tr('户型装修方案', 'floor-plan-design') + '-3D.png';
  const markers = window.desktop ? furnG.children.filter(o => o.visible && o.userData.pending) : [];
  const overlays = [placementPreview,selHelper,dragWallGuides?.group].filter(o => window.desktop && o?.visible);
  const hidden = [...markers,...overlays];
  hidden.forEach(o => o.visible = false);
  // The export may hide overlays or run before the next scheduled frame.
  renderer.render(scene,camera);
  renderer.domElement.toBlob(b => { if (b) void download(name, b); },'image/png');
  hidden.forEach(o => o.visible = true);
  invalidateFrame();
}

function relang(){ syncWalkTexts(); syncWallOcclusionButton(); if (inited){ buildLabels(); invalidateFrame(); } }

let assetRefresh = 0;
onExternalModelLoad(ref => {
  if (!active || assetRefresh || !(state.furniture.some(item => item.assetRef === ref) ||
      allFloorsOn && getLevels().some(level => level.plan.furniture.some(item => item.assetRef === ref)))) return;
  assetRefresh = requestAnimationFrame(() => {
    assetRefresh = 0;
    if (active) sync(true);
  });
});

window.View3D = {enter, exit, relang, sync:() => sync(), shot, groundAt, placementAt, showPlacementPreview, flyToRoom:id => active && !anim && flyToRoom(id), walking:() => active && opt.mode === 'walk', setAllFloors, allFloors:() => allFloorsOn};


if (window.desktop && new URLSearchParams(location.search).get('e2e')){
  Object.assign(window.View3D,{
    testCamera(from, to){
      camera.position.set(wx(from[0]),M(from[1])+activeElevM,wz(from[2]));
      orbit.target.set(wx(to[0]),M(to[1])+activeElevM,wz(to[2]));
      camera.lookAt(orbit.target); camera.updateMatrixWorld(); orbit.update();
    },
    testAnimationDone: () => !anim && !fly,
    testWallOcclusion: () => wallOcclusion.values(),
    testOrbitDistance: () => camera.position.distanceTo(orbit.target),
    testFurnitureAlong(from,to){
      const point = ([x,y,z]) => new THREE.Vector3(wx(x),M(y)+activeElevM,wz(z));
      const start = point(from), direction = point(to).sub(start), length = direction.length();
      const testRay = new THREE.Raycaster(start,direction.normalize(),0,length);
      furnG.updateMatrixWorld(true);
      return [...new Set(testRay.intersectObjects(furnG.children,true).map(hit => furnitureRoot(hit.object)?.userData.fid))];
    },
    testWallBetween(from,to){
      const point = ([x,y,z]) => new THREE.Vector3(wx(x),M(y)+activeElevM,wz(z));
      const start = point(from), direction = point(to).sub(start), length = direction.length();
      const testRay = new THREE.Raycaster(start,direction.normalize(),0,length);
      archUp.updateMatrixWorld(true);
      return testRay.intersectObjects(archUp.children,true).some(hit => hit.object.userData.mountWall);
    },
    testProjection(x,y,z){
      const v = new THREE.Vector3(wx(x),M(y)+activeElevM,wz(z)).project(camera);
      const r = renderer.domElement.getBoundingClientRect();
      return {x:r.left+(v.x+1)*r.width/2,y:r.top+(1-v.y)*r.height/2};
    },
    testFurniturePixels(ids){
      const size = 96;
      const target = new THREE.WebGLRenderTarget(size,size);
      const pixels = new Uint8Array(size*size*4);
      const modelScene = new THREE.Scene();
      modelScene.add(hemi.clone());
      const light = new THREE.DirectionalLight(0xfff1dd,2.6);
      light.position.set(3,6,5);
      modelScene.add(light);
      const modelCamera = new THREE.OrthographicCamera();
      const previousTarget = renderer.getRenderTarget();
      const previousAlpha = renderer.getClearAlpha();
      furnG.updateMatrixWorld(true);
      try {
        renderer.setRenderTarget(target);
        renderer.setClearAlpha(0);
        return ids.map(id => {
          const source = furnG.children.find(o => o.userData.fid === id);
          if (!source || !visibleToPlacement(source)) return 0;
          const model = source.clone();
          model.applyMatrix4(furnG.matrixWorld);
          // The awaiting-placement footprint is an editor affordance, not a model.
          model.children.find(o => o.material === pendingMaterial)?.removeFromParent();
          const bounds = new THREE.Box3().setFromObject(model,true);
          if (bounds.isEmpty()) return 0;
          const center = bounds.getCenter(new THREE.Vector3());
          const radius = bounds.getSize(new THREE.Vector3()).length()/2;
          if (!Number.isFinite(radius) || radius <= 0) return 0;
          model.position.sub(center);
          const frame = radius*1.08;
          Object.assign(modelCamera,{left:-frame,right:frame,top:frame,bottom:-frame,near:.01,far:radius*8+1});
          modelCamera.position.set(3,4,5).normalize().multiplyScalar(radius*3+.1);
          modelCamera.lookAt(0,0,0);
          modelCamera.updateProjectionMatrix();
          modelScene.add(model);
          renderer.render(modelScene,modelCamera);
          renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
          model.removeFromParent();
          let coverage = 0;
          for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 24) coverage++;
          return coverage;
        });
      } finally {
        renderer.setRenderTarget(previousTarget);
        renderer.setClearAlpha(previousAlpha);
        target.dispose();
      }
    },
    testFurnitureBounds(id, measureFootprint = false){
      let node;
      for (const root of [furnG,auxG]) root.traverse(o => { if (o.userData.fid === id) node = o; });
      if (!node) return null;
      const bounds = new THREE.Box3().setFromObject(node,measureFootprint);
      const range = {bottom:Math.round(bounds.min.y*1000) || 0, top:Math.round(bounds.max.y*1000)};
      if (!measureFootprint) return range;
      const {x,z} = bounds.getSize(new THREE.Vector3());
      return {...range,width:Math.round(x*1000),depth:Math.round(z*1000)};
    }
  });
}
