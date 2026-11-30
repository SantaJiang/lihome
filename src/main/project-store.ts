import { randomUUID } from 'node:crypto'
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile
} from 'node:fs/promises'
import { join } from 'node:path'
import {
  PROJECT_FORMAT,
  PROJECT_VERSION,
  projectStats,
  validateProjectPayload,
  validProjectId,
  type ProjectDoc,
  type ProjectMeta,
  type ProjectPayload
} from '../shared/project'

const MAX_PROJECT_BYTES = 50 * 1024 * 1024
const MAX_THUMB_BYTES = 2 * 1024 * 1024
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

export function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && PNG_MAGIC.every((b, i) => bytes[i] === b)
}

function cleanName(name: unknown): string {
  const s = String(name ?? '')
    .replace(/[\u0000-\u001f<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return (s || '未命名户型').slice(0, 80)
}

function projectId(): string {
  return randomUUID()
}

export class ProjectStore {
  readonly root: string
  readonly projectsDir: string
  private queues = new Map<string, Promise<unknown>>()

  constructor(root: string){
    this.root = root
    this.projectsDir = join(root, 'projects')
  }

  async init(){
    await mkdir(this.projectsDir, { recursive: true })
  }

  private dir(id: string){ return join(this.projectsDir, id) }
  private metaPath(id: string){ return join(this.dir(id), 'meta.json') }
  private payloadPath(id: string){ return join(this.dir(id), 'project.json') }
  private thumbPath(id: string){ return join(this.dir(id), 'thumb.png') }

  private enqueue<T>(id: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.queues.get(id) ?? Promise.resolve()
    const next = prev.catch(() => {}).then(fn)
    this.queues.set(id, next)
    return next.finally(() => {
      if (this.queues.get(id) === next) this.queues.delete(id)
    })
  }

  private metaFromPayload(id: string, name: string, payload: ProjectPayload, createdAt: number, updatedAt: number, thumbUpdatedAt?: number): ProjectMeta {
    const stats = projectStats(payload.levels)
    return {
      id,
      name: cleanName(name),
      createdAt,
      updatedAt,
      levels: stats.levels,
      area: stats.area,
      furnitureCount: stats.furnitureCount,
      ...(thumbUpdatedAt ? { thumbUpdatedAt } : {})
    }
  }

  async list(): Promise<ProjectMeta[]> {
    let entries
    try { entries = await readdir(this.projectsDir, { withFileTypes: true }) } catch { return [] }
    const out: ProjectMeta[] = []
    for (const e of entries){
      if (!e.isDirectory() || e.name.startsWith('.')) continue
      if (!validProjectId(e.name)) continue
      try {
        const raw = await readFile(this.metaPath(e.name), 'utf8')
        const meta = JSON.parse(raw) as ProjectMeta
        if (meta && meta.id === e.name && typeof meta.name === 'string') out.push(meta)
      } catch {
        // Try to repair from project.json once.
        const repaired = await this.repairMeta(e.name)
        if (repaired) out.push(repaired)
      }
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt)
  }

  async read(id: string): Promise<ProjectDoc | null> {
    if (!validProjectId(id)) return null
    try {
      const payload = await this.readPayload(id)
      if (!payload) return null
      let meta: ProjectMeta
      try {
        meta = JSON.parse(await readFile(this.metaPath(id), 'utf8')) as ProjectMeta
      } catch {
        const repaired = await this.repairMeta(id)
        if (!repaired) return null
        meta = repaired
      }
      return {
        format: PROJECT_FORMAT,
        version: PROJECT_VERSION,
        meta,
        levels: payload.levels,
        activeLevelId: payload.activeLevelId,
        worldOrigin: payload.worldOrigin
      }
    } catch {
      return null
    }
  }

  private async readPayload(id: string): Promise<ProjectPayload | null> {
    for (const file of [this.payloadPath(id), this.payloadPath(id) + '.bak']){
      try {
        const s = await stat(file)
        if (s.size > MAX_PROJECT_BYTES) continue
        const payload = JSON.parse(await readFile(file, 'utf8')) as ProjectPayload
        if (!validateProjectPayload(payload)) return payload
      } catch {}
    }
    return null
  }

  private async repairMeta(id: string): Promise<ProjectMeta | null> {
    const payload = await this.readPayload(id)
    if (!payload) return null
    const now = Date.now()
    let old: ProjectMeta | null = null
    try { old = JSON.parse(await readFile(this.metaPath(id), 'utf8')) as ProjectMeta } catch {}
    const meta = this.metaFromPayload(
      id,
      old?.name ?? '未命名户型',
      payload,
      old?.createdAt ?? now,
      old?.updatedAt ?? now,
      old?.thumbUpdatedAt
    )
    try { await this.writeMeta(id, meta) } catch {}
    return meta
  }

  async create(name: string, payload: ProjectPayload, thumb?: Uint8Array | null): Promise<ProjectMeta> {
    const err = validateProjectPayload(payload)
    if (err) throw new Error(err)
    const id = projectId()
    const now = Date.now()
    await mkdir(this.dir(id), { recursive: true })
    const meta = this.metaFromPayload(id, name, payload, now, now)
    await this.writePayload(id, payload, false)
    if (thumb) await this.writeThumb(id, thumb)
    if (thumb) meta.thumbUpdatedAt = now
    await this.writeMeta(id, meta)
    return meta
  }

  async save(id: string, payload: ProjectPayload, thumb?: Uint8Array | null): Promise<ProjectMeta | null> {
    if (!validProjectId(id)) return null
    const err = validateProjectPayload(payload)
    if (err) throw new Error(err)
    return this.enqueue(id, async () => {
      const old = await this.readMeta(id)
      // A save queued behind a deletion must not recreate the project.
      if (!old){
        try { await stat(this.dir(id)) } catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
          throw error
        }
      }
      const now = Date.now()
      const meta = this.metaFromPayload(id, old?.name ?? '未命名户型', payload, old?.createdAt ?? now, now, old?.thumbUpdatedAt)
      await this.writePayload(id, payload, true)
      if (thumb) {
        await this.writeThumb(id, thumb)
        meta.thumbUpdatedAt = now
      }
      await this.writeMeta(id, meta)
      return meta
    })
  }

  async rename(id: string, name: string): Promise<ProjectMeta | null> {
    if (!validProjectId(id)) return null
    return this.enqueue(id, async () => {
      const meta = await this.readMeta(id)
      if (!meta) return null
      const next = { ...meta, name: cleanName(name), updatedAt: Date.now() }
      await this.writeMeta(id, next)
      return next
    })
  }

  async duplicate(id: string, name?: string): Promise<ProjectMeta | null> {
    const doc = await this.read(id)
    if (!doc) return null
    const payload: ProjectPayload = {
      format: PROJECT_FORMAT,
      version: PROJECT_VERSION,
      levels: structuredClone(doc.levels),
      activeLevelId: doc.activeLevelId,
      worldOrigin: [...doc.worldOrigin]
    }
    if (!payload.levels.some((l) => l.id === payload.activeLevelId)) {
      payload.activeLevelId = payload.levels[0].id
    }
    const thumb = await this.thumbnail(id)
    return this.create(name ?? `${doc.meta.name} 副本`, payload, thumb)
  }

  async remove(id: string): Promise<boolean> {
    if (!validProjectId(id)) return false
    return this.enqueue(id, async () => {
      const src = this.dir(id)
      try {
        await stat(src)
      } catch {
        return false
      }
      const trash = join(this.projectsDir, '.trash')
      await mkdir(trash, { recursive: true })
      const dest = join(trash, `${id}-${Date.now()}`)
      try {
        await rename(src, dest)
      } catch {
        await rm(src, { recursive: true, force: true })
      }
      return true
    })
  }

  async thumbnail(id: string): Promise<Uint8Array | null> {
    if (!validProjectId(id)) return null
    try {
      const s = await stat(this.thumbPath(id))
      if (s.size > MAX_THUMB_BYTES) return null
      const buf = await readFile(this.thumbPath(id))
      const bytes = new Uint8Array(buf)
      return isPng(bytes) ? bytes : null
    } catch {
      return null
    }
  }

  async setThumbnail(id: string, png: Uint8Array): Promise<boolean> {
    if (!validProjectId(id) || png.byteLength > MAX_THUMB_BYTES || !isPng(png)) return false
    return this.enqueue(id, async () => {
      try {
        await this.writeThumb(id, png)
        const meta = await this.readMeta(id)
        if (meta) await this.writeMeta(id, { ...meta, thumbUpdatedAt: Date.now() })
        return true
      } catch {
        return false
      }
    })
  }

  private async readMeta(id: string): Promise<ProjectMeta | null> {
    try {
      return JSON.parse(await readFile(this.metaPath(id), 'utf8')) as ProjectMeta
    } catch {
      return null
    }
  }

  private async writeMeta(id: string, meta: ProjectMeta){
    await this.atomicWrite(this.metaPath(id), JSON.stringify(meta, null, 2), false)
  }

  private async writePayload(id: string, payload: ProjectPayload, backup: boolean){
    const data = JSON.stringify(payload)
    if (Buffer.byteLength(data) > MAX_PROJECT_BYTES) throw new Error('Project is too large')
    await this.atomicWrite(this.payloadPath(id), data, backup)
  }

  private async writeThumb(id: string, png: Uint8Array){
    if (png.byteLength > MAX_THUMB_BYTES || !isPng(png)) throw new Error('Invalid thumbnail')
    await this.atomicWrite(this.thumbPath(id), Buffer.from(png), true)
  }

  private async atomicWrite(file: string, data: string | Buffer, backup: boolean){
    const tmp = `${file}.${randomUUID()}.tmp`
    try {
      await writeFile(tmp, data)
      if (backup){
        try { await copyFile(file, file + '.bak') } catch {}
      }
      await rename(tmp, file)
    } catch (error) {
      await rm(tmp, { force: true }).catch(() => {})
      throw error
    }
  }
}
