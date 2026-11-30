import { readFile, writeFile } from 'node:fs/promises'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { readAssetManifest, validateGlb, writeAssetPack } from '../src/shared/asset-codec.ts'

// GLTFExporter uses FileReader to combine Blob chunks in browser builds.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend?.()
  }
}

const white = '#eeebe3'
const dark = '#373433'
const birch = '#c9a779'

function modelKit(item) {
  const group = new THREE.Group()
  group.name = item.en
  const [w, d, h] = item.dimensions.map(n => n / 1000)
  const c = item.color
  const mats = new Map()
  const material = color => {
    if (!mats.has(color)) mats.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.76 }))
    return mats.get(color)
  }
  function add(geo, x, y, z, color) {
    const obj = new THREE.Mesh(geo, material(color))
    obj.position.set(x, y, z)
    group.add(obj)
    return obj
  }
  function box(width, height, depth, x, bottom, z, color = c, round = 0) {
    const geo = round ? new RoundedBoxGeometry(width, height, depth, 2, round)
      : new THREE.BoxGeometry(width, height, depth)
    return add(geo, x, bottom + height / 2, z, color)
  }
  function rod(from, to, radius, color = c, tapered = radius, sides = 12) {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const mid = a.clone().lerp(b, 0.5)
    const obj = add(new THREE.CylinderGeometry(radius, tapered, a.distanceTo(b), sides), mid.x, mid.y, mid.z, color)
    obj.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), b.sub(a).normalize())
    return obj
  }
  function strip(x, path, width, color) {
    const centerline = new THREE.CatmullRomCurve3(path.map(([y,z]) => new THREE.Vector3(x,y,z)))
    const p = new THREE.Vector3()
    const t = new THREE.Vector3()
    const positions = [], indices = []
    const steps = 24
    for (let i=0; i<=steps; i++) {
      centerline.getPoint(i/steps,p)
      centerline.getTangent(i/steps,t)
      for (const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
        positions.push(p.x+u*width/2,p.y-t.z*v*.01,p.z+t.y*v*.01)
      }
      if (i) for (let face=0;face<4;face++) {
        const a=(i-1)*4+face,b=(i-1)*4+(face+1)%4
        indices.push(a,b,a+4,b,b+4,a+4)
      }
    }
    indices.push(0,2,1,0,3,2,steps*4,steps*4+1,steps*4+2,steps*4,steps*4+2,steps*4+3)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
    geo.setIndex(indices); geo.computeVertexNormals()
    add(geo,0,0,0,color)
  }
  function casework(width=w, height=h, depth=d, x=0, y=0, z=0, t=.018, back=true, color=c) {
    for (const side of [-1,1]) box(t,height,depth,x+side*(width-t)/2,y,z,color)
    for (const y2 of [y,y+height-t]) box(width-2*t,t,depth,x,y2,z,color)
    if (back) box(width-2*t,height-2*t,.006,x,y+t,z-depth/2+.008,color)
  }
  function feet(top, side=.045, color=c) {
    for (const x of [-1,1]) for (const z of [-1,1]) box(side,top,side,x*(w/2-side*.6),0,z*(d/2-side*.6),color,.003)
  }
  return {group,w,d,h,c,box,rod,strip,casework,feet}
}

const shapes = {
  grid(k, columns, rows) {
    const {w,d,h,box,casework}=k
    const rim=columns===1?.018:.037
    casework(w,h,d,0,0,0,rim,columns===1)
    for (let col=1;col<columns;col++) box(.016,h-2*rim,d-.008,-w/2+rim+(w-2*rim)*col/columns,rim,0)
    for (let row=1;row<rows;row++) box(w-2*rim,.016,d-.008,0,rim+(h-2*rim)*row/rows,0)
  },
  bookcase({w,d,h,box,casework}, shelves) {
    casework()
    box(w-.036,.065,.02,0,.018,d/2-.014)
    for (let i=1;i<=shelves;i++) box(w-.04,.019,d-.024,0,.065+(h-.09)*i/(shelves+1),0)
  },
  media({w,d,h,box,casework,feet}) {
    casework(w,h-.016,d,0,.016,0,.018)
    feet(.016,.035,dark)
    for (const x of [-w/6,w/6]) box(.018,h-.052,d-.018,x,.033,0)
    box(w-.036,.017,d-.028,0,.197,0)
  },
  bins({w,d,h,box,casework}) {
    casework(w,h,d,0,0,0,.022,false)
    const colors=['#a3a9a1','#d5d0bf','#b9cad0','#d5d0bf']
    for (const [i,y] of [.062,.292,.506,.690].entries()) {
      const tall=i<2?.195:.135
      const color=colors[i]
      box(w-.063,.014,d-.025,0,y,0,color)
      for (const x of [-1,1]) box(.013,tall,d-.025,x*(w-.076)/2,y,0,color)
      for (const z of [-1,1]) box(w-.063,tall,.013,0,y,z*(d-.038)/2,color,.004)
      box(w-.045,.021,.027,0,y+tall,d/2-.014,color,.004)
    }
  },
  bed({w,d,h,box,c}) {
    box(w,h,.066,0,0,-d/2+.033,c,.004)
    box(w,.38,.065,0,0,d/2-.0325,c,.004)
    for (const sign of [-1,1]) box(.039,.16,d-.112,sign*(w/2-.022),.21,.005,c,.005)
    for (let i=0;i<15;i++) box(w-.092,.021,.062,0,.315,-d*.43+i*d*.061,birch)
  },
  drawers({w,d,h,box,casework}, count, pulls) {
    casework(w,h,d-.023,0,0,-.0115)
    const step=(h-.052)/count
    for (let i=0;i<count;i++) {
      const y=.024+i*step
      box(w-.029,step-.006,.022,0,y,d/2-.011,undefined,.002)
      if (pulls) box(w*.30,.016,.003,0,y+step*.73,d/2-.0015,dark,.001)
      else box(w-.054,.011,.004,0,y+step-.016,d/2-.003,'#aca89e')
    }
  },
  wardrobe({w,d,casework,box}) {
    casework()
    box(w-.038,.019,d-.018,0,.085,-.004)
    box(w-.038,.070,.018,0,.016,d/2-.023)
  },
  nightstand({w,d,h,box}) {
    for (const x of [-w/2+.01,w/2-.01]) box(.02,h,d,x,0,0)
    box(w-.04,.02,d,0,h-.02,0)
    box(w-.04,.024,d-.019,0,.083,0)
    box(w-.04,.143,d-.029,0,.344,0,'#d1d0c9')
    box(w-.049,.017,.01,0,.44,d/2-.002,'#6e6960',.004)
  },
  sofa({w,d,box,feet,c}, seats) {
    const arm=.15, usable=w-2*arm, pad=usable/seats
    feet(.055,.047,dark)
    box(w-.02,.27,d-.05,0,.06,0,c,.034)
    for (const x of [-1,1]) box(arm,.62,d-.05,x*(w-arm)/2,.06,0,c,.033)
    box(usable,.62,.18,0,.06,-d/2+.092,c,.042)
    for (let i=0;i<seats;i++) {
      const x=-usable/2+pad*(i+.5)
      box(pad-.009,.156,.62,x,.324,.154,c,.042)
      const back=box(pad-.008,.362,.158,x,.46,-.302,c,.048)
      back.rotation.x=-.18
      box(pad-.07,.009,.01,x,.41,.459,c,.004)
    }
  },
  poang({w,d,box,strip,rod,c}) {
    for (const side of [-1,1]) {
      const x=side*(w/2-.032)
      strip(x,[[.025,-d*.43],[.024,d*.27],[.140,d*.45],[.36,d*.44],[.565,d*.27],[.59,-d*.22]],.055,birch)
      strip(x,[[.37,d*.34],[.35,-d*.10],[.55,-d*.26],[.92,-d*.46]],.037,birch)
    }
    rod([-w*.43,.085,.12],[w*.43,.085,.12],.017,birch)
    const seat=box(.551,.085,.51,0,.338,.077,c,.025); seat.rotation.x=-.11
    const back=box(.551,.632,.08,0,.36,-.249,c,.026); back.rotation.x=-.36
    const pillow=box(.54,.119,.086,0,.846,-.33,c,.03); pillow.rotation.x=-.36
  },
  wing({w,d,h,box,rod,c}) {
    for (const sx of [-1,1]) for (const sz of [-1,1]) rod([sx*w*.40,.01,sz*d*.33],[sx*w*.35,.26,sz*d*.30],.029,birch,.018)
    box(w-.04,.28,d-.10,0,.23,.01,c,.07)
    box(w*.62,.128,.60,0,.36,.137,c,.045)
    const b=box(w*.70,h-.30,.205,0,.30,-.328,c,.07); b.rotation.x=-.18
    for (const sx of [-1,1]) {
      box(.16,.27,d*.71,sx*(w-.16)/2,.305,.062,c,.068)
      const wing=box(.117,.31,.27,sx*w*.365,.655,-.254,c,.054); wing.rotation.y=sx*.12
    }
  },
  lack({w,d,h,box,feet}, shelf) {
    box(w,.05,d,0,h-.05,0,undefined,.003)
    feet(h-.05,.047)
    if (shelf) box(w-.096,.022,d-.095,0,.137,0)
  },
  micke({w,d,h,box,rod,casework}, storage) {
    box(w,.024,d,0,h-.024,0)
    const side=storage?.295:.055
    casework(side,.717,d-.03,w/2-side/2-.008,0,-.01,.016,storage)
    if (storage) box(side-.031,.526,.021,w/2-side/2-.008,.037,d/2-.012)
    for (const z of [-d*.44,d*.44]) rod([-w*.465,.007,z],[-w*.465,h-.027,z],.012,dark,.012,4)
    box(.024,.021,d-.025,-w*.465,.026,0,dark)
    box(w-side-.039,.09,.377,-side/2,h-.115,.048)
    box(w-side-.045,.079,.022,-side/2,h-.110,d/2-.011)
    rod([w*.33,h-.005,-d*.36],[w*.33,h-.001,-d*.36],.02,dark)
  },
  alexDesk(k) {
    const {w,d,h,box,rod}=k
    box(w,.03,d,0,h-.03,0)
    const sub=.36
    const x=w/2-sub/2-.016
    k.casework(sub,h-.031,d-.034,x,0,-.008)
    for (let i=0;i<5;i++) {
      box(sub-.026,.126,.022,x,.028+i*.133,d/2-.019)
      box(.12,.015,.004,x,.117+i*.133,d/2-.007,dark)
    }
    for (const z of [-d*.41,d*.41]) rod([-w*.445,.004,z],[-w*.445,h-.03,z],.028,white)
  },
  linnmon({w,d,h,box,rod}) {
    box(w,.035,d,0,h-.035,0,undefined,.005)
    for (const sx of [-1,1]) for (const sz of [-1,1]) rod([sx*w*.445,.005,sz*d*.40],[sx*w*.445,h-.035,sz*d*.40],.025,dark)
  },
  norden({w,d,h,box,rod,casework}) {
    const fixed=.26
    casework(fixed,h-.027,d-.13,0,0,0,.026)
    for (let i=0;i<3;i++) for (const z of [-1,1]) {
      box(fixed-.055,.193,.03,0,.047+i*.225,z*(d/2-.067))
      rod([0,.190+i*.225,z*(d/2-.048)],[0,.217+i*.225,z*(d/2-.048)],.014,'#847453')
    }
    box(fixed-.002,.026,d,0,h-.026,0,undefined,.006)
    box(w-fixed-.004,.026,d,-fixed/2-(w-fixed)/2,h-.026,0,undefined,.006)
    box(.026,h-.066,d,.145,.032,0,undefined,.006)
    for (const x of [-w/2+.052,-.145]) box(.052,h-.027,.048,x,0,d*.43)
  },
  lisabo({w,d,h,box,rod}) {
    box(w,.031,d,0,h-.031,0,undefined,.012)
    for (const x of [-1,1]) for (const z of [-1,1]) {
      rod([x*w*.445,.004,z*d*.407],[x*w*.404,h-.028,z*d*.345],.033,undefined,.018)
    }
  },
  chair({w,d,h,c,box,rod}, variant) {
    const steel=variant==='teodores'
    const cross=variant==='ingolf'
    const color=steel?'#d9d7d1':c
    box(w*(steel?.88:1),.047,d*.75,0,.406,.052,c,.016)
    for (const sx of [-1,1]) {
      const x=sx*w*.45
      rod([x,.005,d*.444],[x*.86,.416,d*.345],steel?.013:.020,color,steel?.012:.015,steel?12:4)
      rod([x,.005,-d*.445],[x*.89,.434,-d*.265],steel?.013:.022,color,steel?.012:.017,steel?12:4)
      rod([x*.89,.434,-d*.265],[x*.92,h-.029,-d*.461],steel?.013:.022,color,undefined,steel?12:4)
      if (cross) rod([x,.169,-d*.353],[x,.169,d*.360],.012,c,undefined,4)
    }
    box(w*(steel?.88:1),cross?.10:.139,.031,0,h-(cross?.10:.139),-d*.447,c,.014)
    if (cross) for (const sign of [-1,1]) {
      rod([sign*w*.35,.51,-d*.305],[-sign*w*.35,h-.102,-d*.44],.017,c,undefined,4)
    }
  }
}

const source = JSON.parse(await readFile(new URL('../assets/sources/ikea.json',import.meta.url),'utf8'))
const exporter = new GLTFExporter()
const models = new Map()
const items = []
for (const {shape,args,...item} of source) {
  const kit=modelKit(item)
  shapes[shape](kit,...args)
  // Normalize the original simplified geometry to the page's exact footprint.
  const bounds=new THREE.Box3().setFromObject(kit.group,true)
  const center=bounds.getCenter(new THREE.Vector3())
  const extent=bounds.getSize(new THREE.Vector3())
  kit.group.position.set(-center.x,-bounds.min.y,-center.z)
  const root=new THREE.Group()
  root.scale.set(kit.w/extent.x,kit.h/extent.y,kit.d/extent.z)
  root.add(kit.group)
  const glb=new Uint8Array(await exporter.parseAsync(root,{binary:true,trs:true}))
  validateGlb(glb)
  const model=`models/${item.id}.glb`
  items.push({...item,model})
  models.set(model,glb)
}
const manifest = readAssetManifest({
  format:'lihome-assets',schemaVersion:1,id:'lihome.ikea',version:1,
  zh:'宜家常用家具',en:'IKEA Essentials',items
})
await writeFile(new URL('../assets/packs/ikea.lihome-assets',import.meta.url),writeAssetPack(manifest,item=>models.get(item.model)))
console.log(`Built ${items.length} IKEA models`)
