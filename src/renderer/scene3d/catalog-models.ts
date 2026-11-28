import * as THREE from 'three'
import { cabinetLayouts, modelHeights, storageLayouts } from '../core/catalog'
import type { Furniture } from '../core/types'

type MaterialFor = (color: string, options?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial
type Point = [number, number, number]

/** Coordinates are fractions of the footprint and height. The front is +Z. */
function modelKit(f: Furniture, height: number, material: MaterialFor) {
  const group = new THREE.Group()
  const w = f.w / 1000
  const d = f.d / 1000
  const c = f.color || '#ddd'
  const contrast = (factor: number) => '#' + new THREE.Color(c).multiplyScalar(factor).getHexString()
  const dark = contrast(.54)
  const light = contrast(1.24)
  const metal = '#4f5759'
  const glass = material('#afd1d8', { opacity: .36, transparent: true, depthWrite: false, roughness: .22 })
  const point = ([x, y, z]: Point) => new THREE.Vector3(x * w, y * height, z * d)
  function mesh(geometry: THREE.BufferGeometry, color: string | THREE.Material, at: Point) {
    const mesh = new THREE.Mesh(geometry, typeof color === 'string' ? material(color) : color)
    mesh.position.copy(point(at))
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  function box(a: number, b: number, t: number, x = 0, y = 0, z = 0, color: string | THREE.Material = c) {
    return mesh(new THREE.BoxGeometry(a * w, b * height, t * d), color, [x, y + b / 2, z])
  }
  function cylinder(a: number, b: number, x: number, y: number, z: number, color = c, base = a, segments = 24) {
    return mesh(new THREE.CylinderGeometry(a, base, b * height, segments), color, [x, y + b / 2, z])
  }
  function rod(start: Point, end: Point, radius = .012, color = metal) {
    const a = point(start), b = point(end)
    const meshRod = mesh(new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 8), color, [0, 0, 0])
    meshRod.position.copy(a).lerp(b, .5)
    meshRod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize())
  }
  function sphere(a: number, b: number, t: number, x: number, y: number, z: number, color = c) {
    const o = mesh(new THREE.SphereGeometry(1, 20, 12), color, [x, y, z])
    o.scale.set(a * w, b * height, t * d)
    return o
  }
  function profile(outline: [number, number][], depth: number, y: number, z: number, color: string) {
    const shape = new THREE.Shape(outline.map(([x, h]) => new THREE.Vector2(x * w, h * height)))
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: depth * d, bevelEnabled: false })
    return mesh(geometry, color, [0, y, z])
  }
  function legs(y: number, color = metal) {
    for (const x of [-.41, .41]) for (const z of [-.38, .38]) box(.055, y, .07, x, 0, z, color)
  }
  function wheels(y = .065) {
    for (const x of [-.36, .36]) for (const z of [-.33, .33]) sphere(.065, y / 2, .07, x, y / 2, z, metal)
  }
  function carcass(from = .04, to = 1, back = true) {
    const t = Math.min(.035, .027 / height)
    box(1, t, 1, 0, from)
    box(1, t, 1, 0, to - t)
    for (const x of [-.48, .48]) box(.04, to - from, 1, x, from)
    if (back) box(.92, to - from - t * 2, .045, 0, from + t, -.472, dark)
  }
  function shelves(levels: number[], color = light, width = .92, x = 0, depth = .9) {
    for (const y of levels) box(width, Math.min(.035, .028 / height), depth, x, y, -.025, color)
  }
  function panels(cols: number, rows: number, bottom: number, top: number, drawers = false, color = light, x = 0, width = .94) {
    const pw = width / cols, ph = (top - bottom) / rows
    for (let col = 0; col < cols; col++) for (let row = 0; row < rows; row++){
      const px = x - width / 2 + (col + .5) * pw, py = bottom + row * ph
      box(pw - .012, ph - .008, .055, px, py, .47, color)
      const hx = drawers ? px : px + (col % 2 === 0 ? 1 : -1) * pw * .3, hy = py + .52 * ph
      box(drawers ? pw * .34 : .022, drawers ? .011 : ph * .23, .04, hx, hy, .5, metal)
    }
  }
  function tray(a: number, t: number, b: number, x: number, y: number, z: number, color: string | THREE.Material = c, front = 1) {
    box(a, b * .13, t, x, y, z, color)
    for (const side of [-1, 1]) box(a * .045, b, t, x + side * a * .477, y, z, color)
    box(a, b, t * .05, x, y, z - t * .475, color)
    box(a, b * front, t * .05, x, y, z + t * .475, color)
  }
  function frame(bottom = 0, color = metal) {
    for (const x of [-.46, .46]) for (const z of [-.44, .44]) box(.045, 1 - bottom, .055, x, bottom, z, color)
  }
  function shoe(x: number, y: number, z: number, color: string) {
    box(.115, .025, .54, x, y, z, dark)
    sphere(.058, .043, .25, x, y + .05, z + .018, color)
    sphere(.056, .057, .13, x, y + .054, z - .13, color)
  }
  function clothes(x: number, y: number, length: number, color: string) {
    rod([x, y, 0], [x, y - .07, 0], .004)
    profile([[-.055,.0],[.055,.0],[.045,-length],[-.045,-length]], .57, y - .08, -.285, color)
  }
  return { group, w, d, height, c, dark, light, metal, glass, mesh, box, cylinder, rod, sphere, profile,
    legs, wheels, carcass, shelves, panels, tray, frame, shoe, clothes }
}

type Kit = ReturnType<typeof modelKit>

function storageModel(layout: string, k: Kit) {
  const { group, w, d, height, c, dark, light, metal, glass, mesh, box, cylinder, rod, sphere,
    legs, wheels, carcass, shelves, panels, tray, frame, shoe, clothes } = k
  switch (layout) {
    case 'sliding':
      carcass()
      for (const side of [-1, 1]){
        box(.51, .92, .045, side * .23, .045, side === 1 ? .475 : .43, side === 1 ? light : c)
        box(.015, .91, .03, side * .44, .055, side === 1 ? .5 : .456, metal)
      }
      break
    case 'corner':
      box(1, 1, .44, 0, 0, -.28)
      box(.36, 1, .56, -.32, 0, .22)
      box(.64, .97, .032, .18, .02, -.047, light)
      box(.35, .97, .027, -.321, .02, .486, light)
      box(.027, .97, .54, -.13, .02, .214, dark)
      box(.016, .24, .025, -.08, .4, -.02, metal)
      box(.016, .24, .025, -.19, .4, .498, metal)
      break
    case 'hanging':
    case 'hall':
    case 'broom': {
      carcass(.04, 1)
      const hall = layout === 'hall', broom = layout === 'broom'
      box(.025, .91, .93, .22, .065, -.02)
      shelves(hall ? [.22, .9] : [.12, .88], light, .68, -.12)
      shelves([.26, .47, .68], light, .25, .35)
      if (hall){
        box(.70, .06, .95, -.125, .22, .02, dark)
        for (const x of [-.38, -.15, .08]) {
          rod([x, .75, -.4], [x, .75, -.18], .012)
          rod([x, .75, -.18], [x, .79, -.18], .012)
        }
      } else if (broom){
        panels(1, 1, .06, .98, false, light, .36, .24)
        rod([-.18, .15, -.04], [-.08, .85, -.04], .013, '#967859')
        box(.23, .055, .30, -.19, .11, -.04, '#676c60')
        rod([.04, .15, .23], [.08, .77, .23], .009, metal)
      } else {
        rod([-.45, .81, 0], [.2, .81, 0], .015)
        for (const [i, color] of ['#719095', '#a07f70', '#e0d4be', '#87937a'].entries()) clothes(-.36 + i * .15, .81, .35 + i * .035, color)
      }
      break
    }
    case 'tilt':
      carcass(.065)
      legs(.075)
      for (const x of [-.234, .234]) for (const y of [.09, .535]){
        box(.451, .40, .09, x, y, .435, light)
        box(.16, .020, .055, x, y + .33, .49, metal)
        box(.41, .023, .04, x, y + .04, .484, dark)
      }
      break
    case 'shoe':
      frame(0, dark)
      for (const y of [.10, .42, .74]){
        for (const z of [-.36, -.12, .12, .36]) box(.97, .035, .16, 0, y, z)
        for (const [i, color] of ['#8b644f', '#8a8e86', '#49595c', '#beac91'].entries()) shoe(-.30 + .20 * i, y + .033, 0, color)
      }
      break
    case 'locker':
      carcass()
      panels(3, 3, .052, .982)
      for (const x of [-.31, 0, .31]) for (const y of [.31, .62, .93]){
        for (const dy of [0, .015, .03]) box(.15, .003, .025, x, y + dy, .50, dark)
        box(.061, .014, .024, x, y - .04, .5, '#e4d7ba')
      }
      break
    case 'tool':
    case 'pedestal':
      carcass(.10)
      wheels(.11)
      panels(1, layout === 'tool' ? 6 : 3, .12, .95, true, c)
      if (layout === 'tool') box(1, .045, 1, 0, .955, 0, metal)
      break
    case 'tambour':
      carcass(.035)
      for (let i = 0; i < 26; i++) box(.033, .905, .045, -.44 + .035 * i, .07, .469, i % 2 ? c : light)
      box(.035, .21, .04, .28, .40, .5, metal)
      break
    case 'glass':
      frame(.06, dark)
      legs(.06)
      shelves([.07, .33, .60, .88])
      box(.97, .05, 1, 0, .95)
      for (const x of [-.48, .48]) box(.014, .87, .94, x, .07, 0, glass)
      for (const y of [.12, .38, .65]) {
        cylinder(.08, .115, -.15, y, -.05, '#c4b494', .047)
        sphere(.11, .063, .15, .19, y + .061, .06, '#9d7965')
      }
      box(.96, .88, .02, 0, .07, .47, glass)
      box(.024, .88, .035, 0, .07, .48, dark)
      break
    case 'floating':
      group.position.y = .65
      carcass(0)
      panels(2, 2, .05, .95, true)
      break
    case 'safe':
      carcass(0)
      box(.87, .88, .078, 0, .062, .45, dark)
      box(.75, .76, .046, 0, .12, .480)
      for (const y of [.25, .71]) box(.075, .15, .055, -.38, y, .48, metal)
      box(.22, .22, .04, .20, .49, .5, metal)
      for (const x of [.14, .20, .26]) for (const y of [.53, .58, .63]) sphere(.016, .013, .018, x, y, .529, light)
      box(.19, .038, .07, -.016, .40, .5, '#b5b7ad')
      break
    case 'cube':
    case 'step': {
      const stepped = layout === 'step', n = stepped ? 3 : 4
      for (let i = 0; i < n; i++){
        const x = (i + .5) / n - .5, count = stepped ? i + 1 : n
        for (let j = 0; j <= count; j++) box(1/n, .023, 1, x, Math.min(.977, j/n))
        box(.025, count / n, 1, x - .5 / n + .012, 0)
        if (stepped || i === n - 1) box(.025, count / n, 1, x + .5 / n - .012, 0)
        if (i % 2 === 0) tray(1 / n - .043, .78, .15, x, .024, .035, '#969c8b', .9)
      }
      break
    }
    case 'cornerShelf':
      for (const [x, z] of [[-.46, -.46], [.43, -.46], [-.46, .43]]) box(.07, 1, .07, x, 0, z, dark)
      for (const y of [.07, .31, .56, .80]){
        const shape = new THREE.Shape()
        shape.moveTo(-w/2, d/2)
        shape.lineTo(w/2, d/2)
        shape.quadraticCurveTo(w/2, -d/2, -w/2, -d/2)
        shape.closePath()
        const geo = new THREE.ExtrudeGeometry(shape, { depth: .026, bevelEnabled: false })
        geo.rotateX(-Math.PI/2)
        mesh(geo, c, [0, y, 0])
      }
      break
    case 'industrial':
      frame(0, dark)
      for (const y of [.08, .29, .51, .73, .94]){
        box(1, .027, 1, 0, y, 0, '#88735f')
        for (const z of [-.46, .46]) box(.96, .042, .075, 0, y - .023, z)
      }
      for (const x of [-.46, .46]) for (let i = 0; i < 18; i++) box(.017, .009, .007, x, .08 + .049 * i, .475, metal)
      break
    case 'metalrack5': {
      frame(0, '#d2dad6')
      const levels = [.05, .27, .49, .71, .93]
      for (const y of levels) {
        box(.97, Math.min(.014, .012 / height), .94, 0, y, 0, c)
        for (const z of [-.45, .45]) box(.96, .012, .02, 0, y, z, '#b8c2bd')
      }
      for (const x of [-.46, .46]) {
        for (let i = 0; i < 4; i++) {
          const y0 = .05 + .22 * i, z0 = i % 2 ? .44 : -.44
          rod([x, y0, z0], [x, y0 + .22, -z0], .006, '#aeb8b4')
        }
        for (let i = 0; i < 24; i++) box(.009, .005, .004, x, .06 + .038 * i, .468, '#9ba5a1')
      }
      break
    }
    case 'rails':
    case 'peg':
    case 'ledge':
    case 'hooks':
      group.position.y = layout === 'rails' ? .53 : 1.12
      if (layout === 'rails'){
        for (const x of [-.40, .40]){
          box(.045, 1, .07, x, 0, -.46, metal)
          for (let i = 0; i < 16; i++) box(.021, .016, .012, x, .045 + i * .058, -.42, '#232728')
        }
        shelves([.085, .44, .81], light, 1, 0, 1)
        for (const x of [-.40, .40]) for (const y of [.085, .44, .81]) rod([x,y - .07,-.43],[x,y,.30])
      } else if (layout === 'peg'){
        box(1, 1, .16, 0, 0, -.40)
        for (let x = -.42; x <= .43; x += .105) for (let y = .1; y < .94; y += .13)
          box(.016, .041, .011, x, y, -.313, dark)
        tray(.33, .70, .18, .23, .25, .14, '#9aa9aa')
        for (const x of [-.3, -.14]) rod([x,.66,-.31],[x,.69,.16])
        box(.33,.065,.72,-.22,.34,.04,light)
      } else {
        box(1, layout === 'ledge' ? 1 : .18, 1, 0, layout === 'ledge' ? 0 : .82)
        if (layout === 'hooks'){
          box(1, .72, .11, 0, .13, -.445, dark)
          for (const x of [-.32, -.11, .11, .32]) {
            rod([x,.49,-.38],[x,.29,.17])
            rod([x,.29,.17],[x,.40,.29])
          }
        }
      }
      break
    case 'wire':
    case 'toy':
    case 'trolley':
    case 'bins': {
      const toy = layout === 'toy', parts = layout === 'bins', wire = layout === 'wire'
      const rows = wire || parts ? 4 : 3, cols = toy ? 2 : parts ? 3 : 1
      frame(layout === 'trolley' ? .085 : .03, toy ? dark : metal)
      if (layout === 'trolley') wheels(.095)
      const step = .82 / rows
      for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++){
        const x = (col + .5) / cols * .9 - .45, y = .11 + row * step, width = .86 / cols
        if (wire){
          for (const side of [-1, 1]){
            const edge = x + side * width / 2
            for (let i = 0; i <= 8; i++) rod([edge,y,-.4 + i*.1],[edge,y+.15,-.4+i*.1], .003)
            rod([edge,y+.15,-.4],[edge,y+.15,.4], .006)
          }
          for (let i = 0; i <= 8; i++){
            const px = x + width * (i / 8 - .5)
            rod([px,y,-.4],[px,y,.4], .003)
            rod([px,y,.4],[px,y+.15,.4], .003)
          }
          rod([x-width/2,y+.15,.4],[x+width/2,y+.15,.4], .006)
          rod([x-width/2,y+.15,-.4],[x+width/2,y+.15,-.4], .006)
        } else {
          const color = toy ? ['#9baba0','#c89266','#a2b0bc'][(row + col) % 3] : c
          tray(width, .83, step * .73, x, y, 0, color, toy || parts ? .43 : 1)
          if (toy || parts) box(width * .42, .018, .024, x, y + step*.19, .422, light)
        }
      }
      break
    }
    case 'chest':
    case 'ottoman':
    case 'underbed':
    case 'clear':
    case 'deck': {
      const soft = layout === 'ottoman', under = layout === 'underbed', clear = layout === 'clear'
      const base = under ? .21 : .04
      if (under) wheels(.23)
      else legs(.064, dark)
      tray(.96, .94, .85 - base, 0, base, 0, clear ? glass : c)
      box(1, soft ? .21 : .11, 1, 0, soft ? .79 : .89, 0, soft ? light : clear ? dark : light)
      if (soft){
        for (const x of [-.26, 0, .26]) box(.009, .006, .89, x, .995, 0, dark)
        for (const z of [-.22, .22]) box(.95, .006, .01, 0, .995, z, dark)
      } else if (clear || under){
        for (const x of [-.36, .36]) box(.13,.20,.08,x,.71,.456,dark)
      } else {
        box(.21,.041,.047,0,.74,.474,dark)
        if (layout === 'deck') for (let i = 0; i < 9; i++) box(.003,.74,.01,-.4 + i*.10,.09,.473,dark)
      }
      break
    }
    case 'crate':
      tray(.99, .98, .14, 0, 0, 0)
      for (const x of [-.47, .47]) for (const z of [-.46, .46]) box(.068, .98, .076, x, 0, z)
      for (const y of [.29, .53, .78, .92]){
        for (const z of [-.466, .466]) box(.98,.086,.055,0,y,z)
        for (const x of [-.47, .47]) box(.057,.086,.93,x,y)
      }
      for (const x of [-.32, -.16, 0, .16, .32]) for (const z of [-.46, .46]) box(.022,.78,.04,x,.12,z,dark)
      break
    case 'woven':
    case 'fabric':
      tray(.97,.96,layout === 'woven' ? .77 : .98,0,0,0)
      if (layout === 'woven'){
        for (let i = 0; i < 10; i++){
          const y = .05 + i*.074, color = i%2 ? light : dark
          for (const z of [-.48, .48]) box(.97,.021,.014,0,y,z,color)
          for (const x of [-.48, .48]) box(.013,.021,.96,x,y,0,color)
        }
        for (const x of [-.47, .47]) {
          rod([x,.67,-.24],[x,.94,-.18], .010, dark)
          rod([x,.94,-.18],[x,.94,.18], .010, dark)
          rod([x,.94,.18],[x,.67,.24], .010, dark)
        }
      } else {
        box(.28,.09,.021,0,.71,.487,dark)
        box(.22,.032,.026,0,.74,.498,'#423d43')
      }
      break
    case 'laundry':
      frame(0)
      for (const z of [-.44, .44]) rod([-.47,.96,z],[.47,.96,z])
      for (const [i,color] of ['#d4c5b0','#acaba0','#87968e'].entries()) tray(.279,.82,.71,(i-1)*.304,.16,0,color)
      break
    case 'trunk':
      box(.98,.63,.99,0,0,0)
      const arch = new THREE.Shape()
      arch.moveTo(-d/2,0)
      arch.quadraticCurveTo(0,height*.71,d/2,0)
      arch.closePath()
      const lid = new THREE.ExtrudeGeometry(arch, { depth: w, bevelEnabled: false })
      lid.rotateY(Math.PI / 2)
      mesh(lid, c, [-.5, .63, 0])
      for (const x of [-.34, .34]) {
        box(.087,.64,.023,x,0,.493,dark)
        for (let i = 0; i < 12; i++){
          const p = i / 12, q = (i+1) / 12
          rod([x,.64+1.42*p*(1-p),p-.5],[x,.64+1.42*q*(1-q),q-.5],.010,dark)
        }
      }
      box(.12,.13,.03,0,.56,.50,'#b6a17d')
      break
    case 'garden':
      carcass(.046)
      panels(2, 1, .07, .95, false, c)
      for (const x of [-.41,-.32,-.23,-.14,.14,.23,.32,.41]) box(.007,.87,.018,x,.08,.495,light)
      box(1,.06,1,0,.94,0,dark)
      break
    case 'parts':
      carcass(0)
      for (let row = 0; row < 5; row++) for (let col = 0; col < 6; col++){
        const x = -.39 + col*.156, y = .056 + row*.179
        box(.142,.153,.85,x,y,.02,row % 2 ? '#bbb79f' : '#9fafac')
        box(.084,.027,.054,x,y+.06,.461,metal)
      }
      break
    case 'trays':
      for (const x of [-.44,.44]) for (const z of [-.39,.39]) rod([x,.03,z],[x,.97,z],.007)
      for (const y of [.08,.39,.70]){
        tray(.98,.97,.19,0,y,0,c,.13)
        box(.79,.015,.82,0,y+.031,-.03,'#e7dcc9')
      }
      break
    case 'sports':
      frame(.04)
      shelves([.06,.92],light,.95)
      tray(.92,.92,.36,0,.07,0,dark,.25)
      for (const [x,z,color] of [[-.29,.12,'#c27f54'],[.01,-.13,'#d4aa62'],[.28,.13,'#e2dacf']] as const)
        sphere(.12,.095,.26,x,.22,z,color)
      for (const x of [-.36,-.14,.11,.36]) rod([x,.34,.43],[x,.83,.43],.006)
      box(.89,.034,.085,0,.62,-.44)
      break
    case 'bike':
      for (const x of [-.43,.43]) rod([x,.045,-.45],[x,.045,.45],.024)
      for (const z of [-.38,.38]) rod([-.45,.045,z],[.45,.045,z],.024)
      for (const x of [-.18,.18]){
        rod([x,.06,.39],[x,.95,-.25],.022)
        rod([x,.95,-.25],[x,.06,-.45],.022)
      }
      rod([-.18,.95,-.25],[.18,.95,-.25],.022)
      break
    case 'records':
      legs(.16)
      carcass(.16)
      shelves([.61])
      box(.032,.41,.92,0,.18,-.03)
      for (const [i,color] of ['#8f6157','#9d9e86','#555e67','#c4ad87','#a2a3a1','#606c5f'].entries()){
        box(.023,.38,.78,-.41+i*.061,.197,.03,color)
        box(.023,.38,.78,.067+i*.061,.197,.03,color)
      }
      box(.74,.05,.76,0,.63,-.02,dark)
      cylinder(.124,.022,-.1,.68,-.015,'#383536')
      cylinder(.036,.024,-.1,.703,-.015,'#ad8c66')
      rod([.26,.69,-.23],[.09,.73,.03],.005)
      break
    case 'sewing':
      box(.53,.94,1,-.235,0,0)
      box(1,.06,1,0,.94)
      box(.06,.94,.84,.465,0,0,dark)
      panels(1,3,.04,.90,true,light,-.23,.47)
      box(.26,.055,.46,.21,.995,-.05,'#d5cfbe')
      box(.06,.22,.30,.30,1.05,-.05,'#d5cfbe')
      box(.22,.056,.30,.22,1.23,-.05,'#d5cfbe')
      break
    case 'umbrella': {
      const r = Math.min(w, d) / 2
      cylinder(r,.06,0,0,0,dark)
      cylinder(r,.04,0,.94,0)
      for (let i = 0; i < 18; i++){
        const a = i * Math.PI / 9, x = .46 * Math.cos(a), z = .46 * Math.sin(a)
        rod([x,.04,z],[x,.97,z],.007,c)
      }
      for (const [x,z,color] of [[-.16,.07,'#a47662'],[.14,-.16,'#5b6969']] as const){
        cylinder(.028,.60,x,.47,z,color,.009)
        rod([x,1.01,z],[x,1.27,z],.007)
        rod([x,1.27,z],[x+.09,1.29,z],.008)
      }
      break
    }
  }
}

function roomModel(type: string, k: Kit, ceiling: number) {
  const { w, d, c, dark, light, metal, glass, group, mesh, box, legs, rod, cylinder, sphere, carcass, panels, shelves, tray } = k
  const ivory = '#ece5d7'
  const steel = '#606c6d'
  switch (type){
    case 'floornightstand':
      box(.89,.08,.84,0,0,-.025,dark)
      box(1,.88,.93,0,.08,-.035,dark)
      box(1,.04,1,0,.96)
      panels(1,2,.10,.94,true,c,0,.96)
      return true
    case 'floorheadboard':
      box(1,1,.70,0,0,-.15,dark)
      for (let i = 0; i < 6; i++){
        box(.155,.955,.55,(i - 2.5)/6,.022,.225,c)
      }
      return true
    case 'builtinwardrobe':
      carcass(0)
      panels(3,1,.045,.955,false,c,0,.95)
      for (const x of [-.485,.485]) box(.03,1,.07,x,0,.465,light)
      box(1,.034,.07,0,.966,.465,light)
      return true
    case 'ovencavity':
    case 'applianceniche':
      // Leave the face unobstructed so another independent asset can occupy the bay.
      box(1,.045,1,0,.955,0,light)
      box(1,.055,1,0,0,0,light)
      box(.92,.90,.04,0,.055,-.48,dark)
      for (const x of [-.478,.478]) box(.044,.90,1,x,.055)
      if (type === 'ovencavity') box(.952,.038,.94,0,.16,.01,light)
      return true
    case 'headboard':
      for (const x of [-.39, .39]) box(.085,.32,.65,x,0,-.08,dark)
      box(1,.72,.57,0,.28,-.215,dark)
      for (let i = 0; i < 6; i++){
        box(.153,.675,.48,(i - 2.5)/6,.3,.26,c)
      }
      return true
    case 'loftbed':
    case 'canopybed':
    case 'daybed': {
      const loft = type === 'loftbed', canopy = type === 'canopybed', y = loft ? .79 : canopy ? .24 : .33
      if (loft || canopy) legs(.98, dark)
      else legs(.22, dark)
      box(1,.078,1,0,y-.074)
      box(.91,.091,.94,0,y,0,ivory)
      box(.88,.022,.64,0,y+.084,.15,light)
      box(.57,.043,.19,0,y+.09,-.31,'#faf4e9')
      if (loft){
        box(.08,.11,.95,-.46,.88,0,dark)
        box(.08,.11,.50,.46,.88,-.22,dark)
        box(.86,.024,.29,0,.43,-.31)
        box(.05,.43,.26,-.41,0,-.31,dark)
        for (const z of [.17,.41]) rod([.49,0,z],[.49,.9,z],.018)
        for (const h of [.12,.25,.38,.51,.64,.77]) rod([.49,h,.17],[.49,h,.41],.014)
      } else if (canopy){
        for (const x of [-.41,.41]) box(.055,.033,.83,x,.967,0,dark)
        for (const z of [-.38,.38]) box(.85,.033,.055,0,.967,z,dark)
        box(.94,.30,.037,0,.24,-.46)
      } else {
        box(.80,.63,.057,0,.32,-.47)
        box(.80,.35,.057,0,.32,.47)
        box(.051,.63,.94,-.47,.32)
        for (let i = 0; i < 7; i++) box(.015,.48,.036,-.44,.42,-.4+i*.13,dark)
      }
      return true
    }
    case 'murphybed':
      carcass(0)
      box(.935,.88,.11,0,.025,.419,light)
      box(.64,.010,.047,0,.775,.497,dark)
      for (const x of [-.405,.405]) box(.017,.861,.045,x,.031,.475,dark)
      box(.94,.012,.046,0,.918,.47)
      return true
    case 'rocker': {
      const skid = [[-.50,.09],[-.34,.035],[-.14,.012],[.12,.012],[.36,.045],[.49,.10]]
      for (const x of [-.38,.38]){
        for (let i=1;i<skid.length;i++){
          const [z1,y1] = skid[i-1], [z2,y2] = skid[i]
          rod([x,y1,z1],[x,y2,z2],.019,dark)
        }
        rod([x,.04,.28],[x,.62,.28],.018,dark)
        rod([x,.04,-.29],[x,.34,-.16],.018,dark)
        rod([x,.64,.33],[x,.64,-.28],.023,c)
      }
      box(.83,.071,.61,0,.40,.035,light)
      const back = box(.77,.57,.13,0,.40,-.29)
      back.rotation.x = -.20
      return true
    }
    case 'recliner': {
      box(.84,.18,.84,0,.01,-.051,dark)
      box(.86,.19,.66,0,.18,-.09)
      box(.59,.12,.68,0,.37,-.11,light)
      for (const x of [-.392,.392]) box(.18,.39,.71,x,.21,-.09)
      const cushion = box(.77,.59,.20,0,.37,-.324,light)
      cushion.rotation.x = -.21
      box(.66,.18,.17,0,.21,.363,light)
      box(.060,.048,.12,.483,.38,.057,metal)
      return true
    }
    case 'nesttables':
      for (const [x,z,r,y] of [[-.19,-.10,.31,.99],[.23,.19,.223,.73]]){
        cylinder(r,.067,x,y-.067,z,x < 0 ? c : light)
        for (let i=0;i<3;i++){
          const a = i * Math.PI * 2 / 3
          rod([x+.76*r/w*Math.cos(a),0,z+.76*r/d*Math.sin(a)],[x+.68*r/w*Math.cos(a),y-.07,z+.68*r/d*Math.sin(a)],.014,dark)
        }
      }
      return true
    case 'ceilingpendant':
      group.position.y = ceiling - k.height
      cylinder(.052,.065,0,.935,0,metal)
      rod([0,.26,0],[0,.94,0],.005)
      cylinder(.065,.28,0,.025,0,c,w*.5)
      cylinder(w*.425,.023,0,.008,0,'#f0e3c2')
      return true
    case 'pantrypullout':
      carcass(.025)
      for (const y of [.105,.29,.48,.66,.85]){
        tray(.67,.54,.085,0,y,.12,light,.26)
        box(.635,.009,.55,0,y+.085,.12,steel)
      }
      box(.26,.94,.053,-.32,.023,.467,dark)
      box(.04,.15,.035,-.296,.40,.499,metal)
      return true
    case 'cornerbasecab':
      box(1,.93,.58,0,0,-.21)
      box(.58,.93,.42,-.21,0,.29)
      box(1,.07,.58,0,.93,-.21,ivory)
      box(.58,.07,.421,-.21,.93,.289,ivory)
      box(.53,.80,.023,-.21,.07,.487,light)
      box(.40,.80,.023,.30,.07,.077,light)
      box(.16,.016,.03,-.19,.79,.497,metal)
      box(.15,.016,.03,.26,.79,.089,metal)
      return true
    case 'platehutch':
      carcass(.035,.47)
      panels(2,1,.057,.43)
      box(1,.033,1,0,.454,0,light)
      box(.95,.51,.06,0,.486,-.46,dark)
      for (const x of [-.46,.46]) box(.052,.51,.59,x,.485,-.20)
      for (const y of [.58,.77,.96]) box(.98,.022,.62,0,y,-.185)
      for (let i=0;i<8;i++){
        const plate = cylinder(.097,.009,-.38+i*.108,.62,-.095,ivory)
        plate.rotation.z = Math.PI / 2
      }
      return true
    case 'dropleaftable':
      box(.94,.056,.58,0,.944,-.19)
      const leaf = box(.94,.056,.4,0,.858,.265,light)
      leaf.rotation.x = .48
      box(.35,.79,.24,0,.14,-.14,dark)
      for (const z of [-.37,.32]) box(.75,.08,.095,0,0,z)
      return true
    case 'breakfastbar':
      box(1,.050,1,0,.95)
      box(.95,.13,.09,0,.816,-.445,dark)
      for (const x of [-.36,.36]) {
        rod([x,.66,-.42],[x,.94,.36],.019)
        rod([x,.66,-.42],[x,.94,-.42],.019)
      }
      return true
    case 'linentower':
      carcass(.06)
      legs(.067)
      panels(1,1,.079,.47)
      shelves([.49,.66,.83])
      for (const y of [.516,.686,.856]){
        box(.68,.049,.72,0,y,0,ivory)
        box(.63,.029,.69,0,y+.045,0,'#c6b4a2')
      }
      return true
    case 'pedestalsink':
      cylinder(.069,.83,0,0,-.075,c,.11)
      box(.94,.135,.86,0,.865,0,ivory)
      box(.66,.010,.52,0,.995,.045,'#88a1a7')
      cylinder(.019,.010,0,1.002,.04,metal)
      rod([0,.98,-.35],[0,1.15,-.35],.016)
      rod([0,1.15,-.35],[0,1.15,-.13],.016)
      return true
    case 'walkinshower':
      box(1,.038,1,0,0,0,steel)
      box(.966,.945,.24,0,.037,0,glass)
      for (const x of [-.48,.48]) box(.029,1,.72,x,0,0,steel)
      box(1,.019,.52,0,.977,0,steel)
      return true
    case 'cornerbath': {
      const outline = (inner: boolean) => {
        const inset = inner ? .11 : 0
        const x = (.5 - inset) * w, z = (.5 - inset) * d
        const path = inner ? new THREE.Path() : new THREE.Shape()
        path.moveTo(-x,z)
        path.lineTo(x,z)
        path.lineTo(x,.14*d)
        path.quadraticCurveTo(x,-z,-.15*w,-z)
        path.lineTo(-x,-z)
        path.closePath()
        return path
      }
      const body = outline(false) as THREE.Shape
      body.holes.push(outline(true))
      const shell = new THREE.ExtrudeGeometry(body, { depth: .51, bevelEnabled: false })
      shell.rotateX(-Math.PI / 2)
      const base = new THREE.ExtrudeGeometry(outline(false) as THREE.Shape, { depth: .10, bevelEnabled: false })
      base.rotateX(-Math.PI / 2)
      mesh(shell, c, [0,0,0])
      mesh(base, c, [0,0,0])
      cylinder(.031,.012,-.22,.178,-.24,steel)
      rod([-.26,.91,-.38],[-.26,1.22,-.38],.016)
      rod([-.26,1.22,-.38],[-.26,1.22,-.23],.016)
      return true
    }
    case 'chestfreezer':
      box(.99,.85,.98,0,0,0)
      box(1,.133,1,0,.867,0,ivory)
      box(.29,.038,.045,0,.839,.489,metal)
      for (let i=0;i<8;i++) box(.012,.10,.013,.24+i*.023,.075,.493,steel)
      return true
    case 'stacklaundry':
      for (const y of [0,.498]){
        box(1,.487,.96,0,y,-.02)
        box(.97,.083,.037,0,y+.399,.47,ivory)
        const drum = cylinder(w*.33,.022,0,y+.212,.467,steel)
        drum.rotateX(Math.PI/2)
        const glassDoor = cylinder(w*.246,.012,0,y+.216,.485,'#728e95')
        glassDoor.rotateX(Math.PI/2)
        box(.27,.017,.018,-.23,y+.436,.494,steel)
        box(.065,.027,.021,.31,y+.432,.49,metal)
      }
      return true
    case 'projector':
      group.position.y = ceiling - k.height
      box(.95,.35,.96,0,0,-.02,ivory)
      cylinder(.021,.56,0,.35,0,steel)
      box(.54,.087,.56,0,.91,0,metal)
      const lens = cylinder(.039,.075,.25,.15,.435,metal)
      lens.rotateX(Math.PI/2)
      sphere(.076,.105,.040,.25,.19,.50,'#597886')
      for(let i=0;i<5;i++) box(.37,.012,.015,-.22,.065+i*.048,.465,steel)
      return true
    case 'minifridge':
      box(.99,.985,.95,0,.016,-.026)
      box(.994,.898,.057,0,.042,.468,light)
      box(.37,.016,.05,-.194,.85,.495,metal)
      box(.93,.020,.07,0,.03,.454,dark)
      return true
    case 'sidecabinetdesk':
      box(1,.05,1,0,.95)
      for (const z of [-.405, .405]) box(.031,.95,.07,-.452,0,z,metal)
      box(.62,.08,.05,-.12,.87,-.43,dark)
      // The right cabinet's lower compartment stays open at the front.
      for (const x of [.188, .462]) box(.03,.95,.84,x,0,0)
      box(.244,.84,.04,.325,.11,-.40,dark)
      box(.244,.045,.84,.325,.06,0)
      box(.244,.04,.84,.325,.55,0)
      for (const y of [.595, .775]){
        box(.241,.165,.05,.325,y,.414,light)
        box(.075,.018,.04,.325,y+.078,.46,metal)
      }
      return true
    case 'standingdesk':
    case 'cornerdesk':
    case 'workbench':
    case 'pingpong': {
      if(type === 'cornerdesk'){
        box(1,.062,.43,0,.938,-.285)
        box(.385,.062,.57,-.3075,.938,.215)
        for (const [x,z] of [[-.445,.433],[-.16,.433],[.433,-.10],[.433,-.42],[-.445,-.42]]) box(.043,.94,.05,x,0,z,metal)
      } else {
        box(1,.055,1,0,.945)
        if(type === 'standingdesk'){
          for (const x of [-.37,.37]){
            box(.077,.44,.149,x,.025,-.035,metal)
            box(.052,.50,.103,x,.45,-.035,steel)
            box(.079,.042,.89,x,0,0,metal)
          }
          box(.15,.035,.11,.36,.897,.429,metal)
        } else {
          legs(.95,dark)
          box(.92,.10,.88,0,.839,0,dark)
          if(type === 'workbench'){
            shelves([.22],dark, .92)
            box(.14,.09,.22,.39,.98,.39,steel)
            box(.16,.052,.08,.39,1.065,.44,metal)
            rod([.32,1.015,.46],[.48,1.015,.46],.008)
          } else {
            for(const x of [-.48,.48]) box(.006,.004,.97,x,1,0,'#f6f2e6')
            for(const z of [-.48,.48]) box(.96,.004,.004,0,1,z,'#f6f2e6')
            box(.99,.198,.007,0,1,0,glass)
            box(1,.012,.01,0,1.19,0,ivory)
            for(const x of [-.49,.49]) rod([x,.99,0],[x,1.22,0],.008)
          }
        }
      }
      return true
    }
    case 'exercisebike': {
      for(const z of [-.332,.36]) box(.96,.058,.12,0,0,z,metal)
      rod([0,.11,-.34],[0,.52,.15],.052)
      rod([0,.07,.31],[0,.46,.23],.037)
      rod([0,.35,-.27],[0,.78,-.25],.024)
      rod([0,.39,.14],[0,.95,.29],.027)
      sphere(.19,.05,.13,0,.79,-.27,dark)
      const wheel = cylinder(.25,.105,0,.31,.21,steel)
      wheel.rotateZ(Math.PI/2)
      for(const x of [-.39,.39]){
        rod([0,.314,-.15],[x,.29,-.09],.014)
        box(.15,.027,.11,x,.29,-.068,dark)
        rod([0,.955,.29],[x,.955,.29],.017)
        rod([x,.955,.29],[x,.99,.39],.017)
      }
      return true
    }
    case 'balconychair':
      legs(.39,dark)
      box(.93,.072,.67,0,.31,.155,dark)
      box(.89,.072,.62,0,.386,.165,light)
      const back = box(.86,.07,.40,0,.64,-.29,light)
      back.rotation.x = .69
      for(const x of [-.46,.46]) rod([x,.356,-.02],[x,.86,-.45],.024,dark)
      return true
    case 'porchswing':
      for(const x of [-.44,.44]){
        rod([x,0,-.47],[x,.98,0],.025,dark)
        rod([x,0,.47],[x,.98,0],.025,dark)
        for(const z of [-.21,.21]) rod([x*.78,.973,0],[x*.82,.40,z],.008)
      }
      rod([-.47,.982,0],[.47,.982,0],.032,c)
      box(.74,.074,.46,0,.326,0,c)
      box(.73,.285,.055,0,.37,-.199,light)
      return true
    case 'patioumbrella': {
      cylinder(.21,.041,0,0,0,dark)
      rod([0,.032,0],[0,1,0],.022,metal)
      cylinder(.019,.188,0,.81,0,c,Math.min(w,d)*.50,8)
      for(let i=0;i<8;i++){
        const a = i * Math.PI / 4
        rod([0,.978,0],[.49*Math.cos(a),.81,.49*Math.sin(a)],.008,dark)
      }
      return true
    }
    case 'planterbox':
      legs(.62,dark)
      tray(1,1,.44,0,.56,0)
      box(.93,.020,.9,0,.91,0,'#74614f')
      for(const x of [-.33,-.16,0,.16,.33]) for(const s of [-1,1]){
        const leaf = sphere(.051,.15,.107,x,.99,s*.17,x < 0 ? '#7f9272' : '#91a47f')
        leaf.rotation.x = s*.5
      }
      return true
    case 'charcoalgrill':
      for(const [x,z] of [[-.37,.29],[.37,.29],[0,-.41]]) rod([x,0,z],[x*.48,.59,z*.42],.014)
      sphere(.48,.265,.48,0,.67,0,c)
      cylinder(.305,.024,0,.665,0,metal)
      rod([-.119,.935,0],[.119,.935,0],.015)
      for(const x of [-.35,.35]) sphere(.11,.064,.09,x,.063,.28,metal)
      return true
    case 'dryingrack':
      for (const x of [-.32,.32]){
        rod([x,0,-.43],[x,.95,.40],.014)
        rod([x,0,.43],[x,.95,-.40],.014)
      }
      for(const z of [-.43,.43]){
        rod([-.49,.99,z],[-.26,.80,z],.014)
        rod([-.26,.80,z],[.26,.80,z],.014)
        rod([.26,.80,z],[.49,.99,z],.014)
      }
      for (let i=0;i<=10;i++){
        const x = -.49 + .098*i, y = .80 + Math.max(0,Math.abs(x)-.26)*.82
        rod([x,y,-.43],[x,y,.43],.007,c)
      }
      return true
    default: return false
  }
}

function archObject(type: string, k: Kit, ceiling: number) {
  const { group, w, d, height, mesh, box, rod, cylinder, glass, c, dark, light, metal } = k
  switch (type){
    case 'switchbackstairs': {
      const n = 8
      box(1,.52,.285,0,0,.357,dark)
      for (let i = 0; i < n; i++){
        const dz = .715 / n
        box(.474,(i+1)/16,dz,-.26,0,-.5 + (i+.5)*dz,c)
        box(.474,(i+9)/16,dz,.26,0,.215-(i+.5)*dz,light)
      }
      rod([0,.40,-.46],[0,.90,.215],.02,metal)
      for(const z of [-.46,-.19,.08,.215]) rod([0,.25,z],[0,.40+.50*(z+.46)/.675,z],.013,metal)
      return true
    }
    case 'spiralstairs': {
      cylinder(.047,1,0,0,0,metal)
      const steps = 15
      const r = Math.min(w,d)*.48
      for(let i=0;i<steps;i++){
        const a = i * Math.PI * 1.88 / steps, y = i === steps-1 ? 1-.048/height : (i+.40)/steps
        const tread = new THREE.Shape()
        tread.moveTo(0,0)
        tread.absarc(0,0,r,a-.19,a+.225,false)
        tread.lineTo(0,0)
        const geo = new THREE.ExtrudeGeometry(tread,{depth:.048,bevelEnabled:false})
        geo.rotateX(-Math.PI/2)
        mesh(geo, c, [0,y,0])
        const at = (angle: number, h: number): Point => [r/w*Math.cos(angle),h,-r/d*Math.sin(angle)]
        rod(at(a,y),at(a,y+.27),.009,dark)
        if(i<steps-1) rod(at(a,y+.27),at(a+Math.PI*1.88/steps,y+.27+1/steps),.012,c)
      }
      return true
    }
    case 'entrysteps':
      for (let i=0;i<3;i++) box(1,(i+1)/3,1/3,0,0,-1/3+i/3,i%2 ? light : c)
      return true
    case 'ramp': {
      const geometry = new THREE.ExtrudeGeometry(new THREE.Shape([
        new THREE.Vector2(-d/2,0),new THREE.Vector2(d/2,0),
        new THREE.Vector2(d/2,height),new THREE.Vector2(-d/2,.024)
      ]), { depth:w, bevelEnabled:false })
      geometry.rotateY(-Math.PI/2)
      mesh(geometry, c, [.5,0,0])
      for(let i=0;i<12;i++) box(.94,.009,.006,0,.085+i*.078,-.48+i*.082,dark)
      return true
    }
    case 'roundcolumn': {
      const r = Math.min(w,d)/2
      cylinder(r,.04,0,0,0,dark)
      cylinder(r*.85,.92,0,.04,0)
      cylinder(r,.04,0,.96,0,dark)
      return true
    }
    case 'ceilingbeam':
      group.position.y = ceiling - height
      box(1,1,1)
      box(1,.05,.97,0,.07,0,light)
      return true
    case 'slatpartition':
      box(1,.035,1,0,0,0,dark)
      box(1,.035,1,0,.965,0,dark)
      for(let i=0;i<12;i++) box(.039,.94,.71,-.465+i*.084,.03,0)
      return true
    case 'balustrade':
    case 'glassrail':
      for(const x of [-.478,.478]) box(.042,1,1,x,0,0,dark)
      box(1,.061,1,0,.939,0,dark)
      if(type === 'glassrail'){
        box(.912,.83,.31,0,.095,0,glass)
        for(const x of [-.26,.26]) box(.034,.13,.91,x,.035,0,dark)
      } else{
        box(.95,.045,.72,0,.103,0,dark)
        for(let i=0;i<12;i++) box(.013,.82,.36,-.42+i*.077,.13,0)
      }
      return true
    case 'raiseddeck':
      box(1,.11,1,0,.89,0,light)
      box(.95,.89,.945,0,0,0)
      for(let i=0;i<8;i++) box(.004,.004,1, -.4375+i*.125,1,0,dark)
      return true
    default: return false
  }
}

function cabinetModel(type: string, layout: string, k: Kit){
  const { box, panels, shelves, rod, tray, carcass, light, dark, metal, clothes } = k
  const wardrobe = type.startsWith('wardrobe')
  if (layout === 'filler'){
    box(.95,1,.08,0,0,.46)
    return
  }
  if (layout === 'washerbay' || layout === 'fridgebay'){
    // The recess stays open so the appliance can be positioned inside it.
    const high = layout === 'fridgebay'
    box(1,.035,1,0,.965,0,light)
    for (const x of [-.485,.485]) box(.03,1,1,x,0)
    if (high){
      box(1,.025,1,0,.88,0,light)
      panels(2,1,.902,.963)
    }
    return
  }
  if (layout === 'sink'){
    carcass(.075,.94)
    panels(2,1,.09,.92)
    box(1,.047,.24,0,.94,-.38,light)
    box(1,.047,.19,0,.94,.405,light)
    for (const x of [-.425,.425]) box(.15,.047,.57,x,.94,.025,light)
    tray(.70,.57,.135,0,.852,.025,metal)
    rod([0,.981,-.29],[0,1.19,-.29],.012)
    rod([0,1.19,-.29],[0,1.19,-.08],.012)
    return
  }
  carcass(wardrobe ? .02 : .075)
  if (layout === 'hob'){
    panels(2,1,.089,.793)
    panels(1,1,.802,.945,true,light)
    box(.88,.033,.84,0,.961,0,'#5e6667')
  } else if (layout === 'drawers'){
    panels(1,3,.085,wardrobe ? .47 : .95,true)
    if (wardrobe) shelves([.48,.66,.83])
  } else if (layout === 'pullout'){
    for (const y of [.13,.46,.74]) tray(.85,.8,.19,0,y,.05,dark)
    panels(1,1,.086,.95)
  } else if (layout === 'shelves'){
    shelves([.19,.39,.59,.79])
  } else {
    shelves([.19,.82])
    rod([-.42,.755,0],[.42,.755,0],.014)
    for (const [i,color] of ['#a58877','#739096','#c5b59b'].entries()) clothes(-.24+i*.24,.755,.37,color)
  }
}

export function buildCatalogModel(f: Furniture, material: MaterialFor, ceiling: number): THREE.Group | undefined {
  const height = modelHeights.get(f.type)
  if (!height) return
  const isStoreyComponent = ['switchbackstairs','spiralstairs','roundcolumn','slatpartition'].includes(f.type)
  const kit = modelKit(f, isStoreyComponent ? height + ceiling - 2.8 : height, material)
  const layout = storageLayouts.get(f.type), cabinet = cabinetLayouts.get(f.type)
  if (cabinet) cabinetModel(f.type,cabinet,kit)
  else if (layout) storageModel(layout, kit)
  else if (!applianceModel(f.type, kit, ceiling) && !roomModel(f.type, kit, ceiling) && !archObject(f.type, kit, ceiling)) return
  return kit.group
}

function applianceModel(type: string, k: Kit, ceiling: number): boolean {
  const { group, w, d, height, c, dark, light, metal, box, cylinder, sphere, rod } = k
  const panel = '#323f42', glass = '#566c73', chrome = '#9aa9a9'
  const body = () => {
    box(.94,.055,.89,0,0,0,metal)
    box(1,.945,.96,0,.055,-.02)
  }
  const display = (x: number, y: number, width = .22) => {
    box(width,.043,.027,x,y,.488,panel)
    box(width*.51,.012,.030,x,y+.014,.497,'#83b6ad')
  }
  const door = (left: number, right: number, low: number, high: number, handle: 'vertical' | 'horizontal', color = light, hinge: 'left' | 'right' = 'left') => {
    const span = right-left, x = (left+right)/2, h = high-low
    box(span-.012,h-.008,.07,x,low+.004,.461,color)
    if(handle === 'horizontal') box(span*.52,.012,.029,x,high-.041,.493,metal)
    else box(.018,Math.min(.37,h*.58),.028,hinge === 'left' ? right-.06 : left+.06,low+h*.34,.493,metal)
  }
  const drum = (x: number, y: number, z: number, radius: number) => {
    const rim = cylinder(radius,.043,x,y,z,chrome); rim.rotateX(Math.PI/2)
    const face = cylinder(radius*.83,.035,x,y+.004,z+.024,glass); face.rotateX(Math.PI/2)
    sphere(radius*.59/w,radius*.59/height,.033,x,y+.020,z+.036,'#455960')
  }
  const knob = (x: number, y: number, z = .483) => {
    const control = cylinder(.020,.027,x,y,z,chrome); control.rotateX(Math.PI/2)
  }
  const vent = (x: number, y: number, width: number, rows: number) => {
    for(let i=0;i<rows;i++) box(width,.009,.024,x,y+i*.026,.482,panel)
  }

  switch(type){
    case 'fridgebottom':
    case 'fridgeside':
    case 'fridgesingle':
    case 'fridgetop':
    case 'fridgetriple':
    case 'fridgecross':
    case 'fridgefrench':
    case 'freezerupright':
      body()
      box(.98,.929,.021,0,.060,.468,panel)
      if(type === 'fridgesingle') door(-.49,.49,.07,.993,'vertical')
      if(type === 'fridgebottom'){
        door(-.49,.49,.07,.413,'horizontal',c)
        door(-.49,.49,.42,.993,'vertical')
      }
      if(type === 'fridgeside'){
        door(-.49,-.055,.07,.993,'vertical',c)
        door(-.05,.49,.07,.993,'vertical',c,'right')
        box(.125,.155,.016,-.235,.62,.499,panel)
      }
      if(type === 'fridgetop'){
        door(-.49,.49,.07,.69,'horizontal')
        door(-.49,.49,.70,.993,'horizontal')
      }
      if(type === 'fridgetriple'){
        door(-.49,.49,.07,.26,'horizontal',c)
        door(-.49,.49,.27,.43,'horizontal',c)
        door(-.49,.49,.44,.993,'vertical')
      }
      if(type === 'fridgecross' || type === 'fridgefrench'){
        door(-.49,0,.45,.993,'vertical')
        door(0,.49,.45,.993,'vertical',light,'right')
        if(type === 'fridgecross'){
          for(const [x,right] of [[-.49,0],[0,.49]]) door(x,right,.07,.444,'horizontal',c)
        } else {
          door(-.49,.49,.07,.24,'horizontal',c)
          door(-.49,.49,.25,.444,'horizontal',c)
        }
        display(.24,.84)
      }
      if(type === 'freezerupright'){
        for(let i=0;i<5;i++) door(-.49,.49,.07+i*.184,.251+i*.184,'horizontal',i%2 ? c : light)
      }
      return true
    case 'winecooler':
      box(1,1,.077,0,0,-.459)
      for(const x of [-.466,.466]) box(.068,1,.95,x,0,-.016)
      for(const y of [.016,.94]) box(1,.06,1,0,y)
      for(const y of [.18,.35,.52,.69]){
        box(.86,.025,.88,0,y,-.036,'#a78564')
        for(const x of [-.31,-.105,.105,.31]){
          const bottle = cylinder(.032,.325,x,y-.12,-.04,'#53675c'); bottle.rotateX(Math.PI/2)
        }
      }
      box(.93,.84,.034,0,.079,.465,k.glass)
      box(.023,.63,.019,.40,.18,.486,chrome)
      display(.17,.95,.25)
      return true
    case 'washertop':
    case 'washertwin':
    case 'shoewasher': {
      body()
      box(.94,.087,.23,0,.913,-.35,light)
      for (const x of [-.29,0,.29]) knob(x,.921,-.25)
      if (type === 'washertwin'){
        box(.51,.038,.59,-.186,.983,.09,glass)
        box(.321,.038,.57,.284,.983,.11,light)
        box(.20,.007,.042,.27,1.02,.37,metal)
      } else {
        box(.81,.039,.67,0,.983,.05,type === 'shoewasher' ? light : glass)
        box(.34,.018,.066,0,.98,.392,metal)
        if(type === 'shoewasher') vent(0,.11,.57,3)
      }
      return true
    }
    case 'washerslim':
    case 'washercombo':
    case 'washerwall':
      if(type === 'washerwall'){
        group.position.y = 1.13
        sphere(.49,.5,.48,0,.5,-.01)
      } else body()
      drum(0,.47,.466,Math.min(w,.6)*.32)
      display(.26,.85,type === 'washercombo' ? .34 : .22)
      knob(0,.854)
      if(type === 'washercombo') box(.26,.039,.025,-.27,.849,.49,chrome)
      return true
    case 'inductionbuilt':
    case 'inductionportable':
    case 'freestandingrange': {
      const range = type === 'freestandingrange'
      if(range) body()
      else group.position.y = .86
      box(1,range ? .045 : .90,1,0,range ? .955 : 0,0,panel)
      const zones = type === 'inductionportable' ? [[0,-.11]] : [[-.23,-.235],[.23,-.235],[-.23,.21],[.23,.21]]
      for(const [x,z] of zones){
        const radius = Math.min(w,d)*(zones.length === 1 ? .31 : .153)
        cylinder(radius,range ? .004 : .085,x,range ? 1 : .9,z,chrome)
        cylinder(radius*.93,range ? .008 : .088,x,range ? 1 : .9,z,'#39474a')
      }
      if(range){
        door(-.48,.48,.12,.79,'horizontal',panel)
        box(.79,.41,.012,0,.235,.497,glass)
        for(const x of [-.31,-.10,.11,.32]) knob(x,.851)
      } else box(.28,.012,.14,0,.91,.411,'#789895')
      return true
    }
    case 'counteroven':
    case 'steamoven':
    case 'dishwashercounter':
    case 'dishwasherdrawer':
      if (type === 'counteroven' || type === 'dishwashercounter') group.position.y = .86
      body()
      box(.94,.17,.042,0,.819,.466,c)
      door(-.479,.479,.077,.818,'horizontal',type.startsWith('dishwasher') ? light : panel)
      if(!type.startsWith('dishwasher')){
        box(type === 'steamoven' ? .81 : .71,.42,.021,-.036,.22,.492,glass)
        box(.55,.014,.028,-.03,.27,.498,chrome)
      }
      if(type === 'counteroven') for(const y of [.32,.49,.66]) knob(.407,y)
      display(.15,.871)
      return true
    case 'airfryer':
      group.position.y = .86
      sphere(.49,.49,.48,0,.5,0)
      box(.74,.43,.34,0,.099,.301,dark)
      box(.13,.30,.096,0,.116,.461,metal)
      display(0,.714,.37)
      return true
    case 'sidehood':
    case 'islandhood':
      group.position.y = Math.max(1.41,ceiling-height-(type === 'sidehood' ? .48 : 0))
      box(.34,.66,.45,0,.34,-.22)
      if(type === 'sidehood'){
        const visor = box(1,.59,.13,0,0,.123,panel)
        visor.rotation.x = -.57
        box(.55,.026,.057,0,.153,.366,'#e0dbbd')
      } else {
        box(1,.14,1,0,0,0)
        box(.75,.024,.53,0,.005,.03,dark)
        box(.75,.019,.044,0,.003,.39,'#dfd9bd')
      }
      return true
    case 'purifierunder':
      body()
      box(.11,.82,.04,-.29,.091,.47,chrome)
      for(const x of [-.27,.27]) rod([x,.94,-.31],[x,1.21,-.34],.008, x<0 ? '#7287a1' : '#9f7f70')
      display(.16,.76,.34)
      return true
    case 'accassette':
      group.position.y = ceiling-height
      box(.82,.85,.82,0,.15,0)
      box(1,.15,1,0,0,0,light)
      box(.68,.025,.68,0,-.018,0,metal)
      for(const x of [-.43,.43]) box(.09,.029,.80,x,-.02,0,dark)
      for(const z of [-.43,.43]) box(.8,.029,.09,0,-.02,z,dark)
      for(let i=0;i<10;i++) box(.60,.012,.029,0,-.028,-.29+i*.064,chrome)
      return true
    case 'acoutdoor': {
      body()
      const r = Math.min(w*.29,height*.36)
      const grille = cylinder(r,.018,-.16,.532,.467,panel); grille.rotateX(Math.PI/2)
      for(let i=0;i<11;i++){
        const y = (i/10-.5)*r*1.88
        box(2*Math.sqrt(r*r-y*y)/w,.011,.013,-.16,.54+y/height,.49,chrome)
      }
      vent(.30,.27,.30,12)
      return true
    }
    case 'towerfan':
    case 'humidifier':
      cylinder(Math.min(w,d)*.49,.11,0,0,0,dark)
      if(type === 'towerfan'){
        const radius = Math.min(w,d)*.28
        cylinder(radius,.86,0,.11,0)
        for(let i=0;i<23;i++) box(.37,.008,.017,0,.24+i*.026,radius/d,metal)
      } else {
        cylinder(w*.42,.66,0,.11,0,c,w*.48)
        cylinder(w*.375,.22,0,.77,0,light)
        cylinder(.020,.016,0,.986,0,metal)
        knob(0,.2,.437)
      }
      return true
    case 'oilheater':
      for(let i=0;i<8;i++) box(.068,.91,.78,-.435+i*.112,.09,0,c)
      box(.16,.84,.8,.419,.093,0,light)
      for(const x of [-.37,.37]) box(.12,.073,1,x,0,0,metal)
      return true
    case 'waterheatergas':
      group.position.y = 1.28
      body()
      display(0,.62,.30)
      vent(0,.789,.72,5)
      cylinder(.047,.23,0,.91,-.08,chrome)
      return true
    case 'waterheaterfloor':
      cylinder(Math.min(w,d)*.49,.95,0,.03,0)
      cylinder(Math.min(w,d)*.39,.039,0,.962,0,light)
      display(0,.54,.36)
      return true
    case 'vacuumdock':
      box(.91,.96,.56,0,0,-.22)
      box(.81,.055,.41,0,0,.272,dark)
      cylinder(w*.361,.16,0,.051,.236,light)
      cylinder(w*.10,.032,0,.211,.144,metal)
      display(0,.833)
      return true
    case 'stickvacuum':
      box(.92,.045,.73,0,0,.10,metal)
      rod([0,.043,.23],[.04,.79,-.32],.020,chrome)
      sphere(.255,.078,.18,.035,.832,-.34)
      rod([.04,.84,-.33],[.04,.98,-.29],.022)
      rod([.04,.98,-.29],[.04,.97,.12],.022)
      return true
    case 'monitor':
      group.position.y = .75
      box(.50,.065,.74,0,0,0,metal)
      box(.13,.35,.16,0,.06,-.14,metal)
      box(1,.64,.22,0,.36,-.12,c)
      box(.94,.568,.020,0,.403,-.002,panel)
      return true
    case 'soundbar':
      box(1,1,.96)
      box(.96,.83,.035,0,.09,.481,metal)
      for(const x of [-.37,-.20,.20,.37]) {
        const speaker = cylinder(.025,.055,x,.45,.49,panel); speaker.rotateX(Math.PI/2)
      }
      return true
    default: return false
  }
}
