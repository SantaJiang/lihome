import type { OpeningKind, ProjectFile, WallKind } from './project'

export const DEFAULT_ASSET_PACK = 'lihome.default'
export const ASSET_EXTENSION = 'lihome-assets'
export const PROJECT_EXTENSION = 'lihome-project'
export const MAX_MODEL_BYTES = 32 * 1024 * 1024
export const MAX_ARCHIVE_BYTES = 200 * 1024 * 1024
export const ASSET_REF = /^[a-f0-9]{64}$/

export const FURNITURE_CATEGORIES = [
  ['beds', '床与卧具', 'Beds & Bedding'],
  ['seating', '沙发与座椅', 'Sofas & Seating'],
  ['tables', '桌几与工作台', 'Tables & Workstations'],
  ['wardrobes', '衣柜与衣架', 'Wardrobes & Clothes Racks'],
  ['entryway', '鞋柜与玄关', 'Shoe Storage & Entryway'],
  ['shelving', '储物柜与置物架', 'Storage Cabinets & Shelving'],
  ['containers', '收纳箱与篮筐', 'Storage Boxes & Baskets'],
  ['kitchen', '厨房橱柜与台面', 'Kitchen Cabinets & Counters'],
  ['bathroom', '卫浴洁具与配件', 'Bathroom Fixtures & Accessories'],
  ['appliances', '家电', 'Appliances'],
  ['decor', '灯具与装饰', 'Lighting & Decor'],
  ['leisure', '运动与娱乐', 'Sports & Leisure'],
  ['outdoor', '户外与晾晒', 'Outdoor & Drying']
] as const

export const ARCHITECTURE_CATEGORIES = [
  ['walls', '墙体', 'Walls'],
  ['openings', '门窗', 'Openings'],
  ['spaces', '空间', 'Space'],
  ['levels', '楼梯 · 高差', 'Stairs & Level Changes'],
  ['structures', '柱梁 · 隔断', 'Columns, Beams & Partitions']
] as const

export type AssetGroup = (typeof FURNITURE_CATEGORIES | typeof ARCHITECTURE_CATEGORIES)[number][0]
export type AssetDimensions = [width: number, depth: number, height: number]
export type AssetYaw = 0 | 90 | 180 | 270
export interface AssetWall { kind: WallKind; thickness: number; height: number }
export interface AssetOpening {
  kind: OpeningKind
  width: number
  fullHeight?: boolean
  leaf?: boolean
  sill?: number
  head?: number
}
interface AssetCard {
  id: string
  group: AssetGroup
  zh: string
  en: string
  keywords?: string
  hintZh?: string
  hintEn?: string
  source?: { brand?: string; sku?: string; url: string }
}
interface AssetObjectBase extends AssetCard {
  kind: 'object'
  dimensions: AssetDimensions
  color: string
}
export type ModelAsset = AssetObjectBase & { model: string; icon?: string; yaw?: AssetYaw; lift?: number; template?: never }
export type TemplateAsset = AssetObjectBase & { template: string; model?: never }
export type AssetObject = ModelAsset | TemplateAsset
export type AssetItem = AssetObject | (AssetCard & (
  | { kind: 'wall'; wall: AssetWall }
  | { kind: 'opening'; opening: AssetOpening }
  | { kind: 'room' | 'hole' }
))

export interface AssetManifest {
  format: 'lihome-assets'
  schemaVersion: 1
  id: string
  version: number
  zh: string
  en: string
  items: AssetItem[]
}

export interface AssetRecord {
  ref: string
  packId: string
  version: number
  item: AssetItem
}
export interface AssetPackInfo {
  id: string
  version: number
  zh: string
  en: string
  count: number
}
export interface AssetLibrary {
  active: AssetRecord[]
  packs: AssetPackInfo[]
}
export interface AssetInput { name: string; bytes: Uint8Array }
export interface AssetDraft {
  name: string
  group: AssetGroup
  dimensions: AssetDimensions
  yaw: AssetYaw
  lift: number
}
export type AssetInspection =
  | { kind: 'pack'; pack: AssetPackInfo; items: AssetItem[] }
  | { kind: 'model' }
export interface AssetsAPI {
  list(): Promise<AssetLibrary>
  choose(title: string): Promise<AssetInput | null>
  inspect(input: AssetInput): Promise<AssetInspection>
  install(input: AssetInput, draft?: AssetDraft): Promise<'installed' | 'already-installed'>
  remove(id: string): Promise<void>
  get(ref: string): Promise<AssetRecord | null>
  model(ref: string): Promise<Uint8Array | null>
  export(ref: string, title: string): Promise<{ saved: boolean; error?: string }>
  exportPack(id: string, title: string): Promise<{ saved: boolean; error?: string }>
  exportProject(file: ProjectFile, title: string): Promise<{ saved: boolean; error?: string }>
}
