import { beforeEach, describe, expect, it } from 'vitest'
import { WALLS, WINS, DOORS, SLIDES, ROOMS, MATS, LIB, ALL_LIB, DESKTOP_LIB, ARCH_LIB, APPLIANCE_LIB, F, uid, typeColor } from '../../src/renderer/core/data'
import { APPLIANCE_SECTIONS, applianceTypes } from '../../src/renderer/core/appliances'
import { defaultFurniture, defaultState, fixState } from '../../src/renderer/core/defaults'
import { area, perim, bbox, aabb, fmt, norm, shade, hex2rgb, snapMove, snapPoint, pushOut } from '../../src/renderer/core/geometry'
import { ui, view, replaceState, undoStack, redoStack } from '../../src/renderer/core/state'
import { setLangCode, tr, nm, LANG } from '../../src/renderer/core/i18n'
import type { Furniture } from '../../src/renderer/core/types'

const f = (cx: number, cy: number, w = 100, d = 100, rot = 0): Furniture => ({
  id: 'test', type: 'table', name: 'Table', cx, cy, w, d, rot, color: '#ccc'
})

beforeEach(() => {
  replaceState(defaultState())
  ui.tool = 'select'; ui.sel = null; ui.mA = null; ui.mCur = null
  ui.layers = { dims: true, labels: true, furn: true, grid: false, bearing: false, wallSnap: true }
  view.x0 = 0; view.y0 = 0; view.s = .06
  undoStack.length = 0; redoStack.length = 0
  setLangCode('zh')
})

describe('floor plan data', () => {
  it('has the exact reference counts', () => {
    expect(ROOMS).toHaveLength(13)
    expect(WALLS).toHaveLength(48)
    expect(WINS).toHaveLength(12)
    expect(DOORS).toHaveLength(6)
    expect(SLIDES).toHaveLength(2)
    expect(LIB).toHaveLength(6)
    expect(LIB.reduce((n, c) => n + c.items.length, 0)).toBe(60)
    expect(DESKTOP_LIB.reduce((n, c) => n + c.items.length, 0)).toBe(48)
    expect(ALL_LIB.reduce((n, c) => n + c.items.length, 0)).toBe(229)
    expect(ARCH_LIB).toHaveLength(26)
  })

  it('desktop additions have unique type + name pairs', () => {
    const all = ALL_LIB.flatMap((c) => c.items)
    const keys = all.map((i) => `${i[0]}|${i[1]}`)
    expect(new Set(keys).size).toBe(keys.length)
    expect(typeColor('bunkbed')).toBe('#e8d5b5')
  })

  it('consolidates every household appliance and keeps specific desktop fridge types', () => {
    const appliances = APPLIANCE_LIB.flatMap(group => group.items)
    const other = ALL_LIB.filter(group => group.cat !== '家电').flatMap(group => group.items)
    expect(appliances).toHaveLength(65)
    expect(other.some(([type]) => applianceTypes.has(type))).toBe(false)
    expect(appliances.map(([type]) => type)).toEqual(expect.arrayContaining([
      'fridgebottom', 'fridgeside', 'fridgecross', 'fridgefrench', 'washer', 'washertop', 'washertwin',
      ...APPLIANCE_SECTIONS.flatMap(group => group.additions.map(([type]) => type))
    ]))
  })

  it('computes the original room areas and net total', () => {
    expect(area(ROOMS[0].poly)).toBeCloseTo(12.3679, 4)
    const total = ROOMS.filter(r => r.counted !== false).reduce((a, r) => a + area(r.poly), 0)
    expect(total).toBeCloseTo(87.18, 2)
  })

  it('keeps material prices and library defaults', () => {
    expect(MATS.wood).toEqual({ name: '橡木地板', price: 320, sw: '#d8b88a' })
    expect(LIB[0].items[0]).toEqual(['bed', '双人床 1.8m', 1800, 2000, '#c9d6df'])
    expect(typeColor('bed')).toBe('#c9d6df')
    expect(typeColor('unknown')).toBe('#eee')
  })
})

describe('defaults and persistence normalization', () => {
  it('creates 46 default furniture items and 13 room states', () => {
    const s = defaultState()
    expect(s.furniture).toHaveLength(46)
    expect(Object.keys(s.rooms)).toHaveLength(13)
    expect(s.demolished).toEqual([])
    expect(s.measures).toEqual([])
    expect(defaultFurniture()).toHaveLength(46)
  })

  it('fixState merges missing fields without changing furniture', () => {
    const s = fixState({ furniture: [{ id: 'x', type: 'table', name: 'T', cx: 0, cy: 0, w: 1, d: 1, rot: 0, color: '#000' }] })
    expect(s.furniture).toHaveLength(1)
    expect(s.rooms.master).toEqual({ name: '主卧室', mat: 'wood' })
    expect(s.demolished).toEqual([])
    expect(s.measures).toEqual([])
  })

  it('ids are unique and prefixed', () => {
    const a = uid(), b = uid()
    expect(a).toMatch(/^f/)
    expect(a).not.toBe(b)
    expect(F('bed', '双人床', 0, 0, 1800, 2000).color).toBe('#c9d6df')
  })
})

describe('geometry', () => {
  it('perimeter and bbox match', () => {
    expect(perim(ROOMS[0].poly)).toBeCloseTo(14.08, 2)
    expect(bbox(ROOMS[0].poly)).toEqual([6600, 0, 10270, 3370])
  })

  it('rotated AABB', () => {
    expect(aabb(f(0, 0, 100, 50, 0))).toEqual({ hw: 50, hh: 25 })
    const r = aabb(f(0, 0, 100, 50, 90))
    expect(r.hw).toBeCloseTo(25, 6)
    expect(r.hh).toBeCloseTo(50, 6)
  })

  it('number formatting and color helpers', () => {
    expect(fmt(1.234, 2)).toBe('1.23')
    expect(norm(-90)).toBe(270)
    expect(norm(370)).toBe(10)
    expect(hex2rgb('#abc')).toEqual([170, 187, 204])
    expect(shade('#808080', .5)).toBe('#404040')
  })

  it('snaps moves to the 10 mm grid', () => {
    const item = f(1000, 1000)
    expect(snapMove(item, 1003, 1007)).toEqual([1000, 1010])
    expect(snapPoint({ x: 1003, y: 1007 })).toEqual({ x: 1000, y: 1010 })
  })

  it('shift locks measurement to the dominant axis', () => {
    view.s = 2
    ui.mA = { x: 0, y: 1000 }
    expect(snapPoint({ x: 500, y: 1040 }, true)).toEqual({ x: 500, y: 1000 })
    expect(snapPoint({ x: 500, y: 1900 }, true)).toEqual({ x: 0, y: 1900 })
  })

  it('pushOut pushes a furniture item out of the top wall', () => {
    const item = f(3000, 0, 400, 200)
    pushOut(item)
    expect(item.cy).toBe(100)
  })
})

describe('i18n', () => {
  it('translates built-in names but not custom names', () => {
    setLangCode('en')
    expect(nm('主卧室')).toBe('Master Bedroom')
    expect(nm('我的房间')).toBe('我的房间')
    setLangCode('zht')
    expect(nm('主卧室')).toBe('主臥室')
    expect(nm('橡木地板')).toBe('橡木地板')
  })

  it('applies phrase-aware simplification to traditional conversion', () => {
    setLangCode('zht')
    expect(tr('布置', 'Layout')).toBe('佈置')
    expect(tr('复制', 'Duplicate')).toBe('複製')
    expect(tr('台面', 'Counter')).toBe('檯面')
    setLangCode('en')
    expect(tr('撤销', 'Undo')).toBe('Undo')
    setLangCode('zh')
    expect(tr('撤销', 'Undo')).toBe('撤销')
    expect(LANG).toBe('zh')
  })
})