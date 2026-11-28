import type { LibItem } from './types'

type Appliance = [type: string, zh: string, en: string, width: number, depth: number, height: number, color: string]
type Section = { zh: string; en: string; existing: string[]; additions: Appliance[] }

export const APPLIANCE_SECTIONS: Section[] = [
  { zh: '冰箱 · 冷柜', en: 'Refrigeration', existing: ['fridge','minifridge','chestfreezer'], additions: [
    ['fridgesingle','高身单开门冰箱','Tall Single-door Refrigerator',595,650,1850,'#bec6c8'],
    ['fridgetop','上冷冻双门冰箱','Top-freezer Refrigerator',580,640,1610,'#c9cecb'],
    ['fridgetriple','上下三门冰箱','Three-door Refrigerator',600,650,1800,'#b4bcbc'],
    ['fridgecross','十字四门冰箱','Cross-door Refrigerator',830,650,1910,'#88999e'],
    ['fridgefrench','法式四门冰箱','French-door Refrigerator',905,700,1900,'#a6adae'],
    ['freezerupright','立式抽屉冷柜','Upright Drawer Freezer',600,680,1700,'#cad3d2'],
    ['winecooler','玻璃门酒柜冰箱','Wine Cooler',595,580,850,'#646e72'],
  ] },
  { zh: '洗衣 · 烘干', en: 'Laundry', existing: ['washer','dryer','stacklaundry'], additions: [
    ['washertop','上开盖波轮洗衣机','Top-load Washer',550,585,950,'#c8d0d0'],
    ['washertwin','双桶洗衣机','Twin-tub Washer',780,465,905,'#c7cdca'],
    ['washerslim','超薄滚筒洗衣机','Slim Front-load Washer',600,460,850,'#c4c9c8'],
    ['washercombo','洗烘一体机','Washer Dryer Combo',600,660,850,'#9aa6aa'],
    ['washerwall','壁挂迷你洗衣机','Wall-mounted Mini Washer',550,350,600,'#c7d2d2'],
    ['shoewasher','洗鞋机','Shoe Washer',430,460,690,'#bac6c3'],
  ] },
  { zh: '烹饪 · 排烟', en: 'Cooking & Ventilation', existing: ['stove','coffeemachine','microwave','oven','hood','ricecooker'], additions: [
    ['inductionbuilt','嵌入式四区电磁炉','Four-zone Induction Cooktop',590,520,60,'#414b50'],
    ['inductionportable','便携单区电磁炉','Portable Induction Hob',300,365,68,'#566164'],
    ['freestandingrange','独立式灶烤一体机','Freestanding Range',600,630,900,'#aab0ad'],
    ['steamoven','嵌入式蒸烤一体机','Built-in Steam Oven',595,550,455,'#636e72'],
    ['counteroven','台式烤箱','Countertop Oven',490,420,340,'#929e9e'],
    ['airfryer','抽篮式空气炸锅','Basket Air Fryer',330,390,340,'#758586'],
    ['sidehood','侧吸式油烟机','Angled Range Hood',900,410,525,'#68777b'],
    ['islandhood','岛台吊装油烟机','Island Range Hood',900,640,750,'#a9b4b3'],
  ] },
  { zh: '洗碗 · 饮水', en: 'Dishwashing & Water', existing: ['dishwasher','waterdispenser'], additions: [
    ['dishwasherdrawer','抽屉式洗碗机','DishDrawer Dishwasher',600,570,410,'#aab7b9'],
    ['dishwashercounter','台式洗碗机','Countertop Dishwasher',550,500,450,'#cbd1ce'],
    ['purifierunder','厨下净水器','Under-sink Water Purifier',165,420,415,'#c2cdcd'],
  ] },
  { zh: '空调 · 环境', en: 'Climate & Air', existing: ['aircon','acwall','purifier','dehumidifier','fan'], additions: [
    ['accassette','天花嵌入式空调','Ceiling Cassette AC',840,840,240,'#d1d7d1'],
    ['acoutdoor','空调外机','Outdoor AC Condenser',850,355,660,'#b8c4c5'],
    ['towerfan','塔扇','Tower Fan',295,295,1040,'#879798'],
    ['oilheater','油汀取暖器','Oil-filled Radiator',530,260,650,'#c3c9c3'],
    ['humidifier','加湿器','Humidifier',240,240,340,'#a5bdc0'],
  ] },
  { zh: '热水 · 清洁', en: 'Hot Water & Cleaning', existing: ['waterheater','bathheater','robotvacuum'], additions: [
    ['waterheatergas','燃气热水器','Tankless Gas Water Heater',355,175,590,'#bec9ca'],
    ['waterheaterfloor','立式储水热水器','Floor-standing Water Heater',550,550,1550,'#c2ccca'],
    ['vacuumdock','扫拖机器人带基站','Robot Vacuum with Dock',460,640,550,'#96a8aa'],
    ['stickvacuum','立式无线吸尘器','Cordless Stick Vacuum',270,320,1200,'#86979a'],
  ] },
  { zh: '影音 · 办公', en: 'Media & Office', existing: ['tv','projector','printer'], additions: [
    ['monitor','桌面显示器','Desktop Monitor',615,220,460,'#687678'],
    ['soundbar','条形音响','Soundbar',900,115,75,'#596769'],
  ] },
]

const FRIDGE_REPLACEMENTS: Appliance[] = [
  ['fridgebottom','下冷冻双门冰箱','Bottom-freezer Refrigerator',700,700,1800,'#dfe4e8'],
  ['fridgeside','左右对开门冰箱','Side-by-side Refrigerator',910,700,1800,'#c9ced3'],
]
export const APPLIANCE_MODELS = APPLIANCE_SECTIONS.flatMap(section => section.additions).concat(FRIDGE_REPLACEMENTS)
export const applianceTypes = new Set(APPLIANCE_SECTIONS.flatMap(section => section.existing))
/** Every appliance card, including variants that replace legacy cards. */
export const allApplianceTypes = new Set([...applianceTypes, ...APPLIANCE_MODELS.map(([type]) => type)])

/** Translate generic legacy cards into models with explicit layouts. */
export function applianceCard([type, name, w, d, color]: LibItem): LibItem {
  if (type === 'fridge'){
    const [model, label] = FRIDGE_REPLACEMENTS[w > 850 ? 1 : 0]
    return [model, label, w, d, color]
  }
  return [type, type === 'washer' ? '标准滚筒洗衣机' : name, w, d, color]
}
