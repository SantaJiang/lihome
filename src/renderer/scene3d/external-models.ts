import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { AssetDimensions, AssetYaw, ModelAsset } from '../../shared/assets'
import { assetRecords } from '../core/asset-library'

import { ModelCache } from './model-cache'

const models = new ModelCache<THREE.Group>(96 * 1024 * 1024, 64, disposeDraft)
const pending = new Map<string, Promise<boolean>>()
const retryAfter = new Map<string, number>()
const instanceReleases = new WeakMap<THREE.Object3D, () => void>()
const derivedMaterials = new WeakMap<THREE.Material, Set<THREE.Material>>()
const externalClips = new WeakMap<THREE.Material, Map<THREE.Plane, THREE.Material>>()
let trimFrame = 0

function scheduleTrim() {
  if (trimFrame) return
  trimFrame = requestAnimationFrame(() => {
    trimFrame = 0
    models.trim()
  })
}

export function releaseExternalModel(node: THREE.Object3D) {
  const release = instanceReleases.get(node)
  if (!release) return
  instanceReleases.delete(node)
  release()
}

export function externalClippedMaterial(source: THREE.Material, plane: THREE.Plane) {
  const owned = derivedMaterials.get(source)
  if (!owned) return
  let clips = externalClips.get(source)
  if (!clips) externalClips.set(source, clips = new Map())
  let material = clips.get(plane)
  if (!material) {
    material = source.clone()
    material.clippingPlanes = [plane]
    material.clipShadows = true
    material.side = THREE.DoubleSide
    clips.set(plane, material)
    owned.add(material)
  }
  return material
}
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
  try {
    if (!hasMesh) throw new Error('The default GLB scene contains no mesh')
    orientedBounds(scene, 0)
  } catch (error) {
    disposeDraft(scene)
    throw error
  }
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

export function scaledModel(scene: THREE.Group, [w, d, h]: AssetDimensions, yaw: AssetYaw = 0, lift = 0) {
  const source = scene.clone(true)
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
  if (models.has(ref)) return Promise.resolve(true)
  const existing = pending.get(ref)
  if (existing) return existing
  if (performance.now() < (retryAfter.get(ref) ?? 0)) return Promise.resolve(false)

  const request = Promise.resolve().then(() => window.desktop!.assets.model(ref)).then(async bytes => {
    if (!bytes) throw new Error('Model bytes are unavailable')
    const scene = await parseModel(bytes)
    const resources = modelResources(scene)
    for (const material of resources.materials) derivedMaterials.set(material, new Set())
    models.add(ref, scene, estimateBytes(resources))
    retryAfter.delete(ref)
    // Hold newly loaded resources until the scene refresh and any preview callback can acquire them.
    const loaded = models.acquire(ref)!
    try { onLoad(ref) } finally {
      requestAnimationFrame(() => {
        loaded.release()
        scheduleTrim()
      })
    }
    return true
  }).catch(error => {
    if (retryAfter.size >= 128) retryAfter.delete(retryAfter.keys().next().value!)
    retryAfter.set(ref, performance.now() + 2000)
    console.warn('Unable to load asset model', ref, error)
    return false
  }).finally(() => pending.delete(ref))
  pending.set(ref, request)
  return request
}

export function renderExternalModel(ref: string | undefined, dimensions: AssetDimensions, color: string) {
  if (!ref) return
  const item = assetRecords.get(ref)?.item as ModelAsset | undefined
  if (!item?.model) return
  const lease = models.acquire(ref)
  if (!lease) {
    void loadExternalModel(ref)
    return
  }
  const tints = new Map<THREE.Material, THREE.Material>()
  const dispose = () => {
    for (const material of tints.values()) disposeMaterial(material)
    lease.release()
    scheduleTrim()
  }
  try {
    const instance = scaledModel(lease.value, dimensions, item.yaw, item.lift)
    if (color !== item.color) {
      const tint = (material: THREE.Material) => {
        if (!(material instanceof THREE.MeshStandardMaterial) && !(material instanceof THREE.MeshBasicMaterial)) return material
        const existing = tints.get(material)
        if (existing) return existing
        const variant = material.clone()
        variant.color.multiply(new THREE.Color(color))
        derivedMaterials.set(variant, new Set())
        tints.set(material, variant)
        return variant
      }
      instance.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return
        node.material = Array.isArray(node.material) ? node.material.map(tint) : tint(node.material)
      })
    }
    instanceReleases.set(instance, dispose)
    return instance
  } catch (error) {
    dispose()
    throw error
  }
}

function modelResources(scene: THREE.Group) {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  const skeletons = new Set<THREE.Skeleton>()
  scene.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return
    geometries.add(node.geometry)
    if (node instanceof THREE.SkinnedMesh) skeletons.add(node.skeleton)
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) materials.add(mat)
  })
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value)
  }
  return { geometries, materials, textures, skeletons }
}

function estimateBytes({ geometries, textures }: ReturnType<typeof modelResources>) {
  const buffers = new Set<ArrayBufferLike>()
  for (const geometry of geometries) {
    const attributes = [...Object.values(geometry.attributes), ...Object.values(geometry.morphAttributes).flat()]
    if (geometry.index) attributes.push(geometry.index)
    for (const attribute of attributes) {
      const array = attribute instanceof THREE.InterleavedBufferAttribute ? attribute.data.array : attribute.array
      if (array) buffers.add(array.buffer)
    }
  }
  let bytes = [...buffers].reduce((total, buffer) => total + buffer.byteLength, 0)
  // Estimate decoded RGBA textures including mip levels.
  for (const texture of textures) {
    const image = texture.image as { width?: number; height?: number } | undefined
    bytes += (image?.width ?? 0) * (image?.height ?? 0) * 4 * (texture.generateMipmaps ? 4/3 : 1)
  }
  return bytes
}

function disposeMaterial(material: THREE.Material) {
  for (const variant of derivedMaterials.get(material) ?? []) variant.dispose()
  derivedMaterials.delete(material)
  externalClips.delete(material)
  material.dispose()
}

export function disposeDraft(scene: THREE.Group) {
  const { geometries, materials, textures, skeletons } = modelResources(scene)
  for (const geometry of geometries) geometry.dispose()
  for (const skeleton of skeletons) skeleton.dispose()
  for (const material of materials) disposeMaterial(material)
  const bitmaps = new Set<ImageBitmap>()
  for (const texture of textures) {
    texture.dispose()
    const source = texture.source.data
    if (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) bitmaps.add(source)
  }
  for (const bitmap of bitmaps) bitmap.close()
}
