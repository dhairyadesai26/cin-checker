import test from 'node:test'
import assert from 'node:assert/strict'
import { createDraft, readDraft, SECTION_LINES, sectionAt, sectionForLine, updateSection } from '../src/domain/editor.ts'
import { checkBatch, decodeFile, MAX_CHARS, MAX_ROWS } from '../src/domain/batch.ts'

test('decode UTF-8 bytes strictly, including BOMs and truncated sequences', () => {
  const good = new TextEncoder().encode('\uFEFFAAA-1234\nABC-1234').buffer
  assert.equal(decodeFile(good), 'AAA-1234\nABC-1234')
  for (const bytes of [[0xff, 0xfe, 0x00], [0xfe, 0xff], [0xc0, 0x80], [0xe2, 0x82]])
    assert.throws(() => decodeFile(Uint8Array.from(bytes).buffer), /UTF-8/)
})

test('every section boundary preserves text, blanks and line numbers', () => {
  for (const length of [1, 499, 500, 501, 999, 1000, 1001, 10000]) {
    const original = Array.from({ length }, (_, n) => n % 4 === 0 ? '' : 'A' + n)
    const draft = createDraft(original.join('\r\n'))
    const text = original.join('\n')
    assert.equal(readDraft(draft), text)
    assert.equal(draft.length, text.length)
    assert.equal(draft.lines, length)
    assert.equal(draft.entries, original.filter(Boolean).length)
    assert.equal(draft.parts.length, Math.ceil(length / SECTION_LINES))
    for (const line of [1, Math.min(500, length), Math.min(501, length), length]) {
      const selected = sectionForLine(draft, line)
      assert.equal(selected.current.value.split('\n')[line - selected.first], original[line - 1])
    }
  }
})

test('editing a section changes offsets but preserves all unedited sections', () => {
  const draft = createDraft('AAA-1234\n'.repeat(1000) + 'bad')
  const middle = sectionAt(draft, 1)
  const changed = updateSection(middle, '\nABC-1234\n')
  assert.equal(changed.lines, 504)
  assert.equal(changed.entries, 502)
  assert.equal(sectionForLine(changed, 504).current.value, 'bad')
  assert.equal(sectionAt(changed, 100).first, 504)
  assert.equal(sectionAt(changed, -1).first, 1)
  assert.equal(checkBatch(readDraft(changed)).invalid[0].line, 504)
  assert.equal(draft.entries, 1001)
})

test('the largest input remains complete while the editor shows a bounded number of lines', () => {
  const input = ('L17110MH1973PLC019786' + ' '.repeat(8) + '\n').repeat(MAX_ROWS)
  assert.equal(input.length, MAX_CHARS)
  const draft = createDraft(input)
  assert.equal(draft.entries, MAX_ROWS)
  assert.ok(draft.parts.every(part => part.lines <= SECTION_LINES))
  assert.equal(readDraft(draft), input)
  assert.equal(sectionForLine(draft, MAX_ROWS).current.entries, SECTION_LINES)
})
