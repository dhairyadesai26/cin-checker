import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  AlertCircle,
  ArrowUpRight,
  Clipboard,
  FileInput,
  FileText,
  LockKeyhole,
  Moon,
  ScanLine,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react'
import { Breakdown, Guide } from './Guide.tsx'
import { Results } from './Results.tsx'
import { importText, MAX_CHARS, MAX_ROWS, sizeError, type Page } from './domain/batch.ts'
import type { Reply, Request } from './worker.ts'
import './style.css'

const sample = [
  'L17110MH1973PLC019786',
  'AAA-1234',
  'U62013MH2023PTC411571',
  'U72900GJ2019OPC110230',
  'U74999ZZ2021PTC123456',
  'AAB1234',
].join('\n')

function initialDark() {
  try {
    return localStorage.getItem('checker-theme') === 'dark'
  } catch {
    return false
  }
}

function Masthead() {
  const [dark, setDark] = useState(initialDark)
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    try {
      localStorage.setItem('checker-theme', dark ? 'dark' : 'light')
    } catch {
      /* Optional preference */
    }
  }, [dark])
  return (
    <header>
      <div className="topbar">
        <div className="wrap bar">
          <a href="https://www.filesure.in/" target="_blank" rel="noreferrer" className="brand">
            <img width="36" height="36" src="./mark.svg" alt="" />
            FileSure
          </a>
          <nav aria-label="Tools">
            <Guide />
            <span className="divider" />
            <button
              className="theme"
              aria-label={`Switch to ${dark ? 'light' : 'dark'} mode`}
              onClick={() => setDark(!dark)}
            >
              <Sun size={17} />
              <Moon size={16} />
            </button>
          </nav>
        </div>
      </div>
      <div className="wrap intro">
        <div>
          <h1>CIN &amp; LLPIN Checker</h1>
          <p>Validate and decode Indian company and LLP identifiers in bulk.</p>
        </div>
        <div className="harbour" aria-hidden="true">
          <img
            src={dark ? './harbour-night.webp' : './harbour.webp'}
            width="1080"
            height="360"
            alt=""
            fetchPriority="high"
          />
        </div>
      </div>
    </header>
  )
}

function App() {
  const editor = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const gutter = useRef<HTMLDivElement>(null)
  const worker = useRef<Worker | null>(null)
  const output = useRef<HTMLDivElement>(null)
  const revision = useRef(0)
  const [count, setCount] = useState(0)
  const [error, setError] = useState('')
  const [data, setData] = useState<Page>()
  const [checking, setChecking] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [loadingFile, setLoadingFile] = useState(false)
  const [dragging, setDragging] = useState(false)

  useEffect(
    () => () => {
      worker.current?.terminate()
    },
    [],
  )

  function syncGutter() {
    const input = editor.current!
    const numbers = gutter.current!
    const lineHeight = parseFloat(getComputedStyle(input).lineHeight)
    const start = Math.floor(input.scrollTop / lineHeight)
    numbers.toggleAttribute('data-wide', start > 9990)
    numbers.style.transform = `translateY(-${input.scrollTop % lineHeight}px)`
    numbers.textContent = Array.from(
      { length: input.scrollTop === 0 ? 5 : 7 },
      (_, i) => i + start + 1,
    ).join('\n')
  }

  function changed() {
    // Cancel stale jobs immediately, including in-flight pagination/export.
    revision.current++
    worker.current?.terminate()
    worker.current = null
    setChecking(false)
    setExporting(false)
    setData(undefined)
    const value = editor.current!.value
    let n = 0
    if (value.length <= MAX_CHARS) {
      for (const match of value.matchAll(/[^\n]+/g)) {
        if (match[0].trim() && ++n > MAX_ROWS) break
      }
    }
    setCount(n)
    setError(value.length > MAX_CHARS || n > MAX_ROWS ? sizeError : '')
    syncGutter()
  }

  function fill(value: string) {
    const input = editor.current!
    if (value.length > MAX_CHARS) {
      setError(sizeError)
      return
    }
    input.value = value
    input.setSelectionRange(0, 0)
    input.scrollTop = input.scrollLeft = 0
    changed()
    input.focus({ preventScroll: true })
  }

  async function paste() {
    const version = revision.current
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
    if (!files?.length) return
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
    try {
      const value = importText(await file.text(), /\.csv$/i.test(file.name))
      if (version !== revision.current) return
      if (!value.trim()) {
        setError('The file contains no identifiers.')
        return
      }
      const current = editor.current!.value
      fill(current.trim() ? current.trimEnd() + '\n' + value : value)
    } catch (e) {
      if (version === revision.current)
        setError(e instanceof Error ? e.message : 'Could not read this file.')
    } finally {
      setLoadingFile(false)
    }
  }

  function run(request: Request) {
    function failure(message: string) {
      setError(message)
      setChecking(false)
      setExporting(false)
    }
    try {
      if (request.action === 'check') {
        worker.current?.terminate()
        const job = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
        worker.current = job
        job.onerror = () => {
          if (worker.current !== job) return
          worker.current = null
          job.terminate()
          setData(undefined)
          failure('The checker could not load. Refresh the page and try again.')
        }
        job.onmessage = ({ data: reply }: MessageEvent<Reply>) => {
          if (worker.current !== job) return
          if ('error' in reply) {
            failure(reply.error)
            return
          }
          if ('file' in reply) {
            const url = URL.createObjectURL(reply.file)
            const link = document.createElement('a')
            link.href = url
            link.download = 'identifier-results.csv'
            link.click()
            setTimeout(() => URL.revokeObjectURL(url), 30000)
            setExporting(false)
            return
          }
          setData(reply.page)
          setChecking(false)
        }
      }
      worker.current?.postMessage(request)
    } catch {
      failure('This browser could not start a background check. Try a current browser.')
    }
  }

  function check() {
    if (checking || loadingFile) return
    const text = editor.current!.value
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
    setChecking(true)
    setExporting(false)
    run({ action: 'check', text })
  }

  useEffect(() => {
    if (!data) return
    const el = output.current!
    el.focus({ preventScroll: true })
    if (el.getBoundingClientRect().bottom > innerHeight || el.getBoundingClientRect().top < 0) {
      el.scrollIntoView({ block: 'start' })
    }
  }, [data])

  function edit(line: number) {
    const input = editor.current!
    const text = input.value
    let start = 0
    for (let i = 1; i < line; i++) start = text.indexOf('\n', start) + 1
    const end = text.indexOf('\n', start)
    input.focus({ preventScroll: true })
    input.setSelectionRange(start, end < 0 ? text.length : end)
    input.scrollTop = Math.max(0, (line - 2) * parseFloat(getComputedStyle(input).lineHeight))
    input.scrollIntoView({ block: 'center' })
  }

  const tooBig = count > MAX_ROWS
  return (
    <>
      <Masthead />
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
              onScroll={syncGutter}
              onChange={changed}
              onPaste={(e) => {
                const incoming = e.clipboardData.getData('text')
                const field = e.currentTarget
                if (
                  incoming.length +
                    field.value.length -
                    (field.selectionEnd - field.selectionStart) >
                  MAX_CHARS
                ) {
                  e.preventDefault()
                  setError(sizeError)
                }
              }}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault()
                  check()
                }
              }}
            />
            {!count && !error && (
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
          </div>
          <div role="alert" id="input-error">
            {error && (
              <>
                <AlertCircle size={17} />
                <span>{error}</span>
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
              disabled={checking || loadingFile}
              aria-keyshortcuts="Control+Enter Meta+Enter"
            >
              <ScanLine size={20} />
              {checking ? 'Checking…' : 'Check identifiers'}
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
              exporting={exporting}
              edit={edit}
              changePage={(filter, page) => run({ action: 'page', filter, page })}
              download={() => {
                setExporting(true)
                run({ action: 'export', filter: data.filter })
              }}
            />
          </div>
        )}
        <Breakdown />
      </main>
      <footer className="wrap">
        <span>Independent project for FileSure. Checks format only.</span>
        <a href="https://mcacdm.nic.in/company-master-details" target="_blank" rel="noreferrer">
          MCA master data <ArrowUpRight size={15} />
        </a>
      </footer>
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
