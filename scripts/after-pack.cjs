/* eslint-disable @typescript-eslint/no-require-imports */
// Localize the macOS bundle name so the menu bar / Dock label follows the
// *system* language: 立家 for Chinese, Lihome for English. macOS reads these
// strings from the bundle at launch, so they cannot follow the in-app switch.
const { mkdirSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

const NAMES = {
  en: 'CFBundleName = "Lihome";\nCFBundleDisplayName = "Lihome";\n',
  'zh-Hans': 'CFBundleName = "立家";\nCFBundleDisplayName = "立家";\n',
  'zh-Hant': 'CFBundleName = "立家";\nCFBundleDisplayName = "立家";\n'
}

module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return
  const resources = join(
    context.appOutDir,
    `${context.packager.appInfo.productFilename}.app`,
    'Contents',
    'Resources'
  )
  for (const [locale, body] of Object.entries(NAMES)) {
    const dir = join(resources, `${locale}.lproj`)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'InfoPlist.strings'), body, 'utf8')
  }
}