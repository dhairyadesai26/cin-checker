import test from 'node:test'
import assert from 'node:assert/strict'
import { checkLine, companyTypes, indiaYear, regions } from '../src/domain/identifiers.ts'

test('the brief’s CIN decodes without losing leading zeros', () => {
  assert.deepEqual(checkLine('L17110MH1973PLC019786'), {
    kind: 'CIN',
    id: 'L17110MH1973PLC019786',
    errors: [],
    line: 1,
    listing: 'Listed',
    state: 'Maharashtra',
    year: '1973',
    companyType: 'Public limited',
    industry: '17110',
    registration: '019786',
  })
})

test('LLPIN is a serial, no inferred company fields', () => {
  assert.deepEqual(checkLine('  aaa-1234\t'), {
    kind: 'LLPIN',
    id: 'AAA-1234',
    line: 1,
    errors: [],
  })
  for (const id of ['LAA-0001', 'UAA-1234', 'ZZZ-9999']) assert.deepEqual(checkLine(id).errors, [])
})

test('mixed case, surrounding whitespace and leading zeroes', () => {
  const row = checkLine('  u01100rj2022ptc083426 ')
  assert.equal(row.listing, 'Unlisted')
  assert.equal(row.industry, '01100')
  assert.equal(row.registration, '083426')
  assert.equal(row.state, 'Rajasthan')
  assert.equal(row.companyType, 'Private limited')
})

test('legacy, alternative ROC codes and non-standard categories', () => {
  for (const [id, state, type] of [
    ['U29299PN2022PTC210461', 'Maharashtra', 'Private limited'],
    ['U46419OD2025PTC049665', 'Odisha', 'Private limited'],
    ['U85499TS2025PTC194671', 'Telangana', 'Private limited'],
    ['U65999GJ2019PLN110108', 'Gujarat', 'Nidhi company'],
    ['U72900GJ2019OPC110230', 'Gujarat', 'One person company'],
    ['U52100LH2020PTC011254', 'Ladakh', 'Private limited'],
    ['U64990GJ2024GOI154335', 'Gujarat', 'Central government company'],
    ['L17120MH1879PLC000037', 'Maharashtra', 'Public limited'],
    ['L74999TZ1984PLC001456', 'Tamil Nadu', 'Public limited'],
  ]) {
    const result = checkLine(id, 1, 2026)
    assert.deepEqual(result.errors, [], id)
    assert.equal(result.state, state)
    assert.equal(result.companyType, type)
  }
  for (const [a, b] of [
    ['UT', 'UR'],
    ['OR', 'OD'],
    ['TG', 'TS'],
    ['PN', 'MH'],
  ]) {
    assert.ok(regions.has(a))
    assert.equal(regions.get(a), regions.get(b))
  }
})

test('regional offices share their state with the primary ROC', () => {
  for (const [regional, primary] of Object.entries({
    DC: 'DL',
    ME: 'MH',
    MR: 'MH',
    PN: 'MH',
    TZ: 'TN',
    UW: 'UP',
    WR: 'WB',
  })) {
    const row = checkLine('U12345' + regional + '2026PTC000001', 1, 2026)
    assert.deepEqual(row.errors, [])
    assert.equal(row.state, regions.get(primary))
  }
})

test('every documented type can be decoded', () => {
  for (const [code, label] of companyTypes) {
    assert.equal(checkLine('U12345KA2020' + code + '000001').companyType, label)
  }
})

test('current year rolls over in India and supported endpoints are inclusive', () => {
  assert.equal(indiaYear(new Date('2026-12-31T18:29:59Z')), 2026)
  assert.equal(indiaYear(new Date('2026-12-31T18:30:00Z')), 2027)
  for (const year of [1850, 2026])
    assert.deepEqual(checkLine(`U12345KA${year}PTC000001`, 1, 2026).errors, [])
})

test('all six problems are identified together, invalid fields are not reported as facts', () => {
  const row = checkLine('X1Z110ZZ3030YYY01978Z', 7, 2026)
  assert.equal(row.errors.length, 6)
  assert.equal(row.line, 7)
  assert.equal(row.state, undefined)
  assert.equal(row.listing, undefined)
})

for (const [value, expected] of [
  ['Z17110MH1973PLC019786', /position 1/i],
  ['L17I10MH1973PLC019786', /industry/i],
  ['L17110M11973PLC019786', /state code/i],
  ['L17110ZZ1973PLC019786', /unknown state/i],
  ['L17110MH19A3PLC019786', /year/i],
  ['L17110MH1849PLC019786', /range/],
  ['L17110MH2027PLC019786', /range/],
  ['L17110MH1973P2C019786', /company type/i],
  ['L17110MH1973XYZ019786', /unknown company/i],
  ['L17110MH1973PLC01978B', /registration/i],
  ['L17110MH1973PLC01978', /1 missing/],
  ['L17110MH1973PLC0197868', /1 extra/],
  ['AAA1234', /missing hyphen/i],
  ['AA-1234', /3 letters/],
  ['1AA-1234', /3 letters/],
  ['ABC-12A4', /4 digits/],
  ['AAA--1234', /exactly one/],
  ['AAA–1234', /position 4/],
  ['AAA-１２３４', /position 5/],
  ['Aß-1234', /position 2/],
  ['AAA-1234 BBB-1234', /new line/],
  ['L17110MH1973PLC019786 BBB-1234', /new line/],
  ['L17110MH1973 PLC019786', /space at position 13/],
  ['AAA-1234,BBB-1234', /new line/],
  ['L17110MH 1973PLC019786', /space at position 9/],
  ['?', /unrecognized/i],
  [' ', /enter/i],
])
  test(`diagnoses ${JSON.stringify(value)}`, () => {
    assert.match(checkLine(value, 1, 2026).errors.join(' '), expected)
  })
