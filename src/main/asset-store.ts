import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { zipSync } from 'fflate'
import { archiveFiles, jsonBytes, jsonFrom, readAssetManifest, readAssetPack, validateGlb, writeAssetPack } from '../shared/asset-codec'
import {
  ASSET_REF, DEFAULT_ASSET_PACK, MAX_ARCHIVE_BYTES, MAX_MODEL_BYTES, type AssetDraft,
  type AssetInput, type AssetItem, type AssetManifest, type AssetPackInfo, type AssetRecord
} from '../shared/assets'
import { validateProjectPayload, type ProjectFile } from '../shared/project'

type Pack = { manifest: AssetManifest; refs: string[] }
type Index = { active: Record<string, Pack>; versions: Record<string, string> }

function manifest(id: string, zh: string, en: string, items: AssetItem[]): AssetManifest {
  return { format: 'lihome-assets', schemaVersion: 1, id, version: 1, zh, en, items }
}
function packInfo({ id, version, zh, en, items }: AssetManifest): AssetPackInfo {
  return { id, version, zh, en, count: items.length }
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stableJson).join(',') + ']'
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    return '{' + entries.map(([key, child]) => JSON.stringify(key) + ':' + stableJson(child)).join(',') + '}'
  }
  return JSON.stringify(value)
}

function assetHash(item: AssetItem, bytes?: Uint8Array) {
  const hash = createHash('sha256').update(stableJson(item)).update('\0')
  if (bytes) hash.update(bytes)
  return hash.digest('hex')
}

function modelInput(input: AssetInput) {
  if (typeof input?.name !== 'string' || !(input.bytes instanceof Uint8Array)) throw new Error('Invalid asset file')
  if (/\.glb$/i.test(input.name)) return true
  if (!/\.lihome-assets$/i.test(input.name)) throw new Error('Choose a .lihome-assets or .glb file')
  return false
}

function projectRefs(file: ProjectFile) {
  const error = validateProjectPayload(file)
  if (error) throw new Error(error)
  return new Set(file.levels.flatMap(level => level.plan.furniture.flatMap(item => item?.assetRef ? [item.assetRef] : [])))
}

export class AssetStore {
  private index: Index = { active: {}, versions: {} }
  private queue: Promise<unknown> = Promise.resolve()
  private templates = new Set<string>()

  constructor(readonly root: string) {}

  async init(defaultPath: string, ikeaPath: string) {
    await mkdir(join(this.root, 'objects'), { recursive: true })
    try {
      this.index = JSON.parse(await readFile(join(this.root, 'library.json'), 'utf8')) as Index
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
    const seed = readAssetManifest(jsonFrom(await readFile(defaultPath)))
    for (const item of seed.items) if (item.kind === 'object' && item.template) this.templates.add(item.template)
    if (!this.index.versions[this.versionKey(seed)]) await this.installPack(seed, new Map())
    try {
      const ikea = readAssetPack(await readFile(ikeaPath))
      if (!this.index.versions[this.versionKey(ikea.manifest)]) await this.installPack(ikea.manifest, ikea.models)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }

  private versionKey(pack: AssetManifest) { return `${pack.id}@${pack.version}` }
  private objectDir(ref: string) { return join(this.root, 'objects', ref) }

  private checkTemplates(items: AssetItem[]) {
    for (const item of items) {
      if (item.kind === 'object' && item.template && !this.templates.has(item.template)) {
        throw new Error(`Unknown built-in template: ${item.template}`)
      }
    }
  }

  private async setIndex(index: Index) {
    const path = join(this.root, 'library.json')
    const tmp = join(this.root, '.library-' + randomUUID())
    try {
      await writeFile(tmp, JSON.stringify(index))
      await rename(tmp, path)
      this.index = index
    } finally {
      await rm(tmp, { force: true })
    }
  }

  private enqueue<T>(run: () => Promise<T>) {
    const result = this.queue.catch(() => {}).then(run)
    this.queue = result
    return result
  }

  list() {
    const packs = Object.values(this.index.active)
    return {
      packs: packs.map(({ manifest: pack }) => packInfo(pack)),
      active: packs.flatMap(({ manifest: pack, refs }) => pack.items.map((item, i) =>
        ({ item, ref: refs[i], packId: pack.id, version: pack.version })))
    }
  }

  inspect(input: AssetInput) {
    if (modelInput(input)) {
      validateGlb(input.bytes)
      return { kind: 'model' as const }
    }
    const { manifest: pack } = readAssetPack(input.bytes)
    this.checkTemplates(pack.items)
    return { kind: 'pack' as const, pack: packInfo(pack), items: pack.items }
  }

  install(input: AssetInput, draft?: AssetDraft) {
    return this.enqueue(async () => {
      if (!modelInput(input)) {
        const pack = readAssetPack(input.bytes)
        return this.installPack(pack.manifest, pack.models)
      }
      validateGlb(input.bytes)
      if (!draft) throw new Error('Missing model details')
      const id = 'local.' + randomUUID()
      const name = typeof draft.name === 'string' ? draft.name.trim() : ''
      const model = 'models/object.glb'
      const item: AssetItem = {
        id: 'object', zh: name, en: name, group: draft.group, kind: 'object', color: '#b7b2a8',
        dimensions: draft.dimensions, model, yaw: draft.yaw, lift: draft.lift
      }
      return this.installPack(readAssetManifest(manifest(id, name, name, [item])), new Map([[model, input.bytes]]))
    })
  }

  private async installPack(pack: AssetManifest, models: Map<string, Uint8Array>) {
    this.checkTemplates(pack.items)
    const key = this.versionKey(pack)
    const body = (item: AssetItem) => item.kind === 'object' && item.model ? models.get(item.model) : undefined
    const refs = pack.items.map(item => assetHash(item, body(item)))
    const existing = this.index.versions[key]
    const fingerprint = createHash('sha256').update(stableJson([pack, refs])).digest('hex')
    if (existing && existing !== fingerprint) {
      throw new Error(`Package ${key} already exists with different contents; increment its version`)
    }
    const current = Object.hasOwn(this.index.active, pack.id) ? this.index.active[pack.id] : undefined
    if (existing && current?.manifest.version === pack.version) return 'already-installed' as const
    if (current && current.manifest.version > pack.version) return 'already-installed' as const
    for (const [i, item] of pack.items.entries()) {
      await this.put({ item, ref: refs[i], packId: pack.id, version: pack.version }, body(item))
    }
    await this.setIndex({
      active: { ...this.index.active, [pack.id]: { manifest: pack, refs } },
      versions: { ...this.index.versions, [key]: fingerprint }
    })
    return 'installed' as const
  }

  remove(id: string) {
    return this.enqueue(async () => {
      if (id === DEFAULT_ASSET_PACK) throw new Error('The default library can be updated')
      if (!Object.hasOwn(this.index.active, id)) return
      const active = { ...this.index.active }
      delete active[id]
      await this.setIndex({ ...this.index, active })
    })
  }

  async get(ref: string): Promise<AssetRecord | null> {
    if (typeof ref !== 'string' || !ASSET_REF.test(ref)) return null
    try {
      return JSON.parse(await readFile(join(this.objectDir(ref), 'item.json'), 'utf8')) as AssetRecord
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  }

  async model(ref: string): Promise<Uint8Array | null> {
    if (typeof ref !== 'string' || !ASSET_REF.test(ref)) return null
    try {
      return await readFile(join(this.objectDir(ref), 'model.glb'))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  }

  private async put(record: AssetRecord, model?: Uint8Array) {
    const dir = this.objectDir(record.ref)
    if (await this.get(record.ref)) return
    const tmp = join(this.root, 'objects', '.' + randomUUID())
    try {
      await mkdir(tmp)
      if (model) await writeFile(join(tmp, 'model.glb'), model)
      await writeFile(join(tmp, 'item.json'), JSON.stringify(record))
      await rename(tmp, dir)
    } finally {
      await rm(tmp, { recursive: true, force: true })
    }
  }

  async exportItem(ref: string) {
    const record = await this.get(ref)
    if (!record) throw new Error('Asset not found')
    const model = await this.model(ref)
    const { item } = record
    const pack = manifest('item.' + ref, item.zh, item.en, [item])
    return { name: item.zh, bytes: writeAssetPack(pack, () => model ?? undefined) }
  }

  async exportPack(id: string) {
    if (!Object.hasOwn(this.index.active, id)) throw new Error('Package not found')
    const { manifest: pack, refs } = this.index.active[id]
    const models = new Map<AssetItem, Uint8Array>()
    for (const [i, item] of pack.items.entries()) {
      if (item.kind !== 'object' || !item.model) continue
      const model = await this.model(refs[i])
      if (model) models.set(item, model)
    }
    return { name: pack.zh, bytes: writeAssetPack(pack, item => models.get(item)) }
  }

  async exportProject(file: ProjectFile) {
    const refs = projectRefs(file)
    if (!refs.size) return { name: file.name, kind: 'json' as const, bytes: new TextEncoder().encode(JSON.stringify(file, null, 2)) }
    const entries: Record<string, Uint8Array> = { 'project.json': jsonBytes(file) }
    let total = entries['project.json'].length
    for (const ref of refs) {
      const record = await this.get(ref)
      if (!record) throw new Error(`Missing project asset: ${ref}`)
      const meta = jsonBytes(record.item)
      entries[`items/${ref}.json`] = meta
      total += meta.length
      if (record.item.kind === 'object' && record.item.model) {
        const model = await this.model(ref)
        if (!model) throw new Error(`Missing project model: ${ref}`)
        entries[`items/${ref}.glb`] = model
        total += model.length
      }
      if (total > MAX_ARCHIVE_BYTES) throw new Error('Project archive exceeds 200 MiB')
    }
    return { name: file.name, kind: 'lihome-project' as const, bytes: zipSync(entries, { level: 3 }) }
  }

  importProject(bytes: Uint8Array) {
    return this.enqueue(async () => {
      const entries = archiveFiles(bytes, name => {
        if (name === 'project.json') return 50 * 1024 * 1024
        if (/^items\/[a-f0-9]{64}\.json$/.test(name)) return 4096
        if (/^items\/[a-f0-9]{64}\.glb$/.test(name)) return MAX_MODEL_BYTES
        return 0
      })
      if (!entries['project.json']) throw new Error('Missing project.json')
      const file = jsonFrom(entries['project.json']) as ProjectFile
      const pending = [...projectRefs(file)].map(ref => {
        const data = entries[`items/${ref}.json`]
        if (!data) throw new Error(`Missing project asset: ${ref}`)
        const { items: [item] } = readAssetManifest(manifest('project', 'Project', 'Project', [jsonFrom(data) as AssetItem]))
        if (item.kind !== 'object') throw new Error('Invalid project asset kind')
        this.checkTemplates([item])
        const model = item.model ? entries[`items/${ref}.glb`] : undefined
        if (item.model && !model) throw new Error(`Missing project model: ${ref}`)
        if (model) validateGlb(model)
        if (assetHash(item, model) !== ref) throw new Error(`Project asset checksum mismatch: ${ref}`)
        return { item, ref, model }
      })
      for (const { ref, item, model } of pending) await this.put({ ref, item, packId: 'project', version: 1 }, model)
      return new TextDecoder().decode(entries['project.json'])
    })
  }
}
