import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const sums = readFileSync('reference/SHA256SUMS', 'utf8').trim().split(/\s+/)
const expected = sums[0]
const actual = createHash('sha256').update(readFileSync('reference/index.html')).digest('hex')
if (actual !== expected){
  console.error(`reference/index.html hash mismatch\n expected ${expected}\n actual   ${actual}`)
  process.exit(1)
}
console.log(`reference/index.html OK (${actual})`)
