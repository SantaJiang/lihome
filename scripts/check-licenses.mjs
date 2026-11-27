import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'

const REQUIRED = ['LICENSE', 'THIRD_PARTY_NOTICES.md']
const PACKAGED = [...REQUIRED, 'LICENSE.electron.txt', 'LICENSES.chromium.html']
const MARKERS = ['floorplan-3d', 'three.js', 'Electron', 'Chromium', 'electron-log']

function fail(message){
  console.error(`license check failed: ${message}`)
  process.exit(1)
}

function findNotices(dir, depth = 0){
  if (depth > 6) return null
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return null
  }
  for (const entry of entries){
    if (entry.isFile() && entry.name === 'THIRD_PARTY_NOTICES.md') return join(dir, entry.name)
  }
  for (const entry of entries){
    if (!entry.isDirectory() || entry.name === 'node_modules' || entry.name === '.git') continue
    const found = findNotices(join(dir, entry.name), depth + 1)
    if (found) return found
  }
  return null
}

function verifyNotices(file){
  const text = readFileSync(file, 'utf8')
  for (const marker of MARKERS){
    if (!text.includes(marker)) fail(`${file} does not mention ${marker}`)
  }
}

const args = process.argv.slice(2)
const packagedIndex = args.indexOf('--packaged')

if (packagedIndex !== -1){
  const target = args[packagedIndex + 1]
  let dir = target
  if (!dir){
    const notices = findNotices('release')
    if (!notices) fail('no THIRD_PARTY_NOTICES.md found under release/')
    dir = dirname(notices)
  }
  for (const file of PACKAGED){
    if (!existsSync(join(dir, file))) fail(`${file} missing in ${dir}`)
  }
  verifyNotices(join(dir, 'THIRD_PARTY_NOTICES.md'))
  console.log(`packaged license files OK in ${dir}`)
} else {
  for (const file of REQUIRED){
    if (!existsSync(file)) fail(`${file} missing`)
  }
  verifyNotices('THIRD_PARTY_NOTICES.md')
  if (!readFileSync('LICENSE', 'utf8').includes('Permission is hereby granted')){
    fail('LICENSE does not contain the MIT permission text')
  }
  console.log('license files OK')
}