import { copyFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const out = process.argv[2] ?? 'out/web'
mkdirSync(out, { recursive: true })
for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md']){
  copyFileSync(file, join(out, file))
}
console.log(`license files copied to ${out}`)