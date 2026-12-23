import { checkLine, indiaYear, type Result } from './identifiers.ts'

export const MAX_CHARS = 3_000_000
export const MAX_ROWS = 100_000
export const PAGE_SIZE = 25
export const sizeError =
  'This batch is too large. Use up to 100,000 identifiers and 3 million characters per batch.'
export type Filter = 'all' | 'valid' | 'invalid'
export type Batch = Record<Filter, Result[]>

export function checkBatch(text: string, currentYear = indiaYear()): Batch {
  if (text.length > MAX_CHARS) throw new RangeError(sizeError)
  const batch: Batch = { all: [], valid: [], invalid: [] }
  let line = 0
  // Iterate rather than splitting millions of empty lines into an array.
  for (const match of text.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/g)) {
    line++
    const value = match[0].trim()
    if (!value) continue
    if (batch.all.length >= MAX_ROWS) throw new RangeError(sizeError)
    const row = checkLine(value, line, currentYear)
    batch.all.push(row)
    batch[row.errors.length ? 'invalid' : 'valid'].push(row)
  }
  return batch
}

export function getPage(batch: Batch, filter: Filter, page: number) {
  const offset = (page - 1) * PAGE_SIZE
  return {
    total: batch.all.length,
    valid: batch.valid.length,
    invalid: batch.invalid.length,
    filter,
    page,
    rows: batch[filter].slice(offset, offset + PAGE_SIZE),
  }
}
export type Page = ReturnType<typeof getPage>

function csvCell(value: string | number = '') {
  const text = String(value)
  // Quoting alone doesn't stop spreadsheet formulas in invalid identifiers.
  const safe = /^[\s\p{C}]*[=+@\-\uFF1D\uFF0B\uFF0D\uFF20]/u.test(text) ? "'" + text : text
  return '"' + safe.replaceAll('"', '""') + '"'
}

export function exportCsv(results: Result[]): Blob {
  const chunks = [
    '\uFEFFLine,Identifier,Format,Entity,Listing,State,Incorporation year,Type,Industry code,Registration number,Issues\r\n',
  ]
  let chunk = ''
  for (const row of results) {
    const valid = !row.errors.length
    const llp = row.kind === 'LLPIN'
    const entity = llp ? 'LLP' : row.kind === 'CIN' ? 'Company' : ''
    const unavailable = valid && llp ? 'Not encoded' : ''
    chunk +=
      [
        row.line,
        row.id,
        valid ? 'Valid' : 'Invalid',
        entity,
        row.listing ?? (valid && llp ? 'Not applicable' : ''),
        row.state ?? unavailable,
        row.year ?? unavailable,
        row.companyType ?? (valid && llp ? 'Limited liability partnership' : ''),
        row.industry,
        row.registration,
        row.errors.join(' '),
      ]
        .map(csvCell)
        .join(',') + '\r\n'
    if (chunk.length > 65536) {
      chunks.push(chunk)
      chunk = ''
    }
  }
  return new Blob([...chunks, chunk], { type: 'text/csv;charset=utf-8' })
}

export function importText(text: string, csv: boolean): string {
  if (text.length > MAX_CHARS) throw new RangeError(sizeError)
  if (/[\0\uFFFD]/.test(text)) throw new Error('Choose a UTF-8 text file or single-column CSV.')
  if (!csv) return text
  let first = true
  const lines: string[] = []
  for (const match of text.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/g)) {
    const cell = match[0].trim()
    if (!cell) continue
    if (!/^(?:"(?:[^"]|"")*"|[^",;|\t]*)$/.test(cell)) {
      throw new Error('Choose a single-column CSV with one identifier per row.')
    }
    const value = cell.startsWith('"') ? cell.slice(1, -1).replaceAll('""', '"') : cell
    if (first && /^(cin|llpin|cin\s*\/\s*llpin|identifiers?)$/i.test(value)) {
      first = false
      continue
    }
    first = false
    lines.push(value)
    if (lines.length > MAX_ROWS) throw new RangeError(sizeError)
  }
  return lines.join('\n')
}
