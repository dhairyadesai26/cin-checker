import assert from 'node:assert/strict'
import { checkBatch, exportCsv, getPage, MAX_ROWS } from '../src/domain/batch.ts'

const text = 'L17110MH1973PLC019786\nAAA-1234\nU62013MH2023PTC411571\nABC1234\n'.repeat(
  MAX_ROWS / 4,
)
const start = performance.now()
const batch = checkBatch(text)
const checked = performance.now()
assert.equal(batch.all.length, MAX_ROWS)
assert.equal(batch.valid.length, 75000)
assert.equal(batch.invalid.length, 25000)
assert.equal(getPage(batch, 'all', 4000).rows.at(-1).line, MAX_ROWS)
const csv = exportCsv(batch.all)
const done = performance.now()
assert.equal((await csv.text()).split('\r\n').length, MAX_ROWS + 2)
console.log({
  rows: batch.all.length,
  validationMs: Math.round(checked - start),
  csvMs: Math.round(done - checked),
  csvBytes: csv.size,
})
