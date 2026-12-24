import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  FileInput,
  FileText,
  LockKeyhole,
  ScanLine,
  Trash2,
  Upload,
} from 'lucide-react'
import { Breakdown } from './Guide.tsx'
import { Results } from './Results.tsx'
import {
  decodeFile, exceedsLimit, ImportError, importText, MAX_CHARS, MAX_ROWS, sizeError,
} from './domain/batch.ts'
import {
  createDraft, readDraft, SECTION_LINES, sectionAt, sectionForLine, updateSection, type Draft,
} from './domain/editor.ts'
import { useBatch } from './useBatch.ts'
import './style.css'
import { Site } from './Site.tsx'
import { sample } from './examples.ts'

async function readFile(file: File) {
  let timer: number | undefined
  try {
    return await Promise.race([
      file.arrayBuffer(),
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => {
          reject(new ImportError('Reading the file timed out. Try again with a local copy.'))
        }, 30_000)
      }),
    ])
  } finally {
    window.clearTimeout(timer)
  }
}

function App() {
  const editor = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const gutter = useRef<HTMLDivElement>(null)
  const { data, pending, failure, reset, run } = useBatch()
  const checking = pending === 'check'
  const output = useRef<HTMLDivElement>(null)
  const revision = useRef(0)
  const [draft, setDraft] = useState(() => createDraft(''))
  const count = draft.entries
  const [error, setError] = useState('')
  const [loadingFile, setLoadingFile] = useState(false)
  const [dragging, setDragging] = useState(false)

  function syncGutter(first = draft.first) {
    const input = editor.current!
    const numbers = gutter.current!
    const lineHeight = parseFloat(getComputedStyle(input).lineHeight)
    const start = first - 1 + Math.floor(input.scrollTop / lineHeight)
    numbers.toggleAttribute('data-wide', start > 9990)
    numbers.style.transform = `translateY(-${input.scrollTop % lineHeight}px)`
    numbers.textContent = Array.from(
      { length: input.scrollTop === 0 ? 5 : 7 },
      (_, i) => i + start + 1,
    ).join('\n')
  }

  function changed(next: Draft) {
    // Cancel stale jobs immediately, including in-flight pagination/export.
    revision.current++
    setLoadingFile(false)
    reset()
    setDraft(next)
    setError(next.length > MAX_CHARS || next.entries > MAX_ROWS ? sizeError : '')
    syncGutter(next.first)
  }

  function show(next: Draft) {
    const input = editor.current!
    setDraft(next)
    input.value = next.current.value
    input.setSelectionRange(0, 0)
    input.scrollTop = input.scrollLeft = 0
    syncGutter(next.first)
    input.focus({ preventScroll: true })
  }

  function fill(value: string, line = 1) {
    if (exceedsLimit(value)) {
      setError(sizeError)
      return
    }
    const next = sectionForLine(createDraft(value), line)
    show(next)
    changed(next)
  }

  async function paste() {
    const version = ++revision.current
    try {
      const value = await navigator.clipboard.readText()
      if (version !== revision.current) return
      if (!value.trim()) {
        setError('Your clipboard has no identifiers. Copy a list first.')
        return
      }
      fill(value)
    } catch {
      if (version !== revision.current) return
      editor.current?.focus()
      setError(
        'Clipboard access is unavailable. Paste directly into the box using Ctrl+V, ⌘V or a long press.',
      )
    }
  }

  async function importFile(files: FileList | null) {
    if (!files?.length || loadingFile) return
    const file = files[0]
    if (files.length !== 1 || !/\.(txt|csv)$/i.test(file.name)) {
      setError('Choose one .txt or single-column .csv file.')
      return
    }
    if (file.size > 3_000_000) {
      setError('Files must be 3 MB or smaller. Split this file into smaller batches.')
      return
    }
    const version = ++revision.current
    setLoadingFile(true)
    setError('')
    try {
      const bytes = await readFile(file)
      if (version !== revision.current) return
      const value = importText(decodeFile(bytes), /\.csv$/i.test(file.name))
      if (!value.trim()) {
        setError('The file contains no identifiers.')
        return
      }
      const current = readDraft(draft)
      fill(current.trim() ? current.trimEnd() + '\n' + value : value)
    } catch (e) {
      if (version !== revision.current) return
      const known = e instanceof ImportError || (e instanceof RangeError && e.message === sizeError)
      setError(known ? e.message : 'Could not read this file. Check that it is accessible and try again.')
    } finally {
      if (version === revision.current) setLoadingFile(false)
    }
  }

  function check() {
    if (pending || loadingFile) return
    const text = readDraft(draft)
    if (text.length > MAX_CHARS || count > MAX_ROWS) {
      setError(sizeError)
      return
    }
    if (!text.trim()) {
      setError('Enter at least one CIN or LLPIN, or try the sample list.')
      editor.current?.focus()
      return
    }
    setError('')
    run({ action: 'check', text })
  }

  useEffect(() => {
    if (!data) return
    const el = output.current!
    if (!el.getClientRects().length) return
    el.focus({ preventScroll: true })
    if (el.getBoundingClientRect().bottom > innerHeight || el.getBoundingClientRect().top < 0) {
      el.scrollIntoView({ block: 'start' })
    }
  }, [data])

  function edit(line: number) {
    const next = sectionForLine(draft, line)
    show(next)
    const input = editor.current!
    const text = input.value
    let start = 0
    for (let i = next.first; i < line; i++) start = text.indexOf('\n', start) + 1
    const end = text.indexOf('\n', start)
    input.focus({ preventScroll: true })
    input.setSelectionRange(start, end < 0 ? text.length : end)
    input.scrollTop = Math.max(0, (line - next.first - 1) * parseFloat(getComputedStyle(input).lineHeight))
    input.scrollIntoView({ block: 'center' })
  }

  const tooBig = count > MAX_ROWS
  const inputError = error || (!data ? failure : '')
  return (
    <Site hasDraft={count > 0 || loadingFile} startBatch={fill}>
      <main className="wrap">
        <section
          className={`panel entry${dragging ? ' dragging' : ''}`}
          aria-labelledby="input-title"
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false)
          }}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            void importFile(e.dataTransfer.files)
          }}
        >
          <div className="section-heading">
            <h2 id="input-title">
              <label htmlFor="identifiers">Enter identifiers</label>
            </h2>
            <div className="actions">
              {count > 0 ? (
                <button className="text-button clear" onClick={() => fill('')}>
                  <Trash2 size={16} />
                  Clear
                </button>
              ) : (
                <button className="text-button sample" onClick={() => fill(sample)}>
                  <FileText size={17} />
                  Try sample
                </button>
              )}
              <button
                className="secondary upload"
                onClick={() => fileInput.current?.click()}
                disabled={loadingFile}
                aria-describedby="upload-hint"
                title="Append identifiers from a file"
              >
                <Upload size={16} />
                {loadingFile ? 'Reading…' : 'Upload file'}
              </button>
              <input
                hidden
                ref={fileInput}
                type="file"
                accept=".csv,.txt,text/plain,text/csv"
                onChange={(e) => {
                  void importFile(e.target.files)
                  e.target.value = ''
                }}
              />
            </div>
            <p id="upload-hint">
              Accepts <strong>.txt</strong> or single-column <strong>.csv</strong> files{' '}
              <span>up to 3 MB.</span>
            </p>
          </div>
          <div className={`editor${tooBig ? ' wide' : ''}`}>
            <div className="gutter" aria-hidden="true">
              <div ref={gutter}>{'1\n2\n3\n4\n5'}</div>
            </div>
            <textarea
              ref={editor}
              id="identifiers"
              aria-describedby="hint input-error"
              autoComplete="off"
              wrap="off"
              autoCorrect="off"
              spellCheck="false"
              autoCapitalize="characters"
              rows={5}
              placeholder={'L17110MH1973PLC019786\nAAA-1234\nU62013MH2023PTC411571'}
              onScroll={() => syncGutter()}
              onChange={(e) => changed(updateSection(draft, e.currentTarget.value))}
              onPaste={(e) => {
                const incoming = e.clipboardData.getData('text')
                const field = e.currentTarget
                if (incoming.length > MAX_CHARS) {
                  e.preventDefault()
                  setError(sizeError)
                  return
                }
                const before = field.value.slice(0, field.selectionStart)
                const after = field.value.slice(field.selectionEnd)
                const next = updateSection(draft, before + incoming.replace(/\r\n?/g, '\n') + after)
                if (next.entries > MAX_ROWS || next.length > MAX_CHARS) {
                  e.preventDefault()
                  setError(sizeError)
                } else if (next.current.lines > SECTION_LINES) {
                  e.preventDefault()
                  fill(readDraft(next), draft.first)
                }
              }}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault()
                  check()
                }
              }}
            />
            {!count && !inputError && !loadingFile && (
              <button className="paste" onClick={paste}>
                <Clipboard size={15} />
                Paste
              </button>
            )}
            <div className="editor-info">
              <span id="hint">One CIN or LLPIN per line</span>
              <span>
                {tooBig ? '100,000+' : count.toLocaleString('en-IN')}{' '}
                {count === 1 ? 'entry' : 'entries'}
              </span>
            </div>
            {draft.parts.length > 1 && (
              <nav className="input-pages" aria-label="Input sections">
                <button
                  className="icon-button"
                  aria-label="Previous input section"
                  disabled={!draft.index}
                  onClick={() => show(sectionAt(draft, draft.index - 1))}
                >
                  <ChevronLeft size={18} />
                </button>
                <span aria-live="polite">
                  Lines {draft.first.toLocaleString('en-IN')}–{(draft.first + draft.current.lines - 1).toLocaleString('en-IN')} of {draft.lines.toLocaleString('en-IN')}
                </span>
                <button
                  className="icon-button"
                  aria-label="Next input section"
                  disabled={draft.index === draft.parts.length - 1}
                  onClick={() => show(sectionAt(draft, draft.index + 1))}
                >
                  <ChevronRight size={18} />
                </button>
              </nav>
            )}
          </div>
          <div role="alert" id="input-error">
            {inputError && (
              <>
                <AlertCircle size={17} />
                <span>{inputError}</span>
              </>
            )}
          </div>
          <div className="entry-footer">
            <span className="privacy">
              <LockKeyhole size={16} />
              Your data stays in your browser
            </span>
            <button
              className="primary"
              onClick={check}
              disabled={!!pending || loadingFile}
              aria-keyshortcuts="Control+Enter Meta+Enter"
            >
              <ScanLine size={20} />
              {checking ? 'Checking…' : draft.parts.length > 1 ? 'Check all identifiers' : 'Check identifiers'}
            </button>
          </div>
          {dragging && (
            <div className="drop">
              <FileInput />
              Drop a TXT or CSV file here
            </div>
          )}
        </section>
        <div role="status" className="visually-hidden">
          {checking
            ? 'Checking identifiers'
            : data
              ? `${data.total} entries. ${data.valid} valid, ${data.invalid} invalid. Showing ${data.filter} results, page ${data.page}.`
              : ''}
        </div>
        {data && (
          <div ref={output} className="output" tabIndex={-1}>
            <Results
              data={data}
              pending={pending}
              failure={failure}
              edit={edit}
              changePage={(filter, page) => run({ action: 'page', filter, page })}
              download={() => run({ action: 'export', filter: data.filter })}
            />
          </div>
        )}
        <Breakdown />
      </main>
    </Site>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
