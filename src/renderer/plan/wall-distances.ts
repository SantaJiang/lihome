import { wallAxisLabel, type WallDistance } from '../core/wall-distances'

export function wallDistancesSVG(distances: WallDistance[], k: number): string {
  const tick = 4 * k
  return distances.map(({from: [x1,y1], to: [x2,y2], distance, axis, direction}) => {
    const dx = axis ? tick : 0, dy = axis ? 0 : tick
    return `<g class="wall-distance" data-direction="${direction}" data-axis="${wallAxisLabel[direction]}" pointer-events="none">
      <path d="M${x1} ${y1}L${x2} ${y2} M${x1-dx} ${y1-dy}l${2*dx} ${2*dy} M${x2-dx} ${y2-dy}l${2*dx} ${2*dy}"
        fill="none" stroke="#27636b" stroke-width="1.25" vector-effect="non-scaling-stroke"/>
      <text x="${(x1+x2)/2 + (axis ? 8*k : 0)}" y="${(y1+y2)/2 + (axis ? 4*k : -7*k)}"
        text-anchor="${axis ? 'start' : 'middle'}" font-size="${12*k}" font-weight="600" fill="#27636b"
        stroke="#fff" stroke-width="${3*k}" paint-order="stroke">${wallAxisLabel[direction]} ${Math.round(distance)} mm</text>
    </g>`
  }).join('')
}
