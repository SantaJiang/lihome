import { app } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { GamepadAxis, GamepadSettings, Lang, ToolUse } from '../shared/types'

interface Settings {
  language: Lang
  toolUse: ToolUse
  gamepad: GamepadSettings
  lastProjectId: string | null
  migratedLocalStorage: boolean
}

const DEFAULTS: Settings = {
  language: 'zh', toolUse: 'once', gamepad: { invertY: false, invertZ: false },
  lastProjectId: null, migratedLocalStorage: false
}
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

export function getLastProjectId(): string | null {
  return readSettings().lastProjectId ?? null
}

export function getToolUse(): ToolUse {
  return readSettings().toolUse === 'repeat' ? 'repeat' : 'once'
}

export function setToolUse(toolUse: ToolUse){
  cached = { ...readSettings(), toolUse }
  try { writeFileSync(file(), JSON.stringify(cached, null, 2), 'utf8') } catch {}
}

export function getGamepadSettings(): GamepadSettings {
  const gamepad = readSettings().gamepad
  return { invertY: gamepad?.invertY === true, invertZ: gamepad?.invertZ === true }
}

export function setGamepadAxis(axis: GamepadAxis, inverted: boolean){
  cached = { ...readSettings(), gamepad: { ...getGamepadSettings(), [axis]: inverted } }
  try { writeFileSync(file(), JSON.stringify(cached, null, 2), 'utf8') } catch {}
}

export function setLastProjectId(id: string | null){
  cached = { ...readSettings(), lastProjectId: id }
  try { writeFileSync(file(), JSON.stringify(cached, null, 2), 'utf8') } catch {}
}

export function getMigratedLocalStorage(): boolean {
  return !!readSettings().migratedLocalStorage
}

export function setMigratedLocalStorage(v: boolean){
  cached = { ...readSettings(), migratedLocalStorage: v }
  try { writeFileSync(file(), JSON.stringify(cached, null, 2), 'utf8') } catch {}
}

export function getVersion(): string {
  return app.getVersion()
}
