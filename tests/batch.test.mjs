import test from 'node:test'
import assert from 'node:assert/strict'
import {
  checkBatch,
  exportCsv,
  getPage,
  importText,
  MAX_CHARS,
  MAX_ROWS,
} from '../src/domain/batch.ts'

test('blank and mixed line endings retain original positions and duplicates', () => {
  assert.equal(checkBatch(' \t\r\n\n ').all.length, 0)
  const batch = checkBatch('aaa-0001\r\n\r\n AAA-0001 \rbad\nU62013MH2023PTC411571\n')
  assert.deepEqual(
    batch.valid.map((x) => x.line),
    [1, 3, 5],
  )
  assert.deepEqual(
    batch.invalid.map((x) => x.line),
    [4],
  )
  assert.deepEqual(
    batch.all.map((x) => x.line),
    [1, 3, 4, 5],
  )
})

test('pages maintain order and filters span the entire batch', () => {
  const batch = checkBatch('ABC-1234\nbad\n'.repeat(26))
  assert.equal(getPage(batch, 'all', 3).rows.length, 2)
  assert.equal(getPage(batch, 'invalid', 2).rows[0].line, 52)
  assert.equal(getPage(batch, 'valid', 2).rows[0].line, 51)
})

test('export escapes quotes, formulas, multiline attempts and preserves zeroes', async () => {
  const rows = checkBatch('=1+1\n+1\n-2\n@SUM(1)\n"quoted"\nL17110MH1973PLC019786\nAAA-1234').all
  const csv = await exportCsv(rows).text()
  for (const val of ['=1+1', '+1', '-2', '@SUM(1)']) assert.ok(csv.includes('"' + "'" + val + '"'))
  assert.ok(csv.includes('"""quoted"""'))
  assert.ok(csv.includes('"019786"'))
  assert.ok(csv.includes('"Not encoded"'))
  assert.equal(csv.trimEnd().split('\r\n').length, 8)
})

test('single-column CSV and plain text imports', () => {
  assert.equal(
    importText('\uFEFF"CIN/LLPIN"\r\n"AAA-1234"\n\nABC-0001', true),
    'AAA-1234\nABC-0001',
  )
  assert.equal(importText('CIN\nAAA-1234', false), 'CIN\nAAA-1234')
  assert.throws(() => importText('"ABC-1234","ABC-3333"', true), /single-column/)
  assert.throws(() => importText('a\0b', false), /UTF-8/)
})

test('oversized and extreme batches have explicit boundaries', () => {
  assert.throws(() => checkBatch('z'.repeat(MAX_CHARS + 1)), RangeError)
  assert.throws(() => checkBatch('a\n'.repeat(MAX_ROWS + 1)), RangeError)
  const long = checkBatch('z'.repeat(MAX_CHARS))
  assert.equal(long.invalid.length, 1)
  assert.match(long.invalid[0].errors[0], /3000000/)
})
