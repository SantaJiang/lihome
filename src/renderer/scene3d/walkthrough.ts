import * as THREE from 'three'
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js'
import type { WalkGamepadState } from '../../shared/types'
import { COARSE } from '../core/env'
import { gamepadSettings } from '../core/gamepad-settings'
import { tr } from '../core/i18n'
import { $ } from '../plan/dom'
import { browserWalkGamepad, walkGamepad } from './walk-gamepad'

interface WalkthroughHooks {
  active(): boolean
  walking(): boolean
  camera(): THREE.PerspectiveCamera
  blocked(x: number, z: number): boolean
  toggleDoor(): void
  exit(): void
  resize(): void
  toast(message: string, kind: 'error'): void
}

const WALK_PAD_BUTTONS = {interact:1, exit:2, fullscreen:4}
let nativeGamepads: WalkGamepadState[] = []
window.desktop?.onNativeGamepads(pads => { nativeGamepads = pads })

const HINT_ORBIT = () => COARSE ? tr('单指旋转 · 双指缩放 / 平移 · 点选家具后可拖动摆放 · 点门开关', '1 finger orbits · 2 fingers zoom / pan · select furniture to drag it · tap doors to open')
  : tr('左键旋转 · 右键平移 · 滚轮缩放 · 选中家具后拖动可摆放 · 点击门开关', 'Left-drag orbits · right-drag pans · scroll zooms · select furniture to drag it · click doors to open');
const HINT_TOUCHWALK = () => tr('左下摇杆移动 · 拖动画面转向 · 点门开关', 'Joystick moves · drag to look · tap doors to open');
const HINT_WALK = () => tr('WASD 移动 · 鼠标转向 · Shift 快走 · E 开关门', 'WASD moves · mouse looks · Shift runs · E opens doors');
export class Walkthrough {
  private controls?: PointerLockControls
  private connectedPad: WalkGamepadState | null = null
  private heldPadButtons = 0
  private syncPadButtons = false
  private enteringWalkFullscreen = false
  private joy = {x:0, y:0, id:null as number | null}
  private eul = new THREE.Euler(0,0,0,'YXZ')
  private forward = new THREE.Vector3()
  private keys: Record<string, boolean> = {}
  touchWalk = false

  constructor(private readonly host: HTMLElement, private readonly hooks: WalkthroughHooks) {}

  private pointerWalking() { return document.pointerLockElement === this.host }
  private fullscreen() { return (document.fullscreenElement || document.webkitFullscreenElement) === this.host }
  get awaitingStart() { return !this.controls?.isLocked && !this.touchWalk && !this.connectedPad }

  enter() {
    this.syncWalkController(this.findWalkGamepad())
    this.syncWalkUI()
  }

  bind(){
    this.controls = new PointerLockControls(this.hooks.camera(),this.host);
    this.controls!.addEventListener('lock', () => {
      if (!this.hooks.walking()) this.controls!.unlock();
      this.syncWalkUI();
    });
    this.controls!.addEventListener('unlock', () => {
      this.clearWalkKeys();
      if (this.hooks.walking() && !this.connectedPad) this.leaveWalkFullscreen();
      this.syncWalkUI();
    });
    // 触屏设备用摇杆漫游；桌面端锁定鼠标，锁定失败时也退回到摇杆
    $('#walkOverlay').onclick = () => this.startPointerWalk();
    document.addEventListener('pointerlockerror', () => { if (this.hooks.active() && this.hooks.walking()) this.startTouchWalk(); });
    $('#walkFullscreen').onclick = () => this.toggleWalkFullscreen();
    $('#walkExit').onclick = () => this.hooks.exit();
    let wasWalkFullscreen = false;
    for (const event of ['fullscreenchange', 'webkitfullscreenchange']){
      document.addEventListener(event, () => {
        const fullscreen = this.fullscreen();
        if (wasWalkFullscreen && !fullscreen && this.pointerWalking()) this.controls!.unlock();
        wasWalkFullscreen = fullscreen;
        this.hooks.resize();
        this.syncWalkUI();
      });
    }
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && this.fullscreen()){
        e.preventDefault();
        this.leaveWalkFullscreen();
      }
    }, true);
    this.bindJoystick();
    this.syncWalkTexts();
    addEventListener('keydown', e => {
      if (!this.hooks.active() || !this.hooks.walking() || this.connectedPad || e.target instanceof Element && e.target.matches('input,select,textarea')) return;
      this.keys[e.code] = true;
      if (e.code === 'KeyE' && !e.repeat) this.hooks.toggleDoor();
    });
    addEventListener('keyup', e => delete this.keys[e.code]);
    addEventListener('blur', () => { this.clearWalkKeys(); this.syncPadButtons = true; });
  }

  private syncHint3d(){
    let hint = HINT_ORBIT();
    if (this.hooks.walking()){
      hint = this.touchWalk ? HINT_TOUCHWALK() : HINT_WALK();
      if (this.fullscreen()){
        if (!this.pointerWalking() && !this.touchWalk){
          hint = COARSE ? tr('点按画面开始漫游 · Esc 退出全屏', 'Tap the scene to start · Esc exits fullscreen')
            : tr('点击画面启用鼠标转向 · Esc 退出全屏', 'Click the scene for mouse look · Esc exits fullscreen');
        } else hint += tr(' · Esc 退出全屏', ' · Esc exits fullscreen');
      } else if (!this.touchWalk) hint += tr(' · Esc 暂停', ' · Esc pauses');
    }
    $('#hint3d').textContent = hint;
  }
  private syncWalkUI(){
    const walking = this.hooks.walking(), locked = this.pointerWalking(), full = this.fullscreen();
    const gamepadMode = walking && !!this.connectedPad;
    this.host.classList.toggle('walking', walking);
    $('#walkActions').hidden = !walking;
    $('#walkOverlay').style.display = walking && !locked && !this.touchWalk && !gamepadMode && !full ? 'flex' : 'none';
    $('#cross').style.display = walking && (locked || gamepadMode) ? 'block' : 'none';
    $('#joy').style.display = walking && this.touchWalk ? 'block' : 'none';
    $('#hint3d').hidden = gamepadMode;
    $('#walkPadMode').hidden = !gamepadMode;
    if (gamepadMode){
      $('#walkPadModeTitle').textContent = this.connectedPad?.nintendo
        ? tr('Switch 手柄模式', 'Switch Controller Mode') : tr('手柄模式', 'Controller Mode');
      $('#walkPadHint').textContent = this.connectedPad?.nintendo
        ? tr('左摇杆移动 · 右摇杆转向 · ZR 快走 · A 开关门', 'Left stick moves · Right stick looks · ZR runs · A toggles doors')
        : tr('左摇杆移动 · 右摇杆转向 · 右扳机快走 · 下方键开关门', 'Left stick moves · Right stick looks · Right trigger runs · Bottom button toggles doors');
    }
    const fullscreen = $('#walkFullscreen');
    const fullscreenLabel = full ? tr('退出全屏', 'Exit fullscreen') : tr('全屏', 'Fullscreen');
    $('#walkFullscreen span').textContent = fullscreenLabel;
    fullscreen.title = full ? tr('退出全屏（Esc）', 'Exit fullscreen (Esc)') : fullscreenLabel;
    const fullscreenKey = $('#walkFullscreen kbd'), exitKey = $('#walkExit kbd');
    fullscreenKey.hidden = !(gamepadMode && (window.desktop || full));
    fullscreenKey.textContent = this.connectedPad?.nintendo ? '+' : 'Start';
    exitKey.hidden = !gamepadMode;
    exitKey.textContent = this.connectedPad?.nintendo ? 'B' : tr('右侧键', 'Right button');
    this.syncHint3d();
  }

  private leaveWalkFullscreen(){
    if (!this.fullscreen()) return;
    const leave = document.exitFullscreen || document.webkitExitFullscreen;
    void Promise.resolve(leave?.call(document)).catch(() => {});
  }

  private toggleWalkFullscreen(){
    if (this.fullscreen()){ this.leaveWalkFullscreen(); return; }
    if (this.enteringWalkFullscreen) return;
    const request = this.host.requestFullscreen || this.host.webkitRequestFullscreen;
    if (!request){
      this.hooks.toast(tr('当前浏览器不支持漫游全屏', 'Fullscreen walkthrough is unavailable in this browser'), 'error');
      return;
    }
    this.enteringWalkFullscreen = true;
    void Promise.resolve(request.call(this.host)).then(() => {
      if (!this.hooks.walking()) this.leaveWalkFullscreen();
    }).catch(() => this.hooks.toast(tr('无法进入漫游全屏', 'Could not enter fullscreen walkthrough'), 'error'))
      .finally(() => { this.enteringWalkFullscreen = false; });
  }

  private rotateWalkView(yaw: number, pitch: number){
    this.eul.setFromQuaternion(this.hooks.camera().quaternion);
    this.eul.y += yaw; this.eul.x = THREE.MathUtils.clamp(this.eul.x + pitch, -1.35, 1.35);
    this.hooks.camera().quaternion.setFromEuler(this.eul);
  }
  lookBy(dx: number, dy: number){ this.rotateWalkView(dx * .005, dy * .005); }
  startPointerWalk(){
    if (this.connectedPad) return;
    if (COARSE || !this.host.requestPointerLock){ this.startTouchWalk(); return; }
    void Promise.resolve(this.host.requestPointerLock()).catch(() => {
      if (this.hooks.walking()) this.startTouchWalk();
    });
  }
  private startTouchWalk(){
    if (this.touchWalk || this.connectedPad) return;
    this.touchWalk = true;
    this.syncWalkUI();
  }
  private clearWalkKeys(){ for (const key in this.keys) delete this.keys[key]; }
  private stopTouchWalk(){
    this.touchWalk = false; this.joy.x = this.joy.y = 0; this.joy.id = null; $('#joy i').style.transform = '';
  }
  stopWalk(){
    if (this.pointerWalking()) this.controls!.unlock();
    this.leaveWalkFullscreen();
    this.clearWalkKeys();
    this.stopTouchWalk();
    this.connectedPad = null; this.heldPadButtons = 0; this.syncPadButtons = false;
    this.syncWalkUI();
  }
  private bindJoystick(){
    const el = $('#joy'), knob = $('#joy i'), R = 50;
    const upd = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width/2), dy = e.clientY - (r.top + r.height/2);
      const L = Math.hypot(dx, dy); if (L > R){ dx *= R/L; dy *= R/L; }
      this.joy.x = dx/R; this.joy.y = dy/R; knob.style.transform = `translate(${dx}px,${dy}px)`;
    };
    el.addEventListener('pointerdown', e => { e.preventDefault(); this.joy.id = e.pointerId; el.setPointerCapture(e.pointerId); upd(e); });
    el.addEventListener('pointermove', e => { if (e.pointerId === this.joy.id) upd(e); });
    const end = (e: PointerEvent) => { if (e.pointerId !== this.joy.id) return; this.joy.id = null; this.joy.x = this.joy.y = 0; knob.style.transform = ''; };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  private findWalkGamepad(){
    const pads = nativeGamepads.length ? nativeGamepads : Array.from(navigator.getGamepads?.() ?? [])
      .filter((pad): pad is Gamepad => pad !== null && pad.connected && pad.mapping === 'standard' && pad.axes.length >= 4).map(browserWalkGamepad);
    return pads.find(pad => pad.id === this.connectedPad?.id) ?? pads.find(pad => pad.nintendo) ?? pads[0] ?? null;
  }
  private walkPadButtons(pad: WalkGamepadState | null){
    if (!pad) return 0;
    return (pad.interact ? WALK_PAD_BUTTONS.interact : 0) |
      (pad.exit ? WALK_PAD_BUTTONS.exit : 0) |
      (pad.fullscreen ? WALK_PAD_BUTTONS.fullscreen : 0);
  }
  private syncWalkController(pad: WalkGamepadState | null){
    if (pad?.id === this.connectedPad?.id) return false;
    this.connectedPad = pad;
    this.heldPadButtons = this.walkPadButtons(pad);
    if (pad){
      this.clearWalkKeys();
      this.stopTouchWalk();
      if (this.pointerWalking()) this.controls!.unlock();
    }
    return true;
  }
  private readWalkPad(){
    const pad = this.findWalkGamepad();
    if (this.syncWalkController(pad)) this.syncWalkUI();
    if (!pad) return null;
    const buttons = this.walkPadButtons(pad);
    const pressed = this.syncPadButtons ? 0 : buttons & ~this.heldPadButtons;
    this.heldPadButtons = buttons;
    this.syncPadButtons = false;
    if (pressed & WALK_PAD_BUTTONS.exit){ this.hooks.exit(); return null; }
    if (pressed & WALK_PAD_BUTTONS.interact) this.hooks.toggleDoor();
    if (pressed & WALK_PAD_BUTTONS.fullscreen && (window.desktop || this.fullscreen())) this.toggleWalkFullscreen();
    return walkGamepad(pad, gamepadSettings);
  }

  stepWalk(dt: number){
    if (!document.hasFocus()){ this.syncPadButtons = true; return; }
    const pad = this.readWalkPad();
    if (!this.hooks.walking()) return;
    if (!this.pointerWalking() && !this.touchWalk && !pad && !this.fullscreen()) return;
    if (pad && (pad.yaw || pad.pitch)) this.rotateWalkView(pad.yaw * 2.4 * dt, pad.pitch * 1.75 * dt);
    const forward = Number(!!(this.keys.KeyW || this.keys.ArrowUp)) - Number(!!(this.keys.KeyS || this.keys.ArrowDown)) +
      (this.touchWalk ? -this.joy.y : 0) + (pad?.forward ?? 0);
    const strafe = Number(!!(this.keys.KeyD || this.keys.ArrowRight)) - Number(!!(this.keys.KeyA || this.keys.ArrowLeft)) +
      (this.touchWalk ? this.joy.x : 0) + (pad?.strafe ?? 0);
    const magnitude = Math.hypot(forward,strafe);
    if (magnitude < .05) return;
    const camera = this.hooks.camera();
    const direction = camera.getWorldDirection(this.forward);
    direction.y = 0;
    direction.normalize();
    const step = (this.keys.ShiftLeft || this.keys.ShiftRight || pad?.run ? 2.6 : 1.4) * dt / Math.max(1,magnitude);
    const dx = (direction.x*forward - direction.z*strafe) * step;
    const dz = (direction.z*forward + direction.x*strafe) * step;
    const p = camera.position;
    if (!this.hooks.blocked(p.x + dx, p.z)) p.x += dx;
    if (!this.hooks.blocked(p.x, p.z + dz)) p.z += dz;
  }
  syncWalkTexts(){
    const t = COARSE
      ? [tr('点击开始，从入户门进入', 'Tap to start at the front door'), tr('左下摇杆移动 · 在画面上拖动转向', 'Joystick moves · drag on screen to look'),
         tr('点门开关 · 点「退出漫游」回到鸟瞰', 'Tap doors to open · "Exit walk" returns to orbit')]
      : [tr('点击开始，从入户门进入', 'Click to start at the front door'),
         tr('<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> 移动 · 鼠标转向 · <kbd>Shift</kbd> 快走', '<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> move · mouse looks · <kbd>Shift</kbd> runs'),
         tr('<kbd>E</kbd> 开关正前方的门 · <kbd>Esc</kbd> 暂停', '<kbd>E</kbd> opens the door ahead · <kbd>Esc</kbd> pauses')];
    if (window.desktop) t[0] = COARSE ? tr('点按开始漫游','Tap to start walking') : tr('点击开始漫游','Click to start walking');
    t.forEach((h, i) => $('#wo' + (i + 1)).innerHTML = h);
    this.syncWalkUI();
  }
}
