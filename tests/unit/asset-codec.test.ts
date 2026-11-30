import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { zipSync, unzipSync } from 'fflate'
import { jsonBytes, readAssetManifest, readAssetPack, validateGlb } from '../../src/shared/asset-codec'

const sample = readFileSync('assets/examples/sample.lihome-assets')
const model = readFileSync('assets/examples/stool.glb')

function replaceModelJson(edit: (data: Record<string, unknown>) => void) {
  const start = 20
  const end = start + model.readUInt32LE(12)
  const data = JSON.parse(model.toString('utf8',start,end))
  edit(data)
  const json = Buffer.from(JSON.stringify(data))
  const length = Math.ceil(json.length / 4) * 4
  const result = Buffer.concat([model.subarray(0,start), json, Buffer.alloc(length-json.length,0x20), model.subarray(end)])
  result.writeUInt32LE(result.length,8)
  result.writeUInt32LE(length,12)
  return result
}

describe('asset interchange', () => {
  test('reads the sample manifest and embedded model', () => {
    const { manifest, models } = readAssetPack(sample)
    expect(manifest.items).toHaveLength(2)
    expect(models.get('models/stool.glb')).toEqual(new Uint8Array(model))
  })

  test('rejects missing models, unsafe archive paths and malformed containers', () => {
    expect(() => readAssetPack(new Uint8Array(4))).toThrow('Invalid ZIP archive')
    const files = unzipSync(sample)
    const manifest = files['manifest.json']
    expect(() => readAssetPack(zipSync({ 'manifest.json': manifest }))).toThrow('Missing model')
    files['../stool.glb'] = model
    expect(() => readAssetPack(zipSync(files))).toThrow('Unexpected or duplicate archive entry')
  })

  test('rejects an external texture and a required unsupported extension', () => {
    const external = replaceModelJson(data => { data.images = [{uri:'https://example.com/file.png'}] })
    expect(() => validateGlb(external)).toThrow('must embed all textures')
    const decoder = replaceModelJson(data => { data.extensionsRequired = ['KHR_draco_mesh_compression'] })
    expect(() => validateGlb(decoder)).toThrow('Unsupported required GLB extension')
  })

  test('rejects duplicate cards and a window with an inverted sill and head', () => {
    const { manifest } = readAssetPack(sample)
    const duplicate = {...manifest,items:[manifest.items[0],manifest.items[0]]}
    expect(() => readAssetManifest(duplicate)).toThrow('Duplicate item')
    const bad = {...manifest,items:[{...manifest.items[1],opening:{kind:'window',width:950,sill:1830,head:730}}]}
    expect(() => readAssetPack(zipSync({'manifest.json':jsonBytes(bad)}))).toThrow('Opening head must be above the sill')
  })
})
