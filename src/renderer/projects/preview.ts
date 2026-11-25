import { DEMO_ROOM_DEFS, DEMO_WALL_RECTS } from '../core/data'
import type { ShellDoc } from '../../shared/project'

/** Lightweight, dependency-free plan preview used when a project has no thumbnail yet. */
export function shellPreviewSVG(shell: ShellDoc, width = 640, height = 480): string {
  const b = shell.bounds?.w > 0 ? shell.bounds : { x: -4000, y: -3000, w: 8000, h: 6000 }
  const rooms = shell.rooms.length ? shell.rooms : DEMO_ROOM_DEFS
  const roomSvg = rooms.map((r) =>
    `<polygon points="${r.poly.map((p) => p.join(',')).join(' ')}" fill="#ece4d6" stroke="#e3dccf" stroke-width="8"/>`
  ).join('')
  const wallSvg = shell.template === 'demo'
    ? DEMO_WALL_RECTS.map(([x0, y0, x1, y1]) =>
        `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="#6f675b"/>`).join('')
    : shell.walls.map((w) =>
        `<line x1="${w.a[0]}" y1="${w.a[1]}" x2="${w.b[0]}" y2="${w.b[1]}" stroke="#6f675b" stroke-width="${Math.max(20, w.thickness)}" stroke-linecap="square"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x} ${b.y} ${b.w} ${b.h}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid meet">
    <rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#f7f4ee"/>
    ${roomSvg}${wallSvg}
  </svg>`
}