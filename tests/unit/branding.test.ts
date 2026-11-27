import { readFileSync } from 'node:fs'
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

  it('ships the full MIT text in every language', () => {
    for (const lang of ['zh', 'zht', 'en'] as const){
      expect(MENU_STRINGS[lang].about.licenseDetail).toContain('Permission is hereby granted')
      expect(MENU_STRINGS[lang].about.licenseDetail).toContain('Copyright (c) 2026 wuyi')
    }
  })

  it('has an Open Source Licenses menu entry in every language', () => {
    expect(MENU_STRINGS.zh.help.licenses).toBe('开源许可')
    expect(MENU_STRINGS.zht.help.licenses).toBe('開源授權')
    expect(MENU_STRINGS.en.help.licenses).toBe('Open Source Licenses')
  })

  it('lists every bundled third-party component in the notices', () => {
    const notices = readFileSync('THIRD_PARTY_NOTICES.md', 'utf8')
    for (const marker of ['floorplan-3d', 'three.js', 'Electron', 'Chromium', 'electron-log']){
      expect(notices).toContain(marker)
    }
  })
})