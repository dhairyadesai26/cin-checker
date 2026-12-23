import { useEffect, useRef, useState } from 'react'
import { BookOpen, ChevronDown, X } from 'lucide-react'
import { companyTypes, indiaYear, regions } from './domain/identifiers.ts'

const cinParts = [
  ['L', 'Listing status', 'Listed', 'blue'],
  ['17110', 'Industry code', '5 digits', 'violet'],
  ['MH', 'State', 'Maharashtra', 'teal'],
  ['1973', 'Incorporation year', '4 digits', 'orange'],
  ['PLC', 'Company type', 'Public limited', 'pink'],
  ['019786', 'Registration no.', '6 digits', 'sky'],
]
const llpParts = [
  ['AAA', 'Letter series', '3 letters', 'blue'],
  ['-', 'Separator', 'Hyphen', 'violet'],
  ['1234', 'Serial number', '4 digits', 'teal'],
]

export function Breakdown() {
  const [isLLP, setLLP] = useState(false)
  return (
    <section className="panel breakdown" aria-labelledby="break-title">
      <div className="section-heading">
        <h2 id="break-title">{isLLP ? 'How to read an LLPIN' : 'How to read a CIN'}</h2>
        <div className="switch" role="group" aria-label="Identifier format">
          <button aria-pressed={!isLLP} onClick={() => setLLP(false)}>
            CIN
          </button>
          <button aria-pressed={isLLP} onClick={() => setLLP(true)}>
            LLPIN
          </button>
        </div>
      </div>
      <div className={isLLP ? 'parts llp-parts' : 'parts'} aria-live="polite">
        {(isLLP ? llpParts : cinParts).map(([code, label, meaning, color]) => (
          <div className={`part ${color}`} key={label}>
            <code>{code}</code>
            <span>{label}</span>
            <small>{meaning}</small>
          </div>
        ))}
      </div>
      {isLLP && (
        <p className="note">
          An LLPIN identifies a limited liability partnership. State and year require a registry
          lookup. Listing status does not apply.
        </p>
      )}
    </section>
  )
}

export function Guide() {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    function close() {
      document.body.classList.remove('modal-open')
    }
    el.addEventListener('close', close)
    return () => {
      el.removeEventListener('close', close)
      close()
    }
  }, [])

  return (
    <>
      <button
        className="text-button guide-link"
        onClick={() => {
          dialog.current?.showModal()
          document.body.classList.add('modal-open')
        }}
      >
        <BookOpen size={18} />
        Format guide
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="guide-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close()
        }}
      >
        <div className="guide">
          <div className="section-heading">
            <h2 id="guide-title">Format guide</h2>
            <button
              className="icon-button"
              aria-label="Close format guide"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          <div className="guide-content">
            <p>
              Paste one identifier per line or import a UTF-8 text file or single-column CSV (up to
              3 MB). Lowercase letters and surrounding spaces are fine. Blank lines are skipped and
              repeated entries are kept.
            </p>
            <h3>Corporate Identity Number (CIN)</h3>
            <code>L17110MH1973PLC019786</code>
            <p>Read the 21 characters from left to right.</p>
            <ol>
              <li>
                <b>L</b> for listed or <b>U</b> for unlisted
              </li>
              <li>5 digits for the industry code</li>
              <li>2 letters for the registered state or union territory</li>
              <li>4 digits for the incorporation year (1850–{indiaYear()})</li>
              <li>3 letters for the company type</li>
              <li>6 digits for the registration number</li>
            </ol>
            {(
              [
                ['Company type codes', companyTypes],
                ['State and territory codes', regions],
              ] as const
            ).map(([label, codes]) => (
              <details key={label}>
                <summary>
                  {label}
                  <ChevronDown size={18} />
                </summary>
                <dl>
                  {Array.from(codes, ([key, value]) => (
                    <div key={key}>
                      <dt>{key}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            ))}
            <h3>Limited Liability Partnership Identification Number (LLPIN)</h3>
            <code>AAA-1234</code>
            <p>
              Three letters, a hyphen and four digits. An LLPIN does not encode the state or year.
              Company listing status and company type do not apply.
            </p>
            <h3>What does “Valid” mean?</h3>
            <p>
              The identifier fits the supported format and code list. The industry and registration
              numbers are checked for length and digits only. To confirm existence or current
              status, check the{' '}
              <a
                href="https://mcacdm.nic.in/company-master-details"
                target="_blank"
                rel="noreferrer"
              >
                MCA register
              </a>
              .
            </p>
            <p>
              Checks run on this device. The app does not send or save your list. You can check up
              to 100,000 entries and 3 million characters at a time.
            </p>
          </div>
        </div>
      </dialog>
    </>
  )
}
