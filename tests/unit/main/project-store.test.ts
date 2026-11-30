import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { ProjectStore } from '../../../src/main/project-store'
import {
  DEFAULT_STOREY_HEIGHT, PROJECT_FORMAT, PROJECT_VERSION, emptyPlan, emptyShell, type ProjectPayload
} from '../../../src/shared/project'

test('deleting a project waits for an in-flight save and rejects a stale save', async () => {
  const root = await mkdtemp(join(tmpdir(), 'lihome-store-'))
  try {
    const store = new ProjectStore(root)
    await store.init()
    const payload: ProjectPayload = {
      format: PROJECT_FORMAT,
      version: PROJECT_VERSION,
      activeLevelId: 'ground',
      worldOrigin: [0,0],
      levels: [{
        id: 'ground', name: 'Ground floor', elevation: 0, storeyHeight: DEFAULT_STOREY_HEIGHT,
        shell: emptyShell(), plan: emptyPlan()
      }]
    }
    const { id } = await store.create('Workshop', payload)

    const saving = store.save(id, payload)
    const deleting = store.remove(id)
    const staleSave = store.save(id, payload)

    expect(await saving).toMatchObject({ id, name: 'Workshop' })
    expect(await deleting).toBe(true)
    expect(await staleSave).toBeNull()
    expect(await store.list()).toEqual([])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
