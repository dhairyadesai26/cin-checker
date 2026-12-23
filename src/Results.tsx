import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleX,
  Copy,
  Download,
  PencilLine,
} from 'lucide-react'
import { useState } from 'react'
import { PAGE_SIZE, type Filter, type Page } from './domain/batch.ts'
import type { Result } from './domain/identifiers.ts'

const number = new Intl.NumberFormat('en-IN')
const labels = { all: 'All', valid: 'Valid', invalid: 'Invalid' }

type Props = {
  data: Page
  exporting: boolean
  changePage: (filter: Filter, page: number) => void
  download: () => void
  edit: (line: number) => void
}

function IdCell({ row }: { row: Result }) {
  const [copy, setCopy] = useState<'ready' | 'copied' | 'failed'>('ready')
  async function copyId() {
    try {
      await navigator.clipboard.writeText(row.id)
      setCopy('copied')
    } catch {
      setCopy('failed')
    }
    setTimeout(() => setCopy('ready'), 1800)
  }
  return (
    <div>
      <div className="id-cell">
        <code dir="ltr">{row.id.length > 45 ? row.id.slice(0, 44) + '…' : row.id}</code>
        <button
          aria-label={`Copy identifier on line ${row.line}`}
          title="Copy identifier"
          className="icon-button"
          onClick={copyId}
        >
          {copy === 'copied' ? <Check size={16} /> : <Copy size={15} />}
        </button>
      </div>
      {copy !== 'ready' && (
        <small role="status">{copy === 'copied' ? 'Copied' : 'Select the text to copy it.'}</small>
      )}
    </div>
  )
}

function ResultRow({ row, edit }: { row: Result; edit: Props['edit'] }) {
  const invalid = row.errors.length > 0
  const llp = row.kind === 'LLPIN'
  return (
    <tr>
      <td className="line">
        <span>Line </span>
        {number.format(row.line)}
      </td>
      <td className="identifier">
        <IdCell row={row} />
      </td>
      <td className="status">
        {invalid ? (
          <span className="badge fail">
            <CircleX size={15} />
            Invalid
          </span>
        ) : (
          <span className="badge pass">
            <CircleCheck size={15} />
            Valid
          </span>
        )}
      </td>
      <td className="entity" data-field="Entity">
        {row.kind === 'Unknown' ? 'Unknown' : llp ? 'LLP' : 'Company'}
      </td>
      {invalid ? (
        <td className="problems" colSpan={4}>
          {row.errors.map((error) => (
            <div key={error}>{error}</div>
          ))}
          <button className="text-button" onClick={() => edit(row.line)}>
            <PencilLine size={14} />
            Edit line {row.line}
          </button>
        </td>
      ) : (
        <>
          <td data-field="Listing">{row.listing ?? 'N/A'}</td>
          <td data-field="State">{row.state ?? 'Not encoded'}</td>
          <td data-field="Year">{row.year ?? 'Not encoded'}</td>
          <td data-field="Type">{row.companyType ?? 'Limited liability partnership'}</td>
        </>
      )}
    </tr>
  )
}

export function Results({ data, exporting, changePage, download, edit }: Props) {
  const { total, filter, page, rows } = data
  const count = filter === 'all' ? total : data[filter]
  const pages = Math.ceil(count / PAGE_SIZE)
  const first = (page - 1) * PAGE_SIZE + 1
  return (
    <section className="panel results" aria-labelledby="results-title">
      <div className="section-heading">
        <h2 id="results-title">Results</h2>
        <button className="secondary" onClick={download} disabled={exporting}>
          <Download size={17} />
          {exporting ? 'Preparing…' : 'Export CSV'}
        </button>
      </div>
      <div className="filters" role="group" aria-label="Filter results">
        {(['all', 'valid', 'invalid'] as const).map((k) => (
          <button
            key={k}
            aria-pressed={filter === k}
            disabled={k !== 'all' && !data[k]}
            onClick={() => changePage(k, 1)}
          >
            {labels[k]} <b>{number.format(k === 'all' ? total : data[k])}</b>
          </button>
        ))}
      </div>
      <table aria-label="Identifier checks">
        <thead>
          <tr>
            {['Line', 'Identifier', 'Format', 'Entity', 'Listing', 'State', 'Year', 'Type'].map(
              (t) => (
                <th scope="col" key={t}>
                  {t}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <ResultRow row={row} key={row.line} edit={edit} />
          ))}
        </tbody>
      </table>
      {pages > 1 && (
        <nav className="pagination" aria-label="Results pages">
          <span>
            {number.format(first)}–{number.format(first + rows.length - 1)} of{' '}
            {number.format(count)}
          </span>
          <div>
            <button
              className="icon-button"
              aria-label="Previous page"
              disabled={page === 1}
              onClick={() => changePage(filter, page - 1)}
            >
              <ChevronLeft size={20} />
            </button>
            <label>
              Page{' '}
              <input
                type="number"
                min={1}
                max={pages}
                key={filter + page}
                defaultValue={page}
                onBlur={(e) => {
                  const n = e.target.valueAsNumber
                  if (Number.isInteger(n) && n > 0 && n <= pages && n !== page)
                    changePage(filter, n)
                  else e.target.value = String(page)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                }}
              />{' '}
              of {number.format(pages)}
            </label>
            <button
              className="icon-button"
              aria-label="Next page"
              disabled={page === pages}
              onClick={() => changePage(filter, page + 1)}
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </nav>
      )}
      <p className="note">
        “Valid” means the format passed. Check MCA records to confirm registration. LLPINs do not
        encode state or year. CSV exports include all pages of the selected filter.
      </p>
    </section>
  )
}
