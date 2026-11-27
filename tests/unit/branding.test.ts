import { describe, expect, it } from 'vitest'
import { MENU_STRINGS } from '../../src/shared/menu-strings'

describe('product display name', () => {
  it('is 立家 for Chinese and Lihome for English', () => {
    expect(MENU_STRINGS.zh.appName).toBe('立家')
    expect(MENU_STRINGS.zht.appName).toBe('立家')
    expect(MENU_STRINGS.en.appName).toBe('Lihome')
  })

  it('keeps About and Quit in the same language', () => {
    expect(MENU_STRINGS.zh.about.title).toBe('立家')
    expect(MENU_STRINGS.zht.about.title).toBe('立家')
    expect(MENU_STRINGS.en.about.title).toBe('Lihome')
    expect(MENU_STRINGS.zh.file.quit).toBe('退出 立家')
    expect(MENU_STRINGS.zht.file.quit).toBe('結束 立家')
    expect(MENU_STRINGS.en.file.quit).toBe('Quit Lihome')
  })
})