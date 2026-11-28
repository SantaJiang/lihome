/* eslint-disable @typescript-eslint/no-require-imports */
const { execFileSync } = require('node:child_process')
const { mkdirSync } = require('node:fs')
const { join, resolve } = require('node:path')

const root = resolve(__dirname, '..')

function buildMacGamepad(output, arch) {
  const target = { arm64: 'arm64', x64: 'x86_64' }[arch]
  if (!target) throw new Error(`Unsupported macOS gamepad helper architecture: ${arch}`)
  mkdirSync(output, { recursive: true })
  execFileSync('xcrun', [
    'swiftc', '-O', '-target', `${target}-apple-macos11.0`,
    join(root, 'src/native/macos/walk-gamepad.swift'), '-o', join(output, 'lihome-walk-gamepad')
  ], { stdio: 'inherit' })
}

if (require.main === module && process.platform === 'darwin') {
  buildMacGamepad(join(root, 'out/native'), process.arch)
}

module.exports = { buildMacGamepad }
