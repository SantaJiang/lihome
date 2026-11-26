# Furniture dimensions and sources

The table records the first 48 desktop furniture additions and the straight staircase.
The desktop library now contains 219 entries, including 56 under Storage and 65 under Appliances.
The Web/parity build has the original 60. The library stores **width × depth in mm**;
3D models use **height in metres** internally. The table below records the authoring
dimensions (W×D×H) and the reference used.

Source codes:

- **G26** — GB/T 3326-2016《家具 桌、椅、凳类主要尺寸》 (tables/chairs/stools)
- **G27** — GB/T 3327-2016《家具 柜类主要尺寸》 (storage units)
- **G28** — GB/T 3328-2016《家具 床类主要尺寸》 (beds)
- **D** — Dimensions.com furniture database
- **N** — Neufert, *Architects' Data*
- **K** — 600 mm kitchen module / common appliance dimensions (industry convention,
  not a formal national standard)

| # | Category | type | 中文名 | English | W×D×H (mm) | Source |
|---|---|---|---|---|---|---|
| 1 | 卧室 | `bunkbed` | 上下铺 | Bunk Bed | 1000×2000×1800 | G28 (bunk 800–1520 × 1900–2020) |
| 2 | 卧室 | `sofabed` | 沙发床 | Sofa Bed | 1900×900×850 | D |
| 3 | 卧室 | `tatami` | 榻榻米 | Tatami | 2000×1500×400 | D/N |
| 4 | 卧室 | `bedbench` | 床尾凳 | Bed Bench | 1200×450×420 | D + G26 (seat 400–440) |
| 5 | 卧室 | `chest` | 五斗柜 | 5-Drawer Chest | 800×450×1200 | G27 (depth 450, width 600–900) |
| 6 | 卧室 | `mirror` | 穿衣镜 | Floor Mirror | 500×350×1700 | D |
| 7 | 卧室 | `clothesrack` | 落地衣架 | Clothing Rack | 1000×450×1600 | D |
| 8 | 卧室 | `changingtable` | 婴儿护理台 | Changing Table | 900×600×900 | D |
| 9 | 客厅 | `chaise` | 贵妃榻 | Chaise Lounge | 1600×700×800 | D |
| 10 | 客厅 | `screen` | 屏风 | Folding Screen | 1600×400×1800 | D |
| 11 | 客厅 | `fireplace` | 壁炉 | Fireplace | 1200×400×1100 | D |
| 12 | 客厅 | `pouf` | 坐墩 | Pouf | 500×500×420 | D + G26 |
| 13 | 客厅 | `laddershelf` | 梯形置物架 | Ladder Shelf | 800×350×1800 | D |
| 14 | 客厅 | `aquarium` | 鱼缸 | Aquarium | 1200×450×1500 | D |
| 15 | 客厅 | `grandfatherclock` | 落地钟 | Grandfather Clock | 500×350×2000 | D |
| 16 | 客厅 | `magazinerack` | 杂志架 | Magazine Rack | 400×300×1000 | D |
| 17 | 餐厨 | `winecab` | 酒柜 | Wine Cabinet | 1000×400×1800 | G27 |
| 18 | 餐厨 | `wallcab` | 吊柜 | Wall Cabinet | 1000×350×700 | G27/K (bottom 1500) |
| 19 | 餐厨 | `coffeemachine` | 咖啡机 | Coffee Machine | 350×450×450 | D |
| 20 | 餐厨 | `banquette` | 卡座 | Banquette | 1600×600×850 | D |
| 21 | 餐厨 | `cart` | 备餐车 | Kitchen Cart | 800×450×850 | D |
| 22 | 餐厨 | `highchair` | 儿童餐椅 | High Chair | 550×550×1000 | D |
| 23 | 餐厨 | `kitchenshelf` | 厨房置物架 | Kitchen Shelf | 800×300×1600 | D |
| 24 | 餐厨 | `potrack` | 锅具挂架 | Pot Rack | 1000×400×900 | D (bottom 1500) |
| 25 | 卫浴 | `mirrorcab` | 镜柜 | Medicine Cabinet | 800×150×700 | D (bottom 1200) |
| 26 | 卫浴 | `towelrack` | 毛巾架 | Towel Bar | 600×120×100 | D (height 1200) |
| 27 | 卫浴 | `showerbench` | 浴室凳 | Shower Bench | 500×350×450 | D + G26 |
| 28 | 卫浴 | `squattoilet` | 蹲便器 | Squat Toilet | 600×500×250 | D |
| 29 | 卫浴 | `urinal` | 小便器 | Urinal | 350×400×700 | D |
| 30 | 卫浴 | `mopsink` | 拖把池 | Mop Sink | 500×450×600 | D |
| 31 | 卫浴 | `bathheater` | 浴霸 | Bath Heater | 300×300×100 | K (300×300 ceiling module) |
| 32 | 卫浴 | `bathshelf` | 浴室置物架 | Bathroom Shelf | 400×150×600 | D |
| 33 | 家电 | `microwave` | 微波炉 | Microwave | 500×400×300 | D |
| 34 | 家电 | `oven` | 嵌入式烤箱 | Built-in Oven | 600×600×600 | K (600 mm module) |
| 35 | 家电 | `hood` | 抽油烟机 | Range Hood | 900×500×600 | K (Chinese 900 mm hood) |
| 36 | 家电 | `ricecooker` | 电饭煲 | Rice Cooker | 350×300×250 | D |
| 37 | 家电 | `waterdispenser` | 饮水机 | Water Dispenser | 350×350×1000 | D |
| 38 | 家电 | `dehumidifier` | 除湿机 | Dehumidifier | 350×300×600 | D |
| 39 | 家电 | `fan` | 落地扇 | Pedestal Fan | 450×450×1200 | D |
| 40 | 家电 | `robotvacuum` | 扫地机器人 | Robot Vacuum | 350×350×100 | D |
| 41 | 书房·休闲 | `filecab` | 文件柜 | File Cabinet | 900×450×1800 | G27 |
| 42 | 书房·休闲 | `printer` | 打印机 | Printer | 500×450×300 | D |
| 43 | 书房·休闲 | `gamingchair` | 电竞椅 | Gaming Chair | 700×700×1300 | D + G26 |
| 44 | 书房·休闲 | `easel` | 画架 | Easel | 600×500×1700 | D |
| 45 | 书房·休闲 | `yogamat` | 瑜伽垫 | Yoga Mat | 1800×600×6 | D |
| 46 | 书房·休闲 | `dumbbellrack` | 哑铃架 | Dumbbell Rack | 1000×500×800 | D |
| 47 | 书房·休闲 | `pooltable` | 台球桌 | Pool Table | 2400×1300×800 | D (7 ft) |
| 48 | 书房·休闲 | `digitalpiano` | 数码钢琴 | Digital Piano | 1300×400×800 | D |
| 49 | 建筑 | `stairs` | 楼梯 | Staircase | 1000×3000×2800 | Multi-floor circulation; 16 risers |

## Notes

- These are **authoring dimensions**, not a substitute for a structural/ergonomic
  review. GB/T values are ranges; a representative value within the range was chosen
  so the procedural model reads correctly at plan scale.
- Heights are used by the 3D models; the catalog stores only W×D.
- Desktop catalog entries have unique type and display-name pairs. Some earlier size
  variants intentionally share a model type.
- All models are procedural (no glTF/textures) and reuse the original rounded-box /
  muted-palette style. Wall-mounted items (wall cabinet, mirror cabinet, towel bar,
  range hood, pot rack, bath heater, urinal, bathroom shelf) are lifted to their
  installation height.

## References

- GB/T 3326-2016: <https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=0C497FF8C85FCAE7A6D790CE5D4F8BA5>
- GB/T 3327-2016: <https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=12568928D20700CCAD1EFF9CD43B35A6>
- GB/T 3328-2016: <https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=E27B477533A5AA2D371853F067258E60>
- Dimensions.com furniture: <https://www.dimensions.com/classifications/furniture>
- First In Architecture metric furniture data: <https://www.firstinarchitecture.co.uk/metric-data-08-standard-furniture-sizes/>
- Neufert, *Architects' Data*: <https://www.uceb.eu/DATA/CivBook/03.%20Architect_s%20Data.pdf>

## Expanded desktop library

The defaults for the 76 newer furniture models and the placeable architecture
components are defined in [catalog.ts](../src/renderer/core/catalog.ts). Each item
uses editable width and depth in the plan and a representative model height.
Searchable Storage groups cover wardrobes and entryway, cabinets and drawers,
shelving and wall storage, boxes and baskets, and specialty storage.

The following manufacturer guides informed the form and scale of selected generic
models. The listed catalog values are planning defaults.

- Sliding and corner wardrobes [IKEA PAX & KOMPLEMENT](https://www.ikea.com/gb/en/files/pdf/f7/10/f710a7f8/uk_jan26_pax_komplement_buying_guide_a4.pdf)
- Shallow tilt-out shoe storage [IKEA HEMNES](https://www.ikea.com/gb/en/files/pdf/12/f9/12f91dc7/hemnes_bedroom_buying_guide_jan26.pdf)
- Wall-mounted tracks and folding fabric bins [IKEA BOAXEL](https://www.ikea.com/ca/en/files/pdf/34/bf/34bf673e/boaxel-buying-guide-fy24-l1-en.pdf)
- Transparent latching bins [IKEA SAMLA](https://www.ikea.com/us/en/cat/samla-series-12553/)
- Modular pegboard organizers [IKEA SKÅDIS](https://www.ikea.com/us/en/p/skadis-pegboard-combination-s89406365/)


## Appliance variants

[appliances.ts](../src/renderer/core/appliances.ts) lists the desktop appliance
families and default W×D×H dimensions. The refrigeration cards specify door layout
independently of editable width and depth. Appliance structure and proportions
were informed by [Haier's appliance families](https://www.haier.com/markets/haieryjxl/)
and [its cross-door refrigerator specifications](https://www.haier.com/cooling/20250924_271972.shtml).
