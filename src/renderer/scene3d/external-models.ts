import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { AssetDimensions, AssetYaw, ModelAsset } from '../../shared/assets'
import { assetRecords } from '../core/asset-library'

const models = new Map<string, THREE.Group>()
const pending = new Map<string, Promise<THREE.Group | undefined>>()
const loader = new GLTFLoader()
let onLoad: (ref: string) => void = () => {}
export function onExternalModelLoad(callback: (ref: string) => void) { onLoad = callback }

export async function parseModel(bytes: Uint8Array) {
  // Parse an in-memory GLB. All buffers and images are validated as embedded.
  const { scene } = await loader.parseAsync(new Uint8Array(bytes).buffer, '')
  let hasMesh = false
  scene.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return
    hasMesh = true
    node.castShadow = node.receiveShadow = true
    node.userData.sharedAssetGeometry = true
  })
  if (!hasMesh) throw new Error('The default GLB scene contains no mesh')
  try { orientedBounds(scene, 0) } catch (error) { disposeDraft(scene); throw error }
  return scene
}

const modelBounds = new WeakMap<THREE.Group, Map<AssetYaw, { bounds: THREE.Box3; size: THREE.Vector3 }>>()

function orientedBounds(scene: THREE.Group, yaw: AssetYaw) {
  let rotations = modelBounds.get(scene)
  if (!rotations) modelBounds.set(scene, rotations = new Map())
  const cached = rotations.get(yaw)
  if (cached) return cached
  const group = new THREE.Group()
  group.rotation.y = yaw * Math.PI / 180
  group.add(scene.clone(true))
  const bounds = new THREE.Box3().setFromObject(group, true)
  const size = bounds.getSize(new THREE.Vector3())
  if (bounds.isEmpty() || ![size.x, size.y, size.z].every(axis => Number.isFinite(axis) && axis > 0.000001)) {
    throw new Error('The model must have positive width, depth and height')
  }
  const result = { bounds, size }
  rotations.set(yaw, result)
  return result
}

export function modelDimensions(scene: THREE.Group): AssetDimensions {
  const { size } = orientedBounds(scene, 0)
  return [size.x, size.z, size.y].map(axis => Math.max(1, Math.round(axis * 1000))) as AssetDimensions
}

const tinted = new WeakMap<THREE.Material, Map<string, THREE.Material>>()
function tint(material: THREE.Material, color: string) {
  if (!(material instanceof THREE.MeshStandardMaterial) && !(material instanceof THREE.MeshBasicMaterial)) return material
  let variants = tinted.get(material)
  if (!variants) tinted.set(material, variants = new Map())
  let variant = variants.get(color)
  if (!variant) {
    variant = material.clone()
    ;(variant as THREE.MeshStandardMaterial).color.multiply(new THREE.Color(color))
    variants.set(color, variant)
  }
  return variant
}

export function scaledModel(scene: THREE.Group, [w, d, h]: AssetDimensions, yaw: AssetYaw = 0, lift = 0, color?: string) {
  const source = scene.clone(true)
  if (color) source.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return
    node.material = Array.isArray(node.material) ? node.material.map(mat => tint(mat, color)) : tint(node.material, color)
  })
  const oriented = new THREE.Group()
  oriented.rotation.y = yaw * Math.PI / 180
  oriented.add(source)
  const { bounds, size } = orientedBounds(scene, yaw)
  const center = bounds.getCenter(new THREE.Vector3())
  oriented.position.set(-center.x, -bounds.min.y, -center.z)
  const scaled = new THREE.Group()
  scaled.scale.set(w / (size.x * 1000), h / (size.y * 1000), d / (size.z * 1000))
  scaled.position.y = lift / 1000
  scaled.add(oriented)
  return scaled
}

export function loadExternalModel(ref: string) {
  const scene = models.get(ref)
  if (scene) return Promise.resolve(scene)
  let request = pending.get(ref)
  if (!request) {
    request = window.desktop!.assets.model(ref).then(async bytes => {
      if (!bytes) return
      const scene = await parseModel(bytes)
      models.set(ref, scene)
      onLoad(ref)
      return scene
    }).catch(error => {
      console.warn('Unable to load asset model', ref, error)
      return undefined
    })
    pending.set(ref, request)
  }
  return request
}

export function renderExternalModel(ref: string | undefined, dimensions: AssetDimensions, color: string) {
  if (!ref) return
  const item = assetRecords.get(ref)?.item as ModelAsset | undefined
  if (!item?.model) return
  const scene = models.get(ref)
  if (scene) return scaledModel(scene, dimensions, item.yaw, item.lift, color !== item.color ? color : undefined)
  void loadExternalModel(ref)
}

export function disposeDraft(scene: THREE.Group) {
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  scene.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return
    node.geometry.dispose()
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) materials.add(mat)
  })
  for (const mat of materials) {
    for (const value of Object.values(mat)) if (value instanceof THREE.Texture) textures.add(value)
    mat.dispose()
  }
  for (const texture of textures) {
    texture.dispose()
    const source = texture.source.data
    if (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) source.close()
  }
}
