import { useEffect, useRef, useState } from 'react'
import { ArrowRight, CircleCheck, CircleX, Search, X } from 'lucide-react'
import { checkLine, type Result } from './domain/identifiers.ts'
import { exceedsLimit, MAX_CHARS, sizeError } from './domain/batch.ts'
import { exampleCIN, exampleLLPIN } from './examples.ts'

export type BatchLink = {
  hasDraft: boolean
  openBatch: (text: string) => void
}

function Details({ result }: { result: Result }) {
  if (result.errors.length) {
    return (
      <ul className="quick-errors">
        {result.errors.map((error) => <li key={error}>{error}</li>)}
      </ul>
    )
  }
  if (result.kind === 'LLPIN') {
    return (
      <div className="quick-llp">
        <h3>Limited liability partnership</h3>
        <p>An LLPIN contains a letter series and a serial number. State and year require a registry lookup. Listing status does not apply.</p>
      </div>
    )
  }

  const fields = [
    ['Entity', 'Company'],
    ['Listing status', result.listing],
    ['State or territory', result.state],
    ['Incorporation year', result.year],
    ['Company type', result.companyType],
    ['Industry code', result.industry],
    ['Registration number', result.registration],
  ]
  return (
    <dl className="quick-fields">
      {fields.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function ResultDialog({ result, onDismiss }: { result: Result; onDismiss: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  const valid = !result.errors.length
  function close() {
    // Release the modal's focus trap before selecting the next input.
    ref.current?.close()
    onDismiss()
  }

  return (
    <dialog
      className="quick-dialog"
      ref={ref}
      aria-labelledby="quick-status"
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClick={(event) => { if (event.target === event.currentTarget) close() }}
    >
      <div className="quick-content">
        <div className="section-heading">
          <h2 id="quick-status" className={valid ? 'correct' : 'incorrect'}>
            {valid ? <CircleCheck size={22} /> : <CircleX size={22} />}
            {valid ? `Valid ${result.kind} format` : 'Invalid format'}
          </h2>
          <button className="icon-button" aria-label="Close result" onClick={close}><X size={20} /></button>
        </div>
        <code className="checked-number" dir="ltr">
          {result.id.length > 64 ? result.id.slice(0, 64) + '…' : result.id}
        </code>
        <Details result={result} />
        {valid && (
          <p className="format-note">
            This checks the format only. Confirm registration with the{' '}
            <a href="https://mcacdm.nic.in/company-master-details" target="_blank" rel="noreferrer">MCA register</a>.
          </p>
        )}
        <div className="quick-actions">
          <button className="home-action" onClick={close}>{valid ? 'Check another' : 'Edit identifier'}</button>
          <a href="#checker" className="home-link">Bulk checker <ArrowRight size={16} /></a>
        </div>
      </div>
    </dialog>
  )
}

export function QuickCheck({ hasDraft, openBatch }: BatchLink) {
  const field = useRef<HTMLInputElement>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [message, setMessage] = useState('')

  function check(value: string) {
    const input = field.current!
    if (!value.trim()) {
      setMessage('Enter a CIN or LLPIN, or choose an example below.')
      input.focus()
      return
    }
    setMessage('')
    input.value = value
    setResult(checkLine(value))
  }

  function close() {
    setResult(null)
    const input = field.current!
    input.focus({ preventScroll: true })
    input.select()
  }

  return (
    <div className="quick-check">
      <form
        className="search-box"
        aria-label="Check one identifier"
        onSubmit={(event) => {
          event.preventDefault()
          check(field.current!.value)
        }}
      >
        <Search size={22} aria-hidden="true" />
        <input
          ref={field}
          type="text"
          aria-label="CIN or LLPIN"
          aria-invalid={!!message}
          aria-describedby="quick-message"
          placeholder="Enter a CIN or LLPIN"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          onChange={() => setMessage('')}
          onPaste={(event) => {
            const value = event.clipboardData.getData('text')
            const input = event.currentTarget
            const kept = input.value.length - ((input.selectionEnd ?? 0) - (input.selectionStart ?? 0))
            const multiple = /[\r\n]/.test(value.trim())
            if (multiple ? exceedsLimit(value) : value.length + kept > MAX_CHARS) {
              event.preventDefault()
              setMessage(sizeError)
            } else if (multiple) {
              // A single-line input would silently join the pasted identifiers.
              event.preventDefault()
              if (hasDraft) setMessage('A batch is already open. Paste this list in the bulk checker to add it.')
              else openBatch(value)
            }
          }}
        />
        <button type="submit" className="home-action">Check <ArrowRight size={19} /></button>
      </form>
      <p id="quick-message" role="alert">{message}</p>
      <div className="examples">
        <span>Try<span className="example-long"> an example</span></span>
        <button onClick={() => check(exampleCIN)}>{exampleCIN}</button>
        <button onClick={() => check(exampleLLPIN)}>{exampleLLPIN}</button>
      </div>
      {result && <ResultDialog result={result} onDismiss={close} />}
    </div>
  )
}
