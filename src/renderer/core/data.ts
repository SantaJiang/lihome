import { APPLIANCE_SECTIONS, applianceCard, applianceTypes } from './appliances'
import { ARCH_OBJECTS, EXTRA_LIB, STORAGE_GROUPS, asLibItem } from './catalog'
import { DEFAULT_STOREY_HEIGHT, type OpeningKind } from '../../shared/project'
import type { Wall, Rect, Door, Slide, RoomDef, MatDef, LibCategory, Furniture } from './types'

/* ============================================================
 *  户型数据（单位 mm，原点 = 左侧外墙内皮 / 顶部外墙内皮）
 *  所有数值均按原始户型图尺寸标注推算：
 *  上：1580/240/2760/240/1540/240/3670 = 10270
 *  下：2180/240/2160/240/5450/240/1340 = 11850
 *  左：3370/1580/240/2770/240/2360 = 10560
 *  右：3370/240/2760/240/3950 = 10560
 * ============================================================ */
// 墙体：[x0,y0,x1,y1,类型]  b=承重(黑) e=外墙 n=可拆非承重 low=矮墙
const DEMO_WALLS: Wall[] = [
  // 顶部外墙
  [1580,-240,2120,0,'b'],[1580,0,1820,300,'b'],[2120,-240,4580,0,'e'],[4580,-240,5140,0,'e'],
  [5760,-240,6050,0,'e'],[6050,-240,6600,0,'b'],[6360,0,6600,300,'b'],[6600,-240,9960,0,'e'],
  [9960,-240,10510,0,'b'],[10270,0,10510,300,'b'],
  // 右侧外墙
  [10270,300,10510,800,'e'],[10270,2600,10510,3090,'e'],[10270,3090,10510,4260,'b'],
  [10270,5740,10510,6370,'b'],[9960,6370,10510,6610,'b'],[10270,6610,10510,7400,'b'],
  [10270,9770,10510,10560,'b'],[9960,10560,10510,10800,'b'],
  // 底部 / 阳台
  [4580,10560,9960,10800,'e'],[10510,10560,12090,10800,'e'],[11850,9960,12090,10560,'e'],
  // 客厅左墙（入户门两侧）
  [4580,9200,4820,10560,'e'],[4580,7960,4820,8310,'e'],
  // 餐厅 / 厨房外墙
  [3620,7960,4580,8200,'e'],[2180,7960,3620,8200,'b'],[2180,7590,2420,7960,'b'],[2180,7400,2420,7590,'n'],
  [-240,7960,2180,8200,'e'],[-240,3610,0,7960,'e'],
  // 洗衣阳台
  [0,4950,200,5190,'n'],[200,4950,1275,5190,'low'],[1580,3370,2420,3825,'b'],
  [2180,4430,2420,5796,'n'],[2090,4950,2180,5190,'n'],
  // 客卫
  [2420,4950,4580,5190,'n'],[4580,3280,4820,4075,'n'],[4580,4860,4820,5190,'n'],[2420,3370,4580,3610,'n'],
  // 小孩房 / 主卫
  [4580,0,4820,2400,'n'],[4820,2080,6360,2320,'n'],[6360,300,6600,1198,'n'],[6360,1983,6600,2400,'n'],
  // 过道 / 主卧 / 子女房
  [6083,3370,6600,3707,'b'],[6360,3280,6600,3370,'n'],[6600,3370,9960,3610,'n'],[9960,3370,10270,3610,'b'],
  [6083,4600,6323,6610,'n'],[6323,6370,9960,6610,'n'],
];
// 窗
const DEMO_WINS: Rect[] = [
  [5140,-240,5760,0],[1580,300,1820,3370],[-240,3370,1580,3610],[2180,3825,2420,4430],
  [10510,6370,12090,6610],[11850,6610,12090,9960],
  // 飘窗（主卧 / 子女房）
  [10510,660,11130,760],[11030,760,11130,2650],[10510,2650,11130,2750],
  [10510,4110,11130,4210],[11030,4210,11130,5785],[10510,5785,11130,5885],
];
// 平开门：洞口、铰点、关闭方向、开启方向、门宽
const DEMO_DOORS: Door[] = [
  {name:'小孩房门',rect:[4580,2400,4820,3280],h:[4580,3280],c:[0,-1],o:[-1,0],len:880},
  {name:'主卧门',rect:[6360,2400,6600,3280],h:[6600,3280],c:[0,-1],o:[1,0],len:880},
  {name:'主卫门',rect:[6360,1198,6600,1983],h:[6360,1198],c:[0,1],o:[-1,0],len:785},
  {name:'客卫门',rect:[4580,4075,4820,4860],h:[4580,4860],c:[0,-1],o:[-1,0],len:785},
  {name:'子女房门',rect:[6083,3707,6323,4600],h:[6323,4600],c:[0,-1],o:[1,0],len:893},
  {name:'入户门',rect:[4580,8310,4820,9200],h:[4820,9200],c:[0,-1],o:[1,0],len:890,entry:true},
];
// 推拉门
const DEMO_SLIDES: Slide[] = [
  {rect:[10270,7400,10510,9770],v:true},
  {rect:[1275,4950,2090,5190],v:false},
];
export const R = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
const DEMO_ROOMS: RoomDef[] = [
  {id:'master', name:'主卧室', poly:R(6600,0,10270,3370), mat:'wood', at:[8435,2420]},
  {id:'mbath', name:'主卫浴', poly:R(4820,0,6360,2080), mat:'antislip', at:[5980,1780]},
  {id:'kid', name:'小孩房', poly:R(1820,0,4580,3370), mat:'wood', at:[3380,2330]},
  {id:'gbath', name:'客卫浴', poly:R(2420,3610,4580,4950), mat:'antislip', at:[3760,4620]},
  {id:'laundry', name:'洗衣阳台', poly:R(0,3610,2180,4950), mat:'antislip', at:[1250,4330]},
  {id:'child', name:'子女房', poly:R(6323,3610,10270,6370), mat:'wood', at:[8850,4850]},
  {id:'kitchen', name:'厨房', poly:R(0,5190,2180,7960), mat:'tile600', at:[1300,6500]},
  {id:'dining', name:'餐厅', poly:[[2420,5190],[4820,5190],[4820,7960],[2420,7960],[2420,7400],[2180,7400],[2180,5796],[2420,5796]], mat:'tile800', at:[3900,5520]},
  {id:'hall', name:'过道', poly:[[4820,2320],[6360,2320],[6360,3370],[6083,3370],[6083,6610],[4820,6610]], mat:'tile800', at:[5450,4450]},
  {id:'living', name:'客厅', poly:R(4820,6610,10270,10560), mat:'tile800', at:[7600,7560]},
  {id:'balcony', name:'休闲阳台', poly:R(10510,6610,11850,10560), mat:'walnut', at:[11180,9450]},
  {id:'bay1', name:'主卧飘窗', poly:[[10270,800],[10510,800],[10510,760],[11030,760],[11030,2650],[10510,2650],[10510,2600],[10270,2600]], mat:'marble', counted:false},
  {id:'bay2', name:'子女房飘窗', poly:[[10270,4260],[10510,4260],[10510,4210],[11030,4210],[11030,5785],[10510,5785],[10510,5740],[10270,5740]], mat:'marble', counted:false},
];

/* ============================================================
 *  Live structural views
 *  The demo (Web/Parity) path always points at the pristine DEMO_* arrays.
 *  Electron applies the active level's derived arrays through setDataViews().
 * ============================================================ */
export interface WinMeta { id: string; sill: number; head: number; bay?: boolean }

export interface DataViews {
  walls: Wall[]
  wallIds: string[]
  wins: Rect[]
  winIds: string[]
  winMeta: WinMeta[]
  doors: Door[]
  slides: Slide[]
  rooms: RoomDef[]
}

export const DEMO_WALL_IDS: string[] = DEMO_WALLS.map((_, i) => 'w' + i)
export const DEMO_WIN_IDS: string[] = DEMO_WINS.map((_, i) => 'win' + i)
export const DEMO_WIN_META: WinMeta[] = DEMO_WINS.map((_, i) => ({
  id: 'win' + i,
  // 与旧 3D 的 i===0 / i>=6 规则一致
  sill: i === 0 ? 1.4 : i >= 6 ? .45 : .9,
  head: 2.4,
  bay: i >= 6
}))

const DEMO_VIEWS: DataViews = {
  walls: DEMO_WALLS,
  wallIds: DEMO_WALL_IDS,
  wins: DEMO_WINS,
  winIds: DEMO_WIN_IDS,
  winMeta: DEMO_WIN_META,
  doors: DEMO_DOORS,
  slides: DEMO_SLIDES,
  rooms: DEMO_ROOMS
}

export let WALLS: Wall[] = DEMO_WALLS
export let WALL_IDS: string[] = DEMO_WALL_IDS
export let WINS: Rect[] = DEMO_WINS
export let WIN_IDS: string[] = DEMO_WIN_IDS
export let WIN_META: WinMeta[] = DEMO_WIN_META
export let DOORS: Door[] = DEMO_DOORS
export let SLIDES: Slide[] = DEMO_SLIDES
export let ROOMS: RoomDef[] = DEMO_ROOMS

/** Incremented whenever the active structural views change; 3D sync keys off it. */
export let LEVEL_REVISION = 0

export function setDataViews(v: DataViews){
  WALLS = v.walls
  WALL_IDS = v.wallIds
  WINS = v.wins
  WIN_IDS = v.winIds
  WIN_META = v.winMeta
  DOORS = v.doors
  SLIDES = v.slides
  ROOMS = v.rooms
  LEVEL_REVISION++
}

export function resetDataViewsToDemo(){ setDataViews(DEMO_VIEWS) }
export function demoDataViews(): DataViews { return DEMO_VIEWS }

export const DEMO_ROOM_DEFS: RoomDef[] = DEMO_ROOMS
export const DEMO_DOOR_DEFS: Door[] = DEMO_DOORS
export const DEMO_SLIDE_DEFS: Slide[] = DEMO_SLIDES
export const DEMO_WALL_RECTS: Wall[] = DEMO_WALLS
export const DEMO_WINDOW_RECTS: Rect[] = DEMO_WINS

export const MATS: Record<string, MatDef> = {
  wood:    {name:'橡木地板', price:320, sw:'#d8b88a'},
  walnut:  {name:'胡桃木地板', price:380, sw:'#9b7250'},
  tile800: {name:'800 地砖', price:220, sw:'#ebe6dc'},
  tile600: {name:'600 地砖', price:160, sw:'#dfe3e1'},
  marble:  {name:'大理石', price:650, sw:'#f1eee8'},
  antislip:{name:'300 防滑砖', price:140, sw:'#d3d8d4'},
  terrazzo:{name:'水磨石', price:280, sw:'#e6dfd3'},
  carpet:  {name:'满铺地毯', price:200, sw:'#c9c3d3'},
};
// 家具库：[类型, 名称, 宽, 深, 颜色]
export const LIB: LibCategory[] = [
  {cat:'卧室', items:[
    ['bed','双人床 1.8m',1800,2000,'#c9d6df'],['bed','双人床 1.5m',1500,2000,'#d8c7dc'],['bed','单人床',1200,2000,'#e8d5b5'],
    ['crib','婴儿床',1250,700,'#efe3d0'],['nightstand','床头柜',450,400,'#e8dccb'],['wardrobe','衣柜',2000,600,'#efe6d8'],
    ['wardrobe','小衣柜',1200,550,'#efe6d8'],['dresser','梳妆台',1000,450,'#efe6d8'],['desk','书桌',1200,600,'#e2cfb4'],
    ['chair','椅子',450,480,'#cfc6b8'],['bookshelf','书架',800,300,'#e2cfb4'],['baycushion','飘窗垫',520,1800,'#e7dccd']]},
  {cat:'客厅', items:[
    ['sofa','三人沙发',2400,900,'#b7c4b0'],['sofa','双人沙发',1700,880,'#c3cbd6'],['cornersofa','转角沙发',2800,1700,'#b7c4b0'],
    ['armchair','单人沙发',850,850,'#d6b99a'],['beanbag','懒人沙发',800,800,'#e0b98f'],['coffeetable','茶几',1300,650,'#e8dccb'],
    ['sidetable','边几',500,500,'#d9c3a3'],['tvstand','电视柜',2400,400,'#e2cfb4'],['rug','地毯',2400,1700,'#d9cbb8'],
    ['shoecab','鞋柜',1000,350,'#efe6d8'],['shoecab','玄关柜',1400,380,'#e6dccc'],['floorlamp','落地灯',450,450,'#3d3a34'],
    ['plant','绿植',500,500,'#a9c39b'],['plant','大绿植',700,700,'#9dbb8c']]},
  {cat:'餐厨', items:[
    ['table','餐桌',1400,800,'#e2cfb4'],['table','六人餐桌',1800,900,'#d8c2a2'],['roundtable','圆桌',1000,1000,'#e2cfb4'],
    ['chair','餐椅',450,480,'#cfc6b8'],['island','岛台',1800,900,'#e9e5de'],['barstool','吧椅',420,420,'#6b5d4c'],
    ['counter','橱柜台面',1600,600,'#e9e5de'],['stove','燃气灶',750,450,'#dcdcdc'],['ksink','水槽',800,450,'#e1e6ea'],
    ['fridge','冰箱',700,700,'#dfe4e8'],['cabinet','餐边柜',1600,400,'#efe6d8']]},
  {cat:'卫浴', items:[
    ['toilet','马桶',400,700,'#ffffff'],['vanity','浴室柜',800,500,'#eef1f3'],['vanity','双盆浴室柜',1200,500,'#eef1f3'],
    ['shower','淋浴房',900,900,'#e4edf2'],['bathtub','浴缸',1600,750,'#eef3f6'],['washer','洗衣机',600,600,'#e6ebee'],
    ['waterheater','电热水器',800,450,'#f4f4f2'],['cabinet','储物柜',1000,400,'#efe6d8']]},
  {cat:'家电', items:[
    ['tv','65 寸电视',1450,80,'#1d1d1f'],['tv','55 寸电视',1230,80,'#1d1d1f'],['fridge','对开门冰箱',910,700,'#c9ced3'],
    ['aircon','柜机空调',500,380,'#f6f7f8'],['acwall','挂机空调',900,250,'#f6f7f8'],['dishwasher','洗碗机',600,600,'#c9ced3'],
    ['ovencol','蒸烤箱高柜',600,600,'#efe6d8'],['dryer','烘干机',600,600,'#e6ebee'],['purifier','空气净化器',400,300,'#f4f4f2']]},
  {cat:'书房 · 休闲', items:[
    ['desk','长书桌',1600,700,'#d8c2a2'],['officechair','办公椅',620,620,'#4a4f55'],['bookshelf','大书架',1600,350,'#e2cfb4'],
    ['piano','立式钢琴',1500,600,'#1f1d1b'],['treadmill','跑步机',800,1800,'#3a3a3c'],['armchair','阅读椅',750,800,'#c9a98a']]},
];
/* Desktop-only additions: 48 furniture items + a staircase for multi-floor.
 * Web/Parity keeps using LIB (60) so the untouched reference stays exact. */
export const DESKTOP_LIB: LibCategory[] = [
  {cat:'卧室', items:[
    ['bunkbed','上下铺',1000,2000,'#e8d5b5'],['sofabed','沙发床',1900,900,'#c3cbd6'],['tatami','榻榻米',2000,1500,'#e7dccd'],
    ['bedbench','床尾凳',1200,450,'#e2cfb4'],['chest','五斗柜',800,450,'#efe6d8'],['mirror','穿衣镜',500,350,'#e6ebee'],
    ['clothesrack','落地衣架',1000,450,'#b9b3a8'],['changingtable','婴儿护理台',900,600,'#efe3d0']]},
  {cat:'客厅', items:[
    ['chaise','贵妃榻',1600,700,'#c9a98a'],['screen','屏风',1600,400,'#d8c2a2'],['fireplace','壁炉',1200,400,'#cfc6b8'],
    ['pouf','坐墩',500,500,'#e0b98f'],['laddershelf','梯形置物架',800,350,'#e2cfb4'],['aquarium','鱼缸',1200,450,'#cfe3ea'],
    ['grandfatherclock','落地钟',500,350,'#6b5d4c'],['magazinerack','杂志架',400,300,'#d9c3a3']]},
  {cat:'餐厨', items:[
    ['winecab','酒柜',1000,400,'#efe6d8'],['wallcab','吊柜',1000,350,'#e9e5de'],['coffeemachine','咖啡机',350,450,'#c9ced3'],
    ['banquette','卡座',1600,600,'#c9a98a'],['cart','备餐车',800,450,'#e2cfb4'],['highchair','儿童餐椅',550,550,'#efe3d0'],
    ['kitchenshelf','厨房置物架',800,300,'#d9c3a3'],['potrack','锅具挂架',1000,400,'#3a3a3c']]},
  {cat:'卫浴', items:[
    ['mirrorcab','镜柜',800,150,'#eef1f3'],['towelrack','毛巾架',600,120,'#dfe4e8'],['showerbench','浴室凳',500,350,'#e7dccd'],
    ['squattoilet','蹲便器',600,500,'#ffffff'],['urinal','小便器',350,400,'#fbfbf9'],['mopsink','拖把池',500,450,'#e1e6ea'],
    ['bathheater','浴霸',300,300,'#f6f7f8'],['bathshelf','浴室置物架',400,150,'#eef1f3']]},
  {cat:'家电', items:[
    ['microwave','微波炉',500,400,'#c9ced3'],['oven','嵌入式烤箱',600,600,'#2f2f2f'],['hood','抽油烟机',900,500,'#cfd2d4'],
    ['ricecooker','电饭煲',350,300,'#f4f4f2'],['waterdispenser','饮水机',350,350,'#e6ebee'],['dehumidifier','除湿机',350,300,'#f4f4f2'],
    ['fan','落地扇',450,450,'#e6ebee'],['robotvacuum','扫地机器人',350,350,'#3a3a3c']]},
  {cat:'书房 · 休闲', items:[
    ['filecab','文件柜',900,450,'#c9ced3'],['printer','打印机',500,450,'#e6ebee'],['gamingchair','电竞椅',700,700,'#4a4f55'],
    ['easel','画架',600,500,'#d9c3a3'],['yogamat','瑜伽垫',1800,600,'#c9a98a'],['dumbbellrack','哑铃架',1000,500,'#3a3a3c'],
    ['pooltable','台球桌',2400,1300,'#2f5d62'],['digitalpiano','数码钢琴',1300,400,'#1f1d1b']]}
];

const combined = LIB.map(c => ({
  cat: c.cat,
  items: c.items.concat(DESKTOP_LIB.find(d => d.cat === c.cat)?.items ?? [])
}))
const legacyFurniture = combined.flatMap(c => c.items)
const relocated = new Set<LibCategory['items'][number]>()

export const STORAGE_LIB = STORAGE_GROUPS.map(group => {
  const legacy = legacyFurniture.filter(([type, name]) => group.legacyTypes?.includes(type) || group.legacyNames?.includes(name))
  legacy.forEach(item => relocated.add(item))
  return { zh: group.zh, en: group.en, items: legacy.concat(group.items.map(asLibItem)) }
})

const roomFurniture = combined.map(c => ({
  cat: c.cat,
  items: c.items.filter(item => !relocated.has(item)).concat(EXTRA_LIB.find(d => d.cat === c.cat)?.items ?? [])
})).concat(EXTRA_LIB.filter(d => !LIB.some(c => c.cat === d.cat)))

const originalAppliances = roomFurniture.flatMap(c => c.items).filter(item => applianceTypes.has(item[0]))
export const APPLIANCE_LIB = APPLIANCE_SECTIONS.map(section => ({
  zh: section.zh,
  en: section.en,
  items: originalAppliances.filter(item => section.existing.includes(item[0])).map(applianceCard)
    .concat(section.additions.map(asLibItem))
}))

export const ALL_LIB: LibCategory[] = roomFurniture.filter(c => c.cat !== '家电').map(c => ({
  cat: c.cat, items: c.items.filter(([type]) => !applianceTypes.has(type))
})).concat(
  { cat: '收纳', items: STORAGE_LIB.flatMap(group => group.items) },
  { cat: '家电', items: APPLIANCE_LIB.flatMap(group => group.items) }
)

export interface WallPreset { kind: Wall[4]; thickness: number; height: number }
export interface OpeningPreset {
  kind: OpeningKind
  width: number
  fullHeight?: boolean
  leaf?: boolean
  sill?: number
  head?: number
}
export interface ArchAsset {
  key: string
  zh: string
  en: string
  hintZh?: string
  hintEn?: string
  wall?: WallPreset
  opening?: OpeningPreset
}

export const ARCH_LIB: ArchAsset[] = [
  { key: 'wall-ext', zh: '外墙', en: 'Exterior Wall', hintZh: '240 mm', wall: { kind: 'e', thickness: 240, height: DEFAULT_STOREY_HEIGHT } },
  { key: 'wall-bearing', zh: '承重墙', en: 'Load-bearing Wall', hintZh: '240 mm', wall: { kind: 'b', thickness: 240, height: DEFAULT_STOREY_HEIGHT } },
  { key: 'wall-partition', zh: '隔墙', en: 'Partition', hintZh: '120 mm', wall: { kind: 'n', thickness: 120, height: DEFAULT_STOREY_HEIGHT } },
  { key: 'wall-low', zh: '矮墙', en: 'Half Wall', hintZh: '高 1000 mm', hintEn: '1000 mm high', wall: { kind: 'low', thickness: 120, height: 1000 } },
  { key: 'room', zh: '房间', en: 'Room', hintZh: '拖矩形', hintEn: 'Drag a rectangle' },
  { key: 'hole', zh: '楼板洞', en: 'Floor Opening', hintZh: '拖矩形', hintEn: 'Drag a rectangle' },
  { key: 'door', zh: '门', en: 'Swing Door', opening: { kind: 'door', width: 880 } },
  { key: 'doorway', zh: '门洞', en: 'Doorway', opening: { kind: 'door', width: 1000, leaf: false } },
  { key: 'window', zh: '窗户', en: 'Window', opening: { kind: 'window', width: 1200, sill: 900, head: 2400 } },
  { key: 'frenchwindow', zh: '落地窗', en: 'Full-height Window', opening: { kind: 'window', width: 1800, sill: 100, head: 2600 } },
  { key: 'clerestory', zh: '高侧窗', en: 'Clerestory Window', opening: { kind: 'window', width: 1600, sill: 1900, head: 2550 } },
  { key: 'ribbonwindow', zh: '厨房横窗', en: 'Kitchen Ribbon Window', opening: { kind: 'window', width: 1800, sill: 1100, head: 1750 } },
  { key: 'slide', zh: '推拉门', en: 'Sliding Door', opening: { kind: 'slide', width: 1600 } },
  { key: 'arch', zh: '通高连通口', en: 'Full-height Passage', hintZh: '地面到墙顶', hintEn: 'Floor to wall top', opening: { kind: 'passage', width: 1400, fullHeight: true } },
  ...ARCH_OBJECTS.map(([key, zh, en]) => ({ key, zh, en }))
]

export const typeColor = (t: string): string => { for (const c of [...ALL_LIB, ...LIB]) for (const i of c.items) if (i[0]===t) return i[4]; return '#eee'; };

let _n = 1;
export const uid = (): string => 'f' + Date.now().toString(36) + (_n++);
export const F = (type: string, name: string, cx: number, cy: number, w: number, d: number, rot = 0, color?: string): Furniture => ({id:uid(),type,name,cx,cy,w,d,rot,color:color||typeColor(type)});
