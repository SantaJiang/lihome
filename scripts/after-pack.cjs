/* eslint-disable @typescript-eslint/no-require-imports */
// 1. Ship the license / third-party notice files with every packaged build.
//    electron-builder's `files` list only contains the compiled app, so these
//    have to be copied into the resources directory explicitly.
// 2. Localize the macOS bundle name so the menu bar / Dock label follows the
//    *system* language: 立家 for Chinese, Lihome for English. macOS reads these
//    strings from the bundle at launch, so they cannot follow the in-app switch.
const { copyFileSync, existsSync, mkdirSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')
const { buildMacGamepad } = require('./build-mac-gamepad.cjs')

const LICENSE_COPIES = [
  ['LICENSE', 'LICENSE'],
  ['THIRD_PARTY_NOTICES.md', 'THIRD_PARTY_NOTICES.md'],
  ['node_modules/electron/dist/LICENSE', 'LICENSE.electron.txt'],
  ['node_modules/electron/dist/LICENSES.chromium.html', 'LICENSES.chromium.html']
]

const NAMES = {
  en: 'CFBundleName = "Lihome";\nCFBundleDisplayName = "Lihome";\n',
  'zh-Hans': 'CFBundleName = "立家";\nCFBundleDisplayName = "立家";\n',
  'zh-Hant': 'CFBundleName = "立家";\nCFBundleDisplayName = "立家";\n'
}

module.exports = async function afterPack(context) {
  const resources = context.packager.getResourcesDir(context.appOutDir)
  mkdirSync(resources, { recursive: true })

  for (const [from, to] of LICENSE_COPIES) {
    const source = join(context.packager.projectDir, from)
    if (!existsSync(source)) {
      // A custom Electron distribution may not ship its own license files.
      if (from.startsWith('node_modules/electron/')) continue
      throw new Error(`afterPack: missing required license file: ${from}`)
    }
    copyFileSync(source, join(resources, to))
  }

  if (context.electronPlatformName !== 'darwin') return
  const { Arch } = require('electron-builder')
  buildMacGamepad(resources, Arch[context.arch])
  for (const [locale, body] of Object.entries(NAMES)) {
    const dir = join(resources, `${locale}.lproj`)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'InfoPlist.strings'), body, 'utf8')
  }
}
