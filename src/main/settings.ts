import { app } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Lang } from '../shared/types'

interface Settings {
  language: Lang
}

const DEFAULTS: Settings = { language: 'zh' }
let cached: Settings | null = null

const file = () => join(app.getPath('userData'), 'settings.json')

export function readSettings(): Settings {
  if (cached) return cached
  try {
    const raw = JSON.parse(readFileSync(file(), 'utf8'))
    cached = { ...DEFAULTS, ...raw }
  } catch {
    cached = { ...DEFAULTS }
  }
  return cached as Settings
}

export function getLanguage(): Lang {
  const lang = readSettings().language
  return lang === 'en' || lang === 'zht' || lang === 'zh' ? lang : 'zh'
}

export function setLanguage(lang: Lang){
  cached = { ...readSettings(), language: lang }
  try { writeFileSync(file(), JSON.stringify(cached, null, 2), 'utf8') } catch {}
}

export function getVersion(): string {
  return app.getVersion()
}