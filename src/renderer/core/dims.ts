import type { ShellDoc } from '../../shared/project'
import { tr } from './i18n'
import { arcInfo, normalAt, pointAt, sampleWallPoints, tangentAt, wallLength } from './wall-geometry'

/** Dimension layer for custom/edited shells: overall extents + per-wall length/radius. */
export function autoDims(shell: ShellDoc): string {
  if (!shell.walls.length) return ''
  const pts: [number, number][] = []
  for (const w of shell.walls) for (const p of sampleWallPoints(w, 60)) pts.push(p)
  if (!pts.length) return ''
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const DC = '#7d7160'
  const LS = `stroke="${DC}" stroke-width="1" vector-effect="non-scaling-stroke"`
  const TK = `stroke="${DC}" stroke-width="2" vector-effect="non-scaling-stroke"`
  const txt = (x: number, y: number, v: number | string, rot = 0, extra = '') =>
    `<text x="${x}" y="${y}" font-size="180" text-anchor="middle" fill="${DC}" ${rot ? `transform="rotate(${rot} ${x} ${y})"` : ''} ${extra}>${v}</text>`
  let s = ''
  // overall width (top) and height (left)
  const wy = y0 - 700, hx = x0 - 700
  s += `<line x1="${x0}" y1="${wy}" x2="${x1}" y2="${wy}" ${LS}/>`
  ;[x0, x1].forEach((x) => { s += `<line x1="${x}" y1="${wy - 170}" x2="${x}" y2="${wy + 170}" ${LS}/><line x1="${x - 80}" y1="${wy + 80}" x2="${x + 80}" y2="${wy - 80}" ${TK}/>` })
  s += txt((x0 + x1) / 2, wy - 70, Math.round(x1 - x0))
  s += `<line x1="${hx}" y1="${y0}" x2="${hx}" y2="${y1}" ${LS}/>`
  ;[y0, y1].forEach((y) => { s += `<line x1="${hx - 170}" y1="${y}" x2="${hx + 170}" y2="${y}" ${LS}/><line x1="${hx - 80}" y1="${y + 80}" x2="${hx + 80}" y2="${y - 80}" ${TK}/>` })
  s += txt(hx - 70, (y0 + y1) / 2, Math.round(y1 - y0), -90)
  // per-wall lengths
  for (const w of shell.walls.slice(0, 80)){
    const len = wallLength(w)
    if (len < 150) continue
    const p = pointAt(w, .5), n = normalAt(w, .5), t = tangentAt(w, .5)
    const off = 230
    let ang = Math.atan2(t[1], t[0]) * 180 / Math.PI
    if (ang > 90 || ang < -90) ang += 180
    const label = Math.round(len)
    const arc = arcInfo(w)
    const chord = Math.round(Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]))
    const extra = `class="dim-edit" data-dim-wall="${w.id}" data-dim-chord="${chord}"`
    const value = `<title>${tr('点击修改墙长','Click to edit wall length')}</title>${arc ? `${label} R${Math.round(arc.r)}` : label}`
    s += txt(p[0] + n[0] * off, p[1] + n[1] * off, value, ang, extra)
  }
  return s
}