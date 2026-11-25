export const PX_MM = 25.4 / 96 // 1 CSS px = 0.2646 mm
export const COARSE = matchMedia('(pointer:coarse)').matches // iPad / 手机等触屏为主的设备
export const TAP = COARSE ? 9 : 4 // 手指按下后移动超过该像素才算拖动
export const narrow = () => matchMedia('(max-width:1100px)').matches

export const DEMO_BOUNDS = { x: -1850, y: -1750, w: 15600, h: 14100 }
export const DEMO_ORIGIN: [number, number] = [6000, 5300]

/** Live 2D viewport bounds; swapped when the active level changes. */
export let BOUNDS = { ...DEMO_BOUNDS }
export function setBounds(b: { x: number; y: number; w: number; h: number }){
  BOUNDS = { x: b.x, y: b.y, w: b.w, h: b.h }
}

/** Live 3D world origin (mm); project-wide so floors stay aligned. */
export let WORLD_ORIGIN: [number, number] = [...DEMO_ORIGIN]
export function setWorldOrigin(x: number, y: number){
  WORLD_ORIGIN = [x, y]
}