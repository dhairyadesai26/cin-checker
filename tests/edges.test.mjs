import test from 'node:test'
import assert from 'node:assert/strict'
import { checkLine, companyTypes, regions } from '../src/domain/identifiers.ts'
import { checkBatch, exportCsv, getPage, importText, MAX_CHARS, MAX_ROWS } from '../src/domain/batch.ts'
import { sample } from '../src/examples.ts'

const cin = 'L17110MH1973PLC019786'
const llpin = 'AAA-1234'
const check = (value) => checkLine(value, 17, 2026)

test('every supported region and company type works with both listing flags', () => {
  for (const [region, state] of regions) {
    for (const [code, type] of companyTypes) {
      for (const prefix of ['L', 'U']) {
        const id = prefix + '01100' + region + '2025' + code + '000123'
        const row = check(id.toLowerCase())
        assert.deepEqual(row, {
          id, line: 17, kind: 'CIN', errors: [], state, companyType: type,
          listing: prefix === 'L' ? 'Listed' : 'Unlisted',
          year: '2025', industry: '01100', registration: '000123',
        })
      }
    }
  }
})

test('all unsupported alphabetic region and type codes fail explicitly', () => {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  for (const a of letters) {
    for (const b of letters) {
      const pair = a + b
      if (!regions.has(pair)) assert.match(check('L17110' + pair + '1973PLC019786').errors[0], /unknown state/i)
      for (const c of letters) {
        const type = pair + c
        if (!companyTypes.has(type)) assert.match(check('L17110MH1973' + type + '019786').errors[0], /unknown company type/i)
      }
    }
  }
})

test('every single-position ASCII substitution agrees with the field grammar', () => {
  for (const id of [cin, llpin]) {
    for (let i = 0; i < id.length; i++) {
      for (let n = 32; n <= 126; n++) {
        const input = id.slice(0, i) + String.fromCharCode(n) + id.slice(i + 1)
        const value = input.toUpperCase()
        const expected = /^[A-Z]{3}-[0-9]{4}$/.test(value) ||
          (/^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/.test(value) &&
          regions.has(value.slice(6, 8)) && companyTypes.has(value.slice(12, 15)) &&
          +value.slice(8, 12) >= 1850 && +value.slice(8, 12) <= 2026)
        const row = check(input)
        assert.equal(row.errors.length === 0, expected, input)
        if (!expected) {
          assert.equal(row.id, input.trim())
          for (const key of ['state', 'listing', 'companyType', 'year', 'registration', 'industry'])
            assert.equal(row[key], undefined, input)
        }
      }
    }
  }
})

test('deletions, insertions and non-ASCII lookalikes cannot silently change an identifier', () => {
  for (const id of [cin, llpin]) {
    for (let i = 0; i < id.length; i++) {
      for (const replacement of ['', 'XX', '\u200b', '\u202e', '\0', 'ß', 'ſ', '１', '०', 'А', '🙂']) {
        const value = id.slice(0, i) + replacement + id.slice(i + 1)
        assert.ok(check(value).errors.length > 0, value)
      }
    }
  }
})

test('numeric extremes are structural checks and LLPINs have no inferred fields', () => {
  for (const id of ['AAA-0000', 'ZZZ-9999', 'lup-0001', 'UAA-0009'])
    assert.deepEqual(check(id), { id: id.toUpperCase(), line: 17, kind: 'LLPIN', errors: [] })
  for (const id of ['U00000DL1850PTC000000', 'L99999MH2026PLC999999'])
    assert.deepEqual(check(id).errors, [])
  for (const year of ['0000', '1849', '2027', '9999'])
    assert.match(check('U17110MH' + year + 'PTC010000').errors[0], /1850.*2026/)
})

test('a short LLPIN with two malformed fields reports both corrections', () => {
  const result = check('12-XX')
  assert.equal(result.kind, 'LLPIN')
  assert.equal(result.errors.length, 2)
  assert.match(result.errors[0], /3 letters/)
  assert.match(result.errors[1], /4 digits/)
  assert.match(check('ABC–1234').errors[0], /Unsupported character at position 4/)
})

for (const [value, problem] of [
  ['AAA,1234', /hyphen.*position 4/i],
  ['AAA_1234', /hyphen.*position 4/i],
  ['AAA 1234', /hyphen.*position 4/i],
  ['AAA-1234,', /position 9/],
  ['L17110MH1973PL;019786', /position 15/],
  ['L17110MH1973PLC019786AAA-1234', /new line/],
  ['AAA-1234AAA-1234', /new line/],
  ['U62013MH2023PTC411571\tAAA-1234', /new line/],
  ['AAA-1234;wrong', /new line/],
  ['AAA-1O34', /4 digits/],
  ['AA1-1234', /3 letters/],
  ['AAA-12345', /4 digits/],
  ['AAA–1234', /position 4/],
  ['ABC-１２３４', /position 5/],
  ['L17110MH19\u200B73PLC019786', /position 11/],
]) test('actionable error for ' + JSON.stringify(value), () => assert.match(check(value).errors.join(' '), problem))

test('landing examples and worker checks give the same fields, errors and order', () => {
  const inputs = [...sample.split('\n'), '  aaa-1234  ', ' ', 'x', '\t', 'z'.repeat(900), cin, cin]
  const rows = checkBatch(inputs.join('\r\n'), 2026).all
  assert.deepEqual(rows, inputs.flatMap((input, i) => input.trim() ? [checkLine(input, i + 1, 2026)] : []))
})

test('UTF-8 BOM, padded header, quoted blanks, escapes and mixed CSV line endings', () => {
  const csv = '\uFEFF""\r\n"  cin / llpin "\r"   "\n"AAA-1234"\n"not ""quoted"""\n"one,two"\n'
  assert.equal(importText(csv, true), 'AAA-1234\nnot "quoted"\none,two')
  assert.equal(importText('""\n'.repeat(MAX_ROWS + 1) + llpin, true), llpin)
  for (const header of ['CIN', 'llpin', 'CIN/LLPIN', 'identifier', 'identifiers'])
    assert.equal(importText(header + '\n' + header + '\n' + llpin, true), header + '\n' + llpin)
})

test('invalid CSV reports the physical row and rejects the entire file', () => {
  for (const invalid of ['"unfinished', 'abc"', '"bad"tail', 'a,b', 'a;b', 'a\tb', 'a|b', '"a","b"', '"a\nb"'])
    assert.throws(() => importText('Identifier\r\n\r\nAAA-1234\r' + invalid, true), /row 4.*single-column/i)
  for (const invalid of ['x\0x', '\uFFFD']) {
    for (const csv of [false, true]) assert.throws(() => importText(invalid, csv), /UTF-8/)
  }
})

test('both imports enforce the non-empty row cap and the character cap', () => {
  for (const csv of [true, false]) {
    const text = ('\n' + llpin + '\n').repeat(MAX_ROWS)
    assert.equal(importText(text, csv).trim().split(/\n+/).length, MAX_ROWS)
    assert.throws(() => importText(text + llpin, csv), RangeError)
    assert.throws(() => importText('x'.repeat(MAX_CHARS + 1), csv), RangeError)
  }
  assert.equal(importText('"' + 'x'.repeat(MAX_CHARS - 2) + '"', true).length, MAX_CHARS - 2)
})

test('page numbers and filters cannot select stale or unrelated rows', () => {
  const batch = checkBatch((llpin + '\n').repeat(26))
  for (const page of [0, -1, 1.5, 3, NaN, Infinity])
    assert.throws(() => getPage(batch, 'all', page), RangeError)
  for (const invalid of ['constructor', 'unknown', '__proto__'])
    assert.throws(() => getPage(batch, invalid, 1), RangeError)
  assert.deepEqual(getPage(batch, 'invalid', 1).rows, [])
  assert.equal(getPage(batch, 'valid', 2).rows[0].line, 26)
})

test('spreadsheet formula prefixes are neutralised including invisible and full-width forms', async () => {
  const cells = ['=1+2', '-3', '+4', '@SUM(1)', '\u200B=1', '＝1', '＋2', '－3', '＠x', '="hello, world"']
  const csv = await exportCsv(checkBatch(cells.join('\n')).invalid).text()
  for (const cell of cells) assert.ok(csv.includes('"\'' + cell.replaceAll('"', '""') + '"'), cell)
  assert.equal(csv.trimEnd().split('\r\n').length, cells.length + 1)
})
