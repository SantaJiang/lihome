import type { Furniture } from '../core/types'

const DRAWERS = new Set(['nightstand','floornightstand','chest','filecab','deskpedestal','drawerbase','wardrobedrawers','narrowbase','workshopcab','wirebasketunit','fridgefrench','fridgebottom'])
const FRONT_ACCESS = new Set(['washer','washerslim','washercombo','dryer','stacklaundry'])
const TOP_ACCESS = new Set(['washertop','washertwin','chestfreezer'])
const DROP_DOORS = new Set(['dishwasher','dishwasherdrawer','dishwashercounter','oven','steamoven','counteroven','freestandingrange'])
const SINGLE_HINGE = new Set(['fridgesingle','fridgetop','fridgetriple','fridgebottom','minifridge','winecooler','freezerupright'])
const DOUBLE_HINGE = new Set(['fridgeside','fridgecross','fridgefrench','wardrobe','glassdisplay','sinkbase','hobbase'])
const CHAIRS = new Set(['chair','officechair','gamingchair','barstool'])

export function clearanceSVG(f: Furniture): string {
  const {type,w,d} = f
  const front = d/2, half = w/2
  const band = (depth: number, y = front) => `<rect x="${-half}" y="${y}" width="${w}" height="${depth}"/>`
  const sweep = (side: number, radius: number) => {
    const hinge = side*half
    return `<path d="M${hinge} ${front} h${-side*radius} a${radius} ${radius} 0 0 ${side<0?1:0} ${side*radius} ${radius} Z"/>`
  }
  let shape = ''
  if (CHAIRS.has(type)) shape = band(450,-front-450)
  else if (DROP_DOORS.has(type)) shape = band(d*.9)
  else if (TOP_ACCESS.has(type)) shape = band(450)
  else if (FRONT_ACCESS.has(type)) shape = band(600)
  else if (type === 'fridge') shape = w > 850 ? sweep(-1,w/2)+sweep(1,w/2) : sweep(-1,w)+band(d*.8)
  else {
    if (DRAWERS.has(type)) shape = band(d*.8)
    if (SINGLE_HINGE.has(type)) shape += sweep(-1,w)
    if (DOUBLE_HINGE.has(type)) shape += sweep(-1,w/2)+sweep(1,w/2)
  }
  if (!shape) return ''
  return `<g class="furn-clearance" transform="translate(${f.cx} ${f.cy}) rotate(${f.rot})${f.mirrored ? ' scale(-1 1)' : ''}">${shape}</g>`
}
