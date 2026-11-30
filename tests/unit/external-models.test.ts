import { readFileSync } from 'node:fs'
import { expect, test, vi } from 'vitest'
import { assetRecords } from '../../src/renderer/core/asset-library'
import { externalClippedMaterial, loadExternalModel, releaseExternalModel, renderExternalModel } from '../../src/renderer/scene3d/external-models'
import { ModelCache } from '../../src/renderer/scene3d/model-cache'
import { Mesh, MeshStandardMaterial, Plane } from 'three'

const dimensions = [400, 400, 600] as const
const bytes = readFileSync(new URL('../../assets/examples/stool.glb', import.meta.url))

test('the idle cache evicts by bytes and recency while preserving borrowed resources', () => {
  const dispose = vi.fn()
  const cache = new ModelCache<string>(8, 3, dispose)
  cache.add('used', 'active model', 100)
  const active = cache.acquire('used')!
  cache.add('warm', 'recent model', 4)
  cache.add('old', 'old model', 5)
  cache.acquire('warm')!.release()
  cache.trim()
  expect(dispose.mock.calls).toEqual([['old model']])
  expect(cache.has('warm')).toBe(true)
  expect(cache.has('used')).toBe(true)
  active.release()
  active.release()
  cache.trim()
  expect(dispose.mock.calls).toEqual([['old model'], ['recent model'], ['active model']])
})

test('GLB loading coalesces requests, retries failures and frees resources after a large browse', async () => {
  const frames: FrameRequestCallback[] = []
  const frame = () => {
    while (frames.length) frames.splice(0).forEach(callback => callback(0))
  }
  const load = vi.fn(async (_ref: string): Promise<Uint8Array | null> => bytes)
  class TestBitmap {
    width = 64
    height = 64
    close = vi.fn()
  }
  vi.stubGlobal('self', globalThis)
  vi.stubGlobal('ImageBitmap', TestBitmap)
  vi.stubGlobal('createImageBitmap', async () => new TestBitmap())
  vi.stubGlobal('window', { desktop: { assets: { model: load } } })
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback))
  const clock = vi.spyOn(performance, 'now')
  const reportFailure = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const ref = 'kept-in-scene'
  assetRecords.set(ref, {
    ref, packId: 'unit', version: 1,
    item: { id: 'stool', kind: 'object', group: 'seating', en: 'Stool', zh: '凳子', dimensions: [...dimensions], color: '#fff', model: 'models/stool.glb' }
  })
  try {
    load.mockResolvedValueOnce(null)
    clock.mockReturnValue(100)
    await expect(loadExternalModel('try-again')).resolves.toBe(false)
    await expect(loadExternalModel('try-again')).resolves.toBe(false)
    expect(load).toHaveBeenCalledTimes(1)
    expect(reportFailure).toHaveBeenCalledOnce()
    clock.mockReturnValue(2200)
    await expect(loadExternalModel('try-again')).resolves.toBe(true)
    const request = loadExternalModel(ref)
    expect(loadExternalModel(ref)).toBe(request)
    await expect(request).resolves.toBe(true)
    expect(load.mock.calls.filter(([key]) => key === ref)).toHaveLength(1)

    const object = renderExternalModel(ref, [...dimensions], '#000')!
    let mesh: Mesh | undefined
    object.traverse(node => {
      if (node instanceof Mesh && node.material instanceof MeshStandardMaterial && node.material.map) mesh = node
    })
    const disposeGeometry = vi.fn(), disposeTint = vi.fn(), disposeClip = vi.fn()
    mesh!.geometry.addEventListener('dispose', disposeGeometry)
    const tinted = Array.isArray(mesh!.material) ? mesh!.material[0] : mesh!.material
    tinted.addEventListener('dispose', disposeTint)
    const bitmap = (tinted as MeshStandardMaterial).map!.image as TestBitmap
    externalClippedMaterial(tinted, new Plane())!.addEventListener('dispose', disposeClip)
    frame()

    const others = Array.from({length: 70}, (_, index) => `browse-${index}`)
    await Promise.all(others.map(loadExternalModel))
    frame()
    expect(disposeGeometry).not.toHaveBeenCalled()
    expect(bitmap.close).not.toHaveBeenCalled()
    const requestCount = load.mock.calls.length
    await loadExternalModel(others.at(-1)!)
    expect(load).toHaveBeenCalledTimes(requestCount)
    await loadExternalModel(others[0])
    expect(load).toHaveBeenCalledTimes(requestCount + 1)
    frame()

    object.traverse(releaseExternalModel)
    frame()
    expect(disposeTint).toHaveBeenCalledOnce()
    expect(disposeClip).toHaveBeenCalledOnce()
    for (let i = 0; i < 65; i++) {
      await loadExternalModel(`later-${i}`)
      frame()
    }
    expect(disposeGeometry).toHaveBeenCalledOnce()
    expect(bitmap.close).toHaveBeenCalledOnce()
  } finally {
    assetRecords.delete(ref)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})
