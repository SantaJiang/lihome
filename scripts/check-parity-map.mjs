import { existsSync, readFileSync } from 'node:fs'

const map = JSON.parse(readFileSync('docs/parity-map.json', 'utf8'))
const ranges = [...map.ranges].sort((a, b) => a.start - b.start)
let expected = 1
const problems = []
for (const range of ranges){
  if (range.start !== expected) problems.push(`range ${range.start}-${range.end}: expected start ${expected}`)
  if (range.end < range.start) problems.push(`range ${range.start}-${range.end}: invalid`)
  if (!existsSync(range.target)) problems.push(`range ${range.start}-${range.end}: missing target ${range.target}`)
  expected = range.end + 1
}
if (expected !== map.sourceLines + 1) problems.push(`coverage ends at ${expected - 1}, expected ${map.sourceLines}`)
if (problems.length){
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`parity map covers lines 1-${map.sourceLines} with ${ranges.length} contiguous ranges`)
