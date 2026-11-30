import { ARCHITECTURE_CATEGORIES, DEFAULT_ASSET_PACK, FURNITURE_CATEGORIES, type AssetRecord, type AssetPackInfo } from '../../shared/assets'
import type { ProjectDoc } from '../../shared/project'
import type { ArchAsset } from './data'
import type { LibItem } from './types'

export const desktopCategories = FURNITURE_CATEGORIES.map(([id, zh, en]) => ({ id, zh, en, items: [] as LibItem[] }))
export const desktopArchitecture: ArchAsset[] = []
export const desktopArchitectureObjects = new Map<string, LibItem>()
export const architectureCards = new Map<string, AssetRecord>()
export const catalogCards = new WeakMap<LibItem, AssetRecord>()
export const assetRecords = new Map<string, AssetRecord>()
export let installedPacks: AssetPackInfo[] = []

export function templateRef(record: AssetRecord) {
  return record.packId === DEFAULT_ASSET_PACK && record.version === 1 ? undefined : record.ref
}

const architectureGroups = new Set<string>(ARCHITECTURE_CATEGORIES.map(([id]) => id))

export async function refreshAssetLibrary() {
  const { active, packs } = await window.desktop!.assets.list()
  installedPacks = packs
  for (const group of desktopCategories) group.items.length = 0
  desktopArchitecture.length = 0
  desktopArchitectureObjects.clear()
  architectureCards.clear()
  for (const record of active) {
    const { item, ref } = record
    assetRecords.set(ref, record)
    const builtIn = templateRef(record) === undefined
    let tuple: LibItem | undefined
    if (item.kind === 'object') {
      const [w, d] = item.dimensions
      tuple = [item.template ?? 'asset-' + ref, item.zh, w, d, item.color]
      catalogCards.set(tuple, record)
    }
    if (architectureGroups.has(item.group)) {
      const key = builtIn ? item.id : ref
      desktopArchitecture.push({
        key, zh: item.zh, en: item.en, hintZh: item.hintZh, hintEn: item.hintEn,
        ...(item.kind === 'wall' ? { wall: item.wall } : item.kind === 'opening' ? { opening: item.opening } : {})
      })
      architectureCards.set(key, record)
      if (tuple) desktopArchitectureObjects.set(key, tuple)
    } else if (tuple) desktopCategories.find(category => category.id === item.group)?.items.push(tuple)
  }
}

export async function loadProjectAssetRecords(doc: ProjectDoc) {
  const refs = new Set(doc.levels.flatMap(level => level.plan.furniture.flatMap(item =>
    item?.assetRef && !assetRecords.has(item.assetRef) ? [item.assetRef] : [])))
  for (const ref of refs) {
    const record = await window.desktop!.assets.get(ref)
    if (record) assetRecords.set(ref, record)
  }
}

export const iconFor = (type: string, ref?: string) => {
  const item = ref && assetRecords.get(ref)?.item
  return item && item.kind === 'object' ? item.template ?? item.icon ?? type : type
}
