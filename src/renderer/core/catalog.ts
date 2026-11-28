import { APPLIANCE_MODELS } from './appliances'
import type { LibItem } from './types'

type Asset = [type: string, zh: string, en: string, width: number, depth: number, height: number, color: string]
type StorageAsset = [...Asset, layout: string]

export const STORAGE = [
  ['slidewardrobe', '移门衣柜', 'Sliding Wardrobe', 1800, 630, 2200, '#b7a68f', 'sliding'],
  ['cornerwardrobe', '转角衣柜', 'Corner Wardrobe', 1600, 1200, 2200, '#b79b7e', 'corner'],
  ['openwardrobe', '开放式衣帽柜', 'Open Wardrobe', 1200, 550, 2050, '#c1a789', 'hanging'],
  ['entrylocker', '挂衣换鞋柜', 'Hall Tree', 1100, 420, 1900, '#b8936d', 'hall'],
  ['flipshoe', '翻斗鞋柜', 'Tilt-out Shoe Cabinet', 1050, 220, 1010, '#bdc8c1', 'tilt'],
  ['shoerack', '多层鞋架', 'Open Shoe Rack', 780, 330, 640, '#b38e66', 'shoe'],
  ['locker', '多门储物柜', 'Compartment Locker', 900, 450, 1800, '#839997', 'locker'],
  ['workshopcab', '工具抽屉柜', 'Rolling Tool Chest', 760, 480, 920, '#aa6050', 'tool'],
  ['rolltopcab', '卷帘文件柜', 'Tambour Cabinet', 1000, 450, 1150, '#819da0', 'tambour'],
  ['glassdisplay', '玻璃展示柜', 'Glass Display Cabinet', 850, 390, 1750, '#7e796c', 'glass'],
  ['broomcloset', '清洁工具高柜', 'Utility Broom Cabinet', 650, 510, 1900, '#b8c0ae', 'broom'],
  ['floatingcab', '悬挂斗柜', 'Floating Drawer Cabinet', 1150, 370, 460, '#ac8f70', 'floating'],
  ['deskpedestal', '桌下活动柜', 'Mobile Pedestal', 420, 520, 590, '#8d9da0', 'pedestal'],
  ['safe', '保险柜', 'Safe', 460, 430, 630, '#676c70', 'safe'],
  ['cubeorganizer', '方格组合柜', 'Cube Organizer', 1470, 390, 1470, '#bf9a77', 'cube'],
  ['stepshelf', '阶梯格架', 'Stepped Cubby Shelf', 1200, 380, 1200, '#b88663', 'step'],
  ['cornershelf', '转角层架', 'Corner Shelving', 520, 520, 1580, '#ae9576', 'cornerShelf'],
  ['garagerack', '重型仓储架', 'Heavy-duty Shelving', 1200, 550, 1900, '#647985', 'industrial'],
  ['metalrack5', '白色五层货架', 'White 5-Tier Metal Shelving', 1500, 500, 2500, '#e3e9e6', 'metalrack5'],
  ['wallrails', '壁轨置物系统', 'Wall-track Shelving', 1050, 360, 1350, '#a79379', 'rails'],
  ['pegboard', '洞洞板收纳', 'Pegboard Organizer', 760, 135, 570, '#c09d75', 'peg'],
  ['floatingshelf', '壁挂一字搁板', 'Floating Shelf', 900, 240, 50, '#af8966', 'ledge'],
  ['wirebasketunit', '抽拉网篮架', 'Wire Basket Drawers', 500, 520, 1040, '#8f9895', 'wire'],
  ['toybinrack', '斜口玩具收纳架', 'Angled Toy Bin Rack', 880, 390, 880, '#c8a886', 'toy'],
  ['utilitytrolley', '三层窄缝推车', 'Slim Utility Trolley', 250, 440, 850, '#829e98', 'trolley'],
  ['blanketchest', '翻盖储物长箱', 'Lift-top Blanket Chest', 1050, 450, 490, '#ae835c', 'chest'],
  ['ottomanstorage', '软包储物坐凳', 'Storage Ottoman', 560, 480, 420, '#9caba5', 'ottoman'],
  ['underbedbox', '床底带轮收纳盒', 'Wheeled Under-bed Box', 800, 600, 170, '#8c9da0', 'underbed'],
  ['clearbox', '透明扣盖收纳箱', 'Clear Latching Tote', 570, 390, 280, '#afc4c7', 'clear'],
  ['stackcrate', '敞口周转筐', 'Stackable Open Crate', 600, 400, 320, '#77918a', 'crate'],
  ['wovenbasket', '藤编提手篮', 'Woven Carry Basket', 460, 330, 310, '#bb986e', 'woven'],
  ['fabriccube', '布艺折叠收纳盒', 'Folding Fabric Cube', 330, 380, 330, '#948991', 'fabric'],
  ['laundrysorter', '三格脏衣分拣篮', 'Laundry Sorter', 740, 370, 780, '#a59a88', 'laundry'],
  ['dometrunk', '弧盖旅行箱', 'Domed Storage Trunk', 780, 440, 490, '#946a54', 'trunk'],
  ['deckbox', '户外防雨收纳箱', 'Outdoor Deck Box', 1300, 620, 650, '#80867c', 'deck'],
  ['gardenlocker', '户外双门工具柜', 'Outdoor Utility Cabinet', 780, 490, 1730, '#83877c', 'garden'],
  ['partsbins', '零件抽屉柜', 'Parts Organizer', 520, 220, 450, '#74828a', 'parts'],
  ['lettertray', '叠层文件托盘', 'Stacked Document Trays', 280, 350, 220, '#7d8c91', 'trays'],
  ['sportorganizer', '球具收纳架', 'Sports Gear Rack', 950, 420, 1200, '#7c8886', 'sports'],
  ['bikestand', '自行车落地支架', 'Bike Floor Stand', 420, 640, 550, '#647479', 'bike'],
  ['recordcab', '黑胶唱片柜', 'Vinyl Record Cabinet', 880, 430, 800, '#a57c5b', 'records'],
  ['sewingcab', '折翼缝纫收纳桌', 'Drop-leaf Sewing Cabinet', 1100, 450, 760, '#b4957a', 'sewing'],
  ['entryhooks', '玄关挂钩搁板', 'Entry Hook Shelf', 820, 220, 280, '#ad8d6e', 'hooks'],
  ['umbrellaorganizer', '伞桶', 'Umbrella Stand', 320, 320, 570, '#668087', 'umbrella'],
  ['modularbincab', '斜口零件盒架', 'Open-front Bin Rack', 760, 320, 1330, '#809a9d', 'bins'],
] satisfies StorageAsset[]

export const CABINET_MODULES = [
  ['sinkbase','水槽地柜','Sink Base Cabinet',800,600,900,'#acb9ac','sink'],
  ['hobbase','灶具地柜','Cooktop Base Cabinet',800,600,900,'#acb9ac','hob'],
  ['drawerbase','三抽地柜','Three-drawer Base Cabinet',600,600,900,'#acb9ac','drawers'],
  ['dishwasherbay','嵌入式洗碗机柜位','Built-in Dishwasher Bay',640,600,900,'#acb9ac','washerbay'],
  ['fridgehousing','冰箱高柜柜位','Tall Refrigerator Housing',980,720,2250,'#acb9ac','fridgebay'],
  ['narrowbase','地柜窄拉篮','Narrow Base Pull-out',200,600,900,'#acb9ac','pullout'],
  ['cabinetfiller','橱柜收口板','Cabinet Filler',80,600,900,'#acb9ac','filler'],
  ['wardroberail','衣柜挂衣模块','Wardrobe Hanging Module',600,580,2200,'#b99c7f','hanging'],
  ['wardrobeshelves','衣柜叠衣模块','Wardrobe Shelf Module',600,580,2200,'#b99c7f','shelves'],
  ['wardrobedrawers','衣柜抽屉模块','Wardrobe Drawer Module',600,580,2200,'#b99c7f','drawers'],
] satisfies StorageAsset[]

export const cabinetLayouts = new Map(CABINET_MODULES.map(([type,,,,,,,layout]) => [type,layout]))

export const ROOM_ASSETS: Record<string, (Asset | StorageAsset)[]> = {
  '卧室': [
    ['headlessbed', '无床头双人床', 'Headboard-free Double Bed', 1800, 2000, 830, '#c9d6df'],
    ['headboard', '独立软包床头板', 'Freestanding Upholstered Headboard', 1800, 85, 1080, '#bca38b'],
    ['floorheadboard', '落地软包床头板', 'Floor-standing Upholstered Headboard', 1800, 105, 1100, '#bca38b'],
    ['builtinwardrobe', '嵌入式衣柜', 'Built-in Wardrobe', 1800, 590, 2240, '#bbac9b'],
    ['floornightstand', '落地床头柜', 'Floor-standing Bedside Cabinet', 480, 420, 540, '#ad8e6d'],
    ['loftbed', '高架床带书桌', 'Loft Bed with Desk', 1050, 2050, 1850, '#acb8a9'],
    ['murphybed', '壁床', 'Wall Bed', 1580, 460, 2200, '#baa48b'],
    ['daybed', '三面围边床', 'Daybed', 930, 2040, 850, '#beaaa2'],
    ['canopybed', '四柱架子床', 'Four-poster Bed', 1680, 2120, 2140, '#ad927c'],
  ],
  '客厅': [
    ['tablelamp', '台灯', 'Table Lamp', 260, 260, 440, '#e8dccb'],
    ['rocker', '摇椅', 'Rocking Chair', 680, 870, 970, '#ab8868'],
    ['recliner', '可躺单椅', 'Recliner', 950, 1040, 1070, '#ab9184'],
    ['nesttables', '套叠茶几', 'Nesting Tables', 1130, 670, 490, '#af987f'],
    ['ceilingpendant', '餐吊灯', 'Pendant Light', 400, 400, 520, '#c18f61'],
  ],
  '餐厨': [
    ['ksinksingle', '单槽水槽', 'Single-bowl Kitchen Sink', 620, 470, 467, '#c7ccd1'],
    ['ovencavity', '嵌入式烤箱柜位', 'Built-in Oven Cabinet Bay', 620, 610, 920, '#acb9ac'],
    ['applianceniche', '嵌入式家电柜位', 'Built-in Appliance Niche', 830, 590, 660, '#b4b4a6'],
    ['pantrypullout', '高柜抽拉篮', 'Pull-out Pantry', 450, 600, 2050, '#b5ad9c'],
    ['cornerbasecab', '转角橱柜', 'Corner Base Cabinet', 1000, 1000, 900, '#aeb9ac'],
    ['platehutch', '上架式餐具柜', 'Plate-rack Hutch', 1200, 460, 1900, '#bb9e7d'],
    ['dropleaftable', '折翼餐桌', 'Drop-leaf Table', 1200, 800, 750, '#bc9a79'],
    ['breakfastbar', '壁挂早餐台', 'Wall-mounted Breakfast Bar', 1250, 470, 970, '#b59679'],
  ],
  '卫浴': [
    ['linentower', '卫浴毛巾高柜', 'Linen Tower', 420, 330, 1700, '#aebcbb'],
    ['pedestalsink', '柱盆', 'Pedestal Sink', 570, 480, 850, '#e3e9e8'],
    ['walkinshower', '一字玻璃淋浴隔断', 'Walk-in Shower Screen', 1100, 60, 2050, '#a8c3ca'],
    ['cornerbath', '转角浴缸', 'Corner Bathtub', 1350, 1350, 560, '#d9e4e7'],
  ],
  '家电': [
    ['chestfreezer', '卧式冷柜', 'Chest Freezer', 950, 620, 850, '#bcc9ca'],
    ['stacklaundry', '洗烘叠放组合', 'Stacked Laundry Pair', 650, 690, 1730, '#b1bfc2'],
    ['projector', '吊装投影仪', 'Ceiling-mounted Projector', 365, 300, 240, '#b8bfc1'],
    ['minifridge', '台下小冰箱', 'Under-counter Fridge', 530, 560, 820, '#94a7ad'],
  ],
  '橱柜模块': CABINET_MODULES.slice(0,7),
  '书房 · 休闲': [
    ['sidecabinetdesk', '双抽侧柜书桌', 'Desk with Two-drawer Side Cabinet', 1450, 650, 750, '#c3a582'],
    ['standingdesk', '电动升降桌', 'Standing Desk', 1400, 700, 1120, '#bc9f80'],
    ['cornerdesk', '转角工作台', 'L-shaped Workstation', 1600, 1400, 750, '#b69472'],
    ['workbench', '台钳工作台', 'Workbench with Vise', 1400, 650, 940, '#b99a74'],
    ['exercisebike', '动感单车', 'Exercise Bike', 550, 1150, 1200, '#6b777a'],
    ['pingpong', '乒乓球桌', 'Table Tennis Table', 1525, 2740, 760, '#618285'],
  ],
  '户外 · 阳台': [
    ['balconychair', '户外躺椅', 'Outdoor Lounger', 640, 1810, 820, '#a59379'],
    ['porchswing', '双人秋千椅', 'Porch Swing', 1730, 1200, 1680, '#a48f77'],
    ['patioumbrella', '户外遮阳伞', 'Patio Umbrella', 2400, 2400, 2400, '#c19775'],
    ['planterbox', '长槽种植箱', 'Raised Planter', 1100, 420, 610, '#a88666'],
    ['charcoalgrill', '球形烤炉', 'Kettle Grill', 620, 630, 970, '#6a7173'],
    ['dryingrack', '折叠晾衣翼架', 'Folding Drying Rack', 1500, 580, 1100, '#92a8a7'],
  ],
}

export const ARCH_OBJECTS: Asset[] = [
  ['stairs', '楼梯', 'Staircase', 1000, 3000, 2800, '#d9c3a3'],
  ['switchbackstairs', '双跑折返楼梯', 'Switchback Staircase', 1950, 2950, 2800, '#bda384'],
  ['spiralstairs', '螺旋楼梯', 'Spiral Staircase', 1600, 1600, 2800, '#a89075'],
  ['entrysteps', '入户台阶', 'Entry Steps', 1450, 880, 450, '#a5a8a3'],
  ['ramp', '坡道', 'Ramp', 1150, 2600, 300, '#a8aba6'],
  ['column', '柱子', 'Column', 300, 300, 2800, '#d9c3a3'],
  ['roundcolumn', '圆柱', 'Round Column', 400, 400, 2800, '#b9afa1'],
  ['ceilingbeam', '顶梁', 'Ceiling Beam', 2800, 240, 320, '#b3a899'],
  ['slatpartition', '木格栅隔断', 'Slatted Partition', 1500, 120, 2600, '#b5916e'],
  ['balustrade', '竖杆栏杆', 'Picket Railing', 1600, 120, 1050, '#718183'],
  ['glassrail', '玻璃栏板', 'Glass Balustrade', 1600, 120, 1050, '#92b4bd'],
  ['raiseddeck', '抬高地台', 'Raised Platform', 1500, 1200, 240, '#b99977'],
]

export const asLibItem = ([type, name, , w, d, , color]: Asset | StorageAsset): LibItem => [type, name, w, d, color]

const ROOM_MODELS = Object.values(ROOM_ASSETS).flat()
const assets = [...STORAGE, ...CABINET_MODULES.slice(7), ...ROOM_MODELS, ...ARCH_OBJECTS, ...APPLIANCE_MODELS]
export const assetNames = Object.fromEntries(assets.map(([, zh, en]) => [zh, en]))
export const modelHeights = new Map(assets.map(([type, , , , , height]) => [type, height / 1000]))
export const storageLayouts = new Map(STORAGE.map(([type, , , , , , , layout]) => [type, layout]))
export const architectureObjects = new Map(ARCH_OBJECTS.map(asset => [asset[0], asLibItem(asset)]))
export const stairTypes = new Set(['stairs', 'switchbackstairs', 'spiralstairs'])
