import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { stairTypes } from '../core/catalog'
import { catalogCards, desktopArchitectureObjects } from '../core/asset-library'
import { loadExternalModel, releaseExternalModel } from './external-models'
import type { ArchAsset } from '../core/data'
import type { LibItem } from '../core/types'
import { furniturePreviewModel } from './index'

export type PreviewAsset = LibItem | ArchAsset

function architectureModel(asset: ArchAsset) {
  const object = desktopArchitectureObjects.get(asset.key)
  if (object) return furniturePreviewModel(object)
  const group = new THREE.Group()
  const wallColors = { e: '#b7a990', b: '#838d8e', n: '#d1c6b6', low: '#d9caab' }
  function box(w: number, h: number, d: number, x: number, y: number, z: number, color: string, opacity = 1) {
    if (h <= 0) return
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),
      new THREE.MeshStandardMaterial({ color, opacity, transparent: opacity < 1, depthWrite: opacity === 1 }))
    mesh.position.set(x,y+h/2,z)
    group.add(mesh)
  }
  if (asset.wall) {
    const { kind, thickness, height } = asset.wall
    const color = wallColors[kind]
    box(2.8,height/1000,thickness/1000,0,0,0,color)
    box(.66,height/1000,thickness/1000,1.4-thickness/2000,0,.33,color)
  } else if (asset.opening) {
    const { kind, width, leaf, sill, head, fullHeight } = asset.opening
    const w = width/1000, s = (sill ?? 0)/1000, h = fullHeight ? 2.8 : (head ?? (kind === 'slide' ? 2400 : 2100))/1000
    const color = '#beb4a4', pier = .32, t = .22
    for (const x of [-1,1]) box(pier,2.8,t,x*(w+pier)/2,0,0,color)
    box(w,2.8-h,t,0,h,0,color)
    box(w,s,t,0,0,0,color)
    if (kind === 'window' || kind === 'slide'){
      const frame = '#626d6b'
      box(w,h-s,.026,0,s,0,'#8cb9c3',.44)
      for (const x of [-w/2+.023,0,w/2-.023]) box(.046,h-s,.05,x,s,0,frame)
      for (const y of [s,h-.043]) box(w,.043,.05,0,y,0,frame)
    } else if (kind === 'door' && leaf !== false){
      const door = new THREE.Group()
      door.position.x = -w/2
      door.rotation.y = -.54
      for (const [pw,ph,pd,x,y,z,color] of [
        [w-.035,h-.045,.034,w/2,h/2,0,'#a3815f'],
        [.115,.045,.044,w-.12,h*.48,.027,'#494f50'],
      ] as const){
        const item = new THREE.Mesh(new THREE.BoxGeometry(pw,ph,pd),new THREE.MeshStandardMaterial({color}))
        item.position.set(x,y,z)
        door.add(item)
      }
      group.add(door)
    }
  } else if (asset.key === 'room') {
    box(2.85,.12,2.38,0,0,0,'#c1ab90')
    for (const x of [-1.37,1.37]) box(.11,.65,2.38,x,.12,0,'#ad9a85')
    box(2.66,.65,.11,0,.12,-1.135,'#ad9a85')
    box(.70,.65,.11,-.98,.12,1.135,'#ad9a85')
    box(.70,.65,.11,.98,.12,1.135,'#ad9a85')
  } else {
    for (const x of [-1,1]) box(.64,.205,2.30,x*.88,0,0,'#c6ac8c')
    for (const z of [-1,1]) box(1.12,.205,.53,0,0,z*.885,'#c6ac8c')
  }
  return group
}

const WIDTH = 212, HEIGHT = 144
let renderer: THREE.WebGLRenderer | undefined
const scene = new THREE.Scene()
const camera = new THREE.OrthographicCamera()
scene.add(new THREE.HemisphereLight('#fff4e3','#aeb6b5',.93))
for (const [x,y,z,intensity] of [[1,7,5,1.9],[-4,3,-4,.9]]) {
  const light = new THREE.DirectionalLight('#fff9f2',intensity)
  light.position.set(x,y,z)
  scene.add(light)
}

export async function renderLibraryPreview(asset: PreviewAsset, canRender: () => boolean): Promise<string | undefined> {
  const object = Array.isArray(asset) ? undefined : desktopArchitectureObjects.get(asset.key)
  const tuple = Array.isArray(asset) ? asset : object
  const record = tuple && catalogCards.get(tuple)
  if (record?.item.kind === 'object' && record.item.model && !await loadExternalModel(record.ref)) {
    throw new Error('Could not load model preview')
  }
  if (!canRender()) return
  const model = Array.isArray(asset) ? furniturePreviewModel(asset) : architectureModel(asset)
  const type = tuple?.[0] ?? (asset as ArchAsset).key
  try {
    return encodePreview(drawModelPreview(model,type))
  } finally {
    model.traverse(node => {
      releaseExternalModel(node)
      if (!(node instanceof THREE.Mesh)) return
      if (!node.userData.sharedAssetGeometry) node.geometry.dispose()
      if (!tuple) (node.material as THREE.Material).dispose()
    })
  }
}

function encodePreview(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve,reject) => {
    canvas.toBlob(blob => {
      if (!blob){ reject(new Error('Could not encode model preview')); return }
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    })
  })
}

export function renderModelPreview(model: THREE.Group, type = '', showGround = false): string {
  return drawModelPreview(model,type,showGround).toDataURL()
}

function drawModelPreview(model: THREE.Group, type: string, showGround = false) {
  if (!renderer){
    renderer = new THREE.WebGLRenderer({alpha:true, antialias:true})
    renderer.setSize(WIDTH,HEIGHT,false)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.02
    const pmrem = new THREE.PMREMGenerator(renderer)
    const room = new RoomEnvironment()
    scene.environment = pmrem.fromScene(room,.04).texture
    room.dispose()
    pmrem.dispose()
  }
  const bounds = new THREE.Box3().setFromObject(model,true)
  const grid = showGround ? new THREE.GridHelper(1.22 * Math.max(bounds.max.x-bounds.min.x,bounds.max.z-bounds.min.z), 8, 0x9c8877, 0xc1aea0) : null
  if (grid) {
    bounds.min.y = Math.min(0,bounds.min.y)
    bounds.max.y = Math.max(0,bounds.max.y)
  }
  const center = bounds.getCenter(new THREE.Vector3())
  const original = model.position.clone()
  model.position.sub(center)
  scene.add(model)
  if (grid) {
    grid.position.copy(center).negate()
    scene.add(grid)
  }
  try {
    const stair = stairTypes.has(type) || type === 'entrysteps' || type === 'ramp'
    const cameraY = ['accassette','bathheater'].includes(type) ? -3.8 : type === 'tv' ? 2.4 : 4.2
    camera.position.set(stair ? 5.4 : 4, cameraY, stair ? -6.1 : 6.6).normalize().multiplyScalar(12)
    camera.lookAt(0,0,0)
    camera.updateMatrixWorld(true)
    const extent = new THREE.Vector2()
    const corner = new THREE.Vector3()
    for (const x of [bounds.min.x,bounds.max.x]) for (const y of [bounds.min.y,bounds.max.y]) for (const z of [bounds.min.z,bounds.max.z]) {
      corner.set(x,y,z).sub(center).applyMatrix4(camera.matrixWorldInverse)
      extent.x = Math.max(extent.x,Math.abs(corner.x))
      extent.y = Math.max(extent.y,Math.abs(corner.y))
    }
    const aspect = WIDTH/HEIGHT
    const halfHeight = Math.max(extent.y,extent.x/aspect)*1.12
    Object.assign(camera,{ left:-halfHeight*aspect, right:halfHeight*aspect, top:halfHeight, bottom:-halfHeight, near:.01, far:35 })
    camera.updateProjectionMatrix()
    renderer.render(scene,camera)
    return renderer.domElement
  } finally {
    scene.remove(model)
    model.position.copy(original)
    if (grid) { scene.remove(grid); grid.dispose() }
  }
}
