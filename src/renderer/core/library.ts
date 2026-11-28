import { APPLIANCE_MODELS, applianceTypes } from './appliances'
import { ALL_LIB } from './data'
import type { LibItem } from './types'

interface FurnitureGroup {
  id: string
  zh: string
  en: string
  types: readonly string[]
}

const applianceCards = [...applianceTypes, ...APPLIANCE_MODELS.map(([type]) => type)]

const groups: FurnitureGroup[] = [
  { id: 'beds', zh: '床与卧具', en: 'Beds & Bedding', types: [
    'bed', 'headlessbed', 'headboard', 'floorheadboard', 'crib', 'bunkbed', 'sofabed', 'tatami', 'loftbed', 'murphybed', 'daybed', 'canopybed'
  ] },
  { id: 'seating', zh: '沙发与座椅', en: 'Sofas & Seating', types: [
    'sofa', 'cornersofa', 'armchair', 'chaise', 'beanbag', 'pouf', 'chair', 'officechair',
    'gamingchair', 'barstool', 'banquette', 'highchair', 'bedbench', 'rocker', 'recliner', 'balconychair', 'porchswing'
  ] },
  { id: 'tables', zh: '桌几与工作台', en: 'Tables & Workstations', types: [
    'table', 'roundtable', 'dropleaftable', 'coffeetable', 'nesttables', 'sidetable', 'desk',
    'sidecabinetdesk', 'standingdesk', 'cornerdesk', 'workbench', 'dresser', 'changingtable', 'sewingcab'
  ] },
  { id: 'wardrobes', zh: '衣柜与衣架', en: 'Wardrobes & Clothes Racks', types: [
    'wardrobe', 'builtinwardrobe', 'slidewardrobe', 'cornerwardrobe', 'openwardrobe',
    'wardroberail', 'wardrobeshelves', 'wardrobedrawers', 'clothesrack'
  ] },
  { id: 'entryway', zh: '鞋柜与玄关', en: 'Shoe Storage & Entryway', types: [
    'shoecab', 'flipshoe', 'shoerack', 'entrylocker', 'entryhooks', 'umbrellaorganizer'
  ] },
  { id: 'shelving', zh: '储物柜与置物架', en: 'Storage Cabinets & Shelving', types: [
    'cabinet', 'nightstand', 'floornightstand', 'tvstand', 'chest', 'floatingcab', 'filecab', 'rolltopcab', 'deskpedestal',
    'bookshelf', 'laddershelf', 'magazinerack', 'locker', 'glassdisplay', 'broomcloset', 'workshopcab',
    'gardenlocker', 'recordcab', 'safe', 'cubeorganizer', 'stepshelf', 'cornershelf', 'garagerack', 'metalrack5',
    'wallrails', 'pegboard', 'floatingshelf', 'wirebasketunit', 'toybinrack', 'utilitytrolley',
    'partsbins', 'lettertray', 'modularbincab', 'sportorganizer', 'bikestand'
  ] },
  { id: 'containers', zh: '收纳箱与篮筐', en: 'Storage Boxes & Baskets', types: [
    'blanketchest', 'ottomanstorage', 'underbedbox', 'clearbox', 'stackcrate',
    'wovenbasket', 'fabriccube', 'laundrysorter', 'dometrunk', 'deckbox'
  ] },
  { id: 'kitchen', zh: '厨房橱柜与台面', en: 'Kitchen Cabinets & Counters', types: [
    'counter', 'island', 'breakfastbar', 'wallcab', 'cornerbasecab', 'pantrypullout', 'ovencol',
    'ovencavity', 'applianceniche', 'sinkbase', 'hobbase', 'drawerbase', 'dishwasherbay', 'fridgehousing', 'narrowbase', 'cabinetfiller',
    'ksink', 'ksinksingle', 'cart', 'kitchenshelf', 'potrack', 'platehutch', 'winecab'
  ] },
  { id: 'bathroom', zh: '卫浴洁具与配件', en: 'Bathroom Fixtures & Accessories', types: [
    'toilet', 'squattoilet', 'urinal', 'vanity', 'pedestalsink', 'shower', 'walkinshower',
    'bathtub', 'cornerbath', 'mirrorcab', 'linentower', 'towelrack', 'showerbench', 'bathshelf', 'mopsink',
    'wallfaucet', 'showerhead', 'bibcock', 'showermixer'
  ] },
  { id: 'appliances', zh: '家电', en: 'Appliances', types: applianceCards },
  { id: 'decor', zh: '灯具与装饰', en: 'Lighting & Decor', types: [
    'floorlamp', 'tablelamp', 'ceilingpendant', 'rug', 'baycushion', 'mirror', 'plant', 'screen', 'fireplace', 'aquarium', 'grandfatherclock'
  ] },
  { id: 'leisure', zh: '运动与娱乐', en: 'Sports & Leisure', types: [
    'piano', 'digitalpiano', 'easel', 'treadmill', 'exercisebike', 'yogamat', 'dumbbellrack', 'pooltable', 'pingpong'
  ] },
  { id: 'outdoor', zh: '户外与晾晒', en: 'Outdoor & Drying', types: [
    'patioumbrella', 'planterbox', 'charcoalgrill', 'dryingrack'
  ] }
]

const itemsByType = new Map<string, LibItem[]>()
for (const item of ALL_LIB) {
  const items = itemsByType.get(item[0]) ?? []
  items.push(item)
  itemsByType.set(item[0], items)
}

export const FURNITURE_GROUPS = groups.map(({ id, zh, en, types }) => ({
  id, zh, en,
  items: types.flatMap(type => itemsByType.get(type) ?? [])
}))

export const FURNITURE_SEARCH_ALIASES: Partial<Record<string, string>> = {
  slidewardrobe: '推拉门衣柜 sliding door closet',
  openwardrobe: '开放式衣柜 closet',
  wardrobe: '衣橱 closet',
  drawerbase: '橱柜 厨房抽屉柜',
  sinkbase: '橱柜 水槽柜',
  hobbase: '橱柜 灶台柜',
  wallcab: '橱柜 厨房吊柜',
  fridgehousing: '橱柜',
  dishwasherbay: '橱柜',
  narrowbase: '橱柜',
  vanity: '卫浴柜 洗手台 洗脸盆',
  pedestalsink: '洗手盆 洗脸盆',
  desk: '写字台 办公桌',
  sidecabinetdesk: '带侧边柜书桌 写字台 办公桌 开放格',
  headlessbed: '无床头板 不带床头 平台床 platform bed',
  headboard: '单独床头 床靠背',
  floorheadboard: '落地床头 单独床头 床靠背',
  builtinwardrobe: '入墙衣柜 暗装衣橱',
  ovencavity: '嵌装烤箱空间 烤箱预留',
  applianceniche: '壁龛 橱柜预留 家电空间',
  floornightstand: '窗头柜 窗边矮柜 独立床头柜 双抽床头柜 nightstand',
  ksink: '洗菜盆 双槽水槽 kitchen sink',
  ksinksingle: '单口水槽 单盆 洗菜盆 厨房水槽 kitchen sink',
  metalrack5: '白色货架 五层货架 仓储货架 置物架 steel shelving rack',
  wallfaucet: '水龙头 面盆龙头 入墙龙头 wall faucet',
  showerhead: '花洒 淋浴头 shower head',
  bibcock: '水嘴 洗衣机龙头 拖把池龙头 bibcock',
  showermixer: '混水阀 淋浴阀 shower mixer',
  hood: '油烟机'
}
