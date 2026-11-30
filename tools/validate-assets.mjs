import { readFile, stat } from 'node:fs/promises'
import { extname } from 'node:path'
import { readAssetManifest, readAssetPack, jsonFrom, validateGlb } from '../src/shared/asset-codec.ts'
import { MAX_ARCHIVE_BYTES, MAX_MODEL_BYTES } from '../src/shared/assets.ts'

const files = process.argv.slice(2)
if (!files.length) {
  console.error('Usage: pnpm assets:validate FILE.glb | FILE.lihome-assets')
  process.exitCode = 1
}

const defaults = readAssetManifest(jsonFrom(
  await readFile(new URL('../assets/packs/default.json',import.meta.url))
))
const templates = new Set(defaults.items.flatMap(item => item.template ? [item.template] : []))

for (const name of files) {
  try {
    const ext = extname(name).toLowerCase()
    if (!['.glb','.lihome-assets'].includes(ext)) throw new Error('Expected .glb or .lihome-assets')
    const limit = ext === '.glb' ? MAX_MODEL_BYTES : MAX_ARCHIVE_BYTES
    if ((await stat(name)).size > limit) throw new Error('File exceeds size limit')
    const bytes = await readFile(name)
    if (ext === '.glb') {
      validateGlb(bytes)
      console.log(`${name}: GLB 2.0, embedded geometry and textures`)
    } else {
      const { manifest } = readAssetPack(bytes)
      for (const { template } of manifest.items) {
        if (template && !templates.has(template)) throw new Error(`Unknown built-in template: ${template}`)
      }
      console.log(`${name}: ${manifest.id} v${manifest.version}, ${manifest.items.length} assets`)
    }
  } catch (error) {
    console.error(`${name}: ${error.message}`)
    process.exitCode = 1
  }
}
