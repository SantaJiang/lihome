import { PNG } from 'pngjs'
import { writeFileSync } from 'node:fs'

const S = 1024
const png = new PNG({ width: S, height: S })
const px = (x, y, [r, g, b, a = 255]) => {
  if (x < 0 || y < 0 || x >= S || y >= S) return
  const i = (S * y + x) * 4
  png.data[i] = r; png.data[i + 1] = g; png.data[i + 2] = b; png.data[i + 3] = a
}
const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]

function roundRect(x0, y0, w, h, r, color){
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++){
    const dx = Math.max(x0 + r - x, 0, x - (x0 + w - r))
    const dy = Math.max(y0 + r - y, 0, y - (y0 + h - r))
    if (dx * dx + dy * dy <= r * r) px(x, y, color)
  }
}
function line(x0, y0, x1, y1, t, color){
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2
  for (let i = 0; i <= n; i++){
    const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n)
    for (let oy = -t; oy <= t; oy++) for (let ox = -t; ox <= t; ox++) if (ox * ox + oy * oy <= t * t) px(x + ox, y + oy, color)
  }
}

// Transparent canvas + warm rounded paper
roundRect(32, 32, 960, 960, 220, rgb('#f7f4ee'))
roundRect(32, 32, 960, 960, 220, rgb('#f7f4ee'))
// subtle border
for (let k = 0; k < 10; k++) roundRect(32 + k, 32 + k, 960 - 2 * k, 960 - 2 * k, 220 - k, rgb('#e3dccf'))

const ink = rgb('#b5653a')
const muted = rgb('#d9cbb8')
// floor-plan grid
for (let i = 0; i <= 4; i++){
  line(180, 280 + i * 120, 700, 280 + i * 120, 3, muted)
  line(180 + i * 130, 280, 180 + i * 130, 760, 3, muted)
}
// plan walls
line(160, 250, 720, 250, 18, ink)
line(160, 250, 160, 780, 18, ink)
line(160, 780, 720, 780, 18, ink)
line(720, 250, 720, 560, 18, ink)
line(420, 250, 420, 520, 14, ink)
line(420, 520, 720, 520, 14, ink)
line(420, 640, 720, 640, 14, ink)
line(560, 520, 560, 780, 14, ink)
// door gaps
for (let y = 600; y < 680; y++) line(160, y, 190, y, 16, rgb('#f7f4ee'))
for (let x = 260; x < 360; x++) line(x, 780, x, 750, 16, rgb('#f7f4ee'))

// 3D cube (teal)
const teal = rgb('#2f5d62'), tealLight = rgb('#5f8a8d'), tealDark = rgb('#24484c')
const A = [700, 560], B = [880, 640], C = [700, 720], D = [520, 640]
const up = 210
const A2 = [A[0], A[1] - up], B2 = [B[0], B[1] - up], C2 = [C[0], C[1] - up], D2 = [D[0], D[1] - up]
// top
for (let i = 0; i <= 220; i += 2){
  const t = i / 220
  const left = [A2[0] + (D2[0] - A2[0]) * t, A2[1] + (D2[1] - A2[1]) * t]
  const right = [B2[0] + (C2[0] - B2[0]) * t, B2[1] + (C2[1] - B2[1]) * t]
  line(Math.round(left[0]), Math.round(left[1]), Math.round(right[0]), Math.round(right[1]), 1, tealLight)
}
// right face
for (let i = 0; i <= 220; i += 2){
  const t = i / 220
  line(Math.round(B2[0] + (C2[0] - B2[0]) * t), Math.round(B2[1] + (C2[1] - B2[1]) * t), Math.round(B[0] + (C[0] - B[0]) * t), Math.round(B[1] + (C[1] - B[1]) * t), 1, teal)
}
// left face
for (let i = 0; i <= 220; i += 2){
  const t = i / 220
  const p0 = [D2[0] + (C2[0] - D2[0]) * t, D2[1] + (C2[1] - D2[1]) * t]
  const p1 = [D[0] + (C[0] - D[0]) * t, D[1] + (C[1] - D[1]) * t]
  line(Math.round(p0[0]), Math.round(p0[1]), Math.round(p1[0]), Math.round(p1[1]), 1, tealDark)
}
// cube edges
for (const [a, b] of [[A2, B2], [B2, C2], [C2, D2], [D2, A2], [A2, A], [B2, B], [C2, C], [D2, D], [A, B], [B, C], [C, D], [D, A]]) line(a[0], a[1], b[0], b[1], 6, rgb('#1c3437'))
// accent dot
for (let y = -22; y <= 22; y++) for (let x = -22; x <= 22; x++) if (x * x + y * y <= 22 * 22) px(860 + x, 120 + y, rgb('#b5653a'))

writeFileSync('build/icon.png', PNG.sync.write(png))
console.log('wrote build/icon.png')
