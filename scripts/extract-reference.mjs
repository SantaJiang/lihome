import { readFileSync } from 'node:fs'
const [from, to] = process.argv.slice(2).map(Number)
if (!from || !to) {
  console.error('usage: node scripts/extract-reference.mjs <from> <to>')
  process.exit(1)
}
const lines = readFileSync('reference/index.html', 'utf8').split(/\r?\n/)
process.stdout.write(lines.slice(from - 1, to).join('\n') + '\n')
