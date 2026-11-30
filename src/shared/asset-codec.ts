import Ajv from 'ajv'
import { unzipSync, zipSync } from 'fflate'
import schema from '../../assets/asset-pack.schema.json' with { type: 'json' }
import { MAX_ARCHIVE_BYTES, MAX_MODEL_BYTES } from './assets.ts'
import type { AssetManifest, AssetItem } from './assets.ts'

const decoder = new TextDecoder('utf-8', { fatal: true })
const encoder = new TextEncoder()
const maxJson = 2 * 1024 * 1024
const validate = new Ajv({ strict: false, ownProperties: true }).compile<AssetManifest>(schema)

export const jsonBytes = (value: unknown) => encoder.encode(JSON.stringify(value))
export const jsonFrom = (bytes: Uint8Array) => JSON.parse(decoder.decode(bytes)) as unknown

export function readAssetManifest(data: unknown): AssetManifest {
  if (!validate(data)) {
    const error = validate.errors?.[0]
    throw new Error(`Invalid manifest at ${error?.instancePath || '/'}: ${error?.message ?? 'unknown error'}`)
  }
  const ids = new Set<string>()
  for (const item of data.items) {
    if (ids.has(item.id)) throw new Error(`Duplicate item: ${item.id}`)
    ids.add(item.id)
    if (item.kind === 'opening' && item.opening.head !== undefined && item.opening.head <= (item.opening.sill ?? 0)) {
      throw new Error(`Opening head must be above the sill: ${item.id}`)
    }
  }
  return data
}

const glbExtensions = new Set([
  'KHR_mesh_quantization', 'KHR_texture_transform', 'KHR_materials_unlit',
  'KHR_materials_clearcoat', 'KHR_materials_ior', 'KHR_materials_iridescence',
  'KHR_materials_sheen', 'KHR_materials_specular', 'KHR_materials_transmission',
  'KHR_materials_volume', 'KHR_materials_emissive_strength', 'EXT_texture_webp'
])

export function validateGlb(bytes: Uint8Array) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 28 || bytes.byteLength > MAX_MODEL_BYTES) {
    throw new Error('GLB must be between 28 bytes and 32 MiB')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const jsonLength = view.getUint32(12, true)
  const binOffset = 20 + jsonLength
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 ||
      view.getUint32(8, true) !== bytes.byteLength || view.getUint32(16, true) !== 0x4e4f534a ||
      jsonLength % 4 || jsonLength > maxJson || binOffset + 8 > bytes.byteLength) {
    throw new Error('Invalid GLB 2.0 header or JSON chunk')
  }
  const binLength = view.getUint32(binOffset, true)
  if (view.getUint32(binOffset + 4, true) !== 0x004e4942 || binLength % 4 || binOffset + 8 + binLength !== bytes.byteLength) {
    throw new Error('GLB must contain one embedded binary chunk')
  }
  const gltf = jsonFrom(bytes.subarray(20, binOffset)) as {
    asset?: { version?: string; minVersion?: string }
    buffers?: { byteLength: number; uri?: unknown }[]
    bufferViews?: { buffer: number; byteLength: number; byteOffset?: number }[]
    images?: { uri?: unknown; bufferView?: number }[]
    meshes?: unknown[]
    extensionsRequired?: string[]
  }
  if (!gltf || gltf.asset?.version !== '2.0' || (gltf.asset.minVersion && gltf.asset.minVersion !== '2.0') ||
      !Array.isArray(gltf.meshes) || !gltf.meshes.length) {
    throw new Error('GLB has no glTF 2.0 mesh')
  }
  if (!Array.isArray(gltf.buffers) || gltf.buffers.length !== 1 || gltf.buffers[0]?.uri !== undefined ||
      !Number.isInteger(gltf.buffers[0]?.byteLength) || gltf.buffers[0].byteLength > binLength ||
      gltf.buffers[0].byteLength < binLength - 3) throw new Error('GLB must embed its geometry')
  if (!Array.isArray(gltf.bufferViews) || gltf.bufferViews.some(b => !b || b.buffer !== 0 ||
      !Number.isInteger(b.byteOffset ?? 0) || (b.byteOffset ?? 0) < 0 || !Number.isInteger(b.byteLength) ||
      b.byteLength < 1 || (b.byteOffset ?? 0) + b.byteLength > gltf.buffers![0].byteLength)) {
    throw new Error('GLB has an invalid buffer view')
  }
  const viewCount = gltf.bufferViews.length
  if (gltf.images !== undefined && (!Array.isArray(gltf.images) || gltf.images.some(image => !image ||
      image.uri !== undefined || !Number.isInteger(image.bufferView) || image.bufferView! < 0 || image.bufferView! >= viewCount))) {
    throw new Error('GLB must embed all textures in buffer views; external image URLs are unsupported')
  }
  if (gltf.extensionsRequired !== undefined) {
    if (!Array.isArray(gltf.extensionsRequired)) throw new Error('Invalid GLB extensions')
    const unsupported = gltf.extensionsRequired.find(ext => !glbExtensions.has(ext))
    if (unsupported) throw new Error(`Unsupported required GLB extension: ${unsupported}`)
  }
}

export function archiveFiles(bytes: Uint8Array, allow: (name: string) => number) {
  if (!(bytes instanceof Uint8Array) || bytes.length > MAX_ARCHIVE_BYTES) throw new Error('Archive is too large')
  if (bytes.length < 22 || new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, true) !== 0x04034b50) {
    throw new Error('Invalid ZIP archive')
  }
  const seen = new Set<string>()
  const lengths = new Map<string, number>()
  let size = 0
  const files = unzipSync(bytes, { filter(file) {
    if (file.name === 'models/' && file.originalSize === 0 && !seen.has(file.name)) {
      seen.add(file.name)
      return false
    }
    const limit = allow(file.name)
    if (!limit || seen.has(file.name)) throw new Error(`Unexpected or duplicate archive entry: ${file.name}`)
    seen.add(file.name)
    size += file.originalSize
    if (file.originalSize < 1 || file.originalSize > limit || size > MAX_ARCHIVE_BYTES || seen.size > 10002 ||
        (file.compression === 0 && file.size !== file.originalSize)) {
      throw new Error(`Archive entry exceeds limits: ${file.name}`)
    }
    lengths.set(file.name, file.originalSize)
    return true
  } })
  for (const [name, length] of lengths) {
    if (files[name]?.length !== length) throw new Error(`Invalid ZIP entry length: ${name}`)
  }
  return files
}

export type AssetFiles = { manifest: AssetManifest; models: Map<string, Uint8Array> }

export function readAssetPack(bytes: Uint8Array): AssetFiles {
  const files = archiveFiles(bytes, name => name === 'manifest.json' ? maxJson :
    /^models\/[a-z0-9][a-z0-9._-]{0,122}\.glb$/.test(name) ? MAX_MODEL_BYTES : 0)
  if (!files['manifest.json']) throw new Error('Missing manifest.json')
  const manifest = readAssetManifest(jsonFrom(files['manifest.json']))
  const models = new Map<string, Uint8Array>()
  for (const item of manifest.items) {
    if (item.kind !== 'object' || !item.model || models.has(item.model)) continue
    const model = files[item.model]
    if (!model) throw new Error(`Missing model for ${item.id}: ${item.model}`)
    try { validateGlb(model) } catch (err) { throw new Error(`${item.model}: ${(err as Error).message}`) }
    models.set(item.model, model)
  }
  if (Object.keys(files).length !== models.size + 1) throw new Error('Archive contains unused models')
  return { manifest, models }
}

export function writeAssetPack(manifest: AssetManifest, modelFor: (item: AssetItem) => Uint8Array | undefined) {
  const files: Record<string, Uint8Array> = { 'manifest.json': jsonBytes(manifest) }
  for (const item of manifest.items) {
    if (item.kind !== 'object' || !item.model) continue
    const model = modelFor(item)
    if (!model) throw new Error(`Missing model: ${item.model}`)
    files[item.model] = model
  }
  return zipSync(files, { level: 3, mtime: new Date(2026, 0, 1) })
}
