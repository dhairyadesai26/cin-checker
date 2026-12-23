import {
  ArrowRight, CircleCheck, CircleX, Download, Files, Layers, LockKeyhole, Plus,
} from 'lucide-react'
import { checkLine } from './domain/identifiers.ts'
import { sample } from './examples.ts'
import { QuickCheck, type BatchLink } from './QuickCheck.tsx'

const benefits = [
  { icon: Layers, title: 'Bulk validation', text: 'Up to 100,000 identifiers at once' },
  { icon: LockKeyhole, title: 'Private by design', text: 'Your data stays in your browser' },
  { icon: Download, title: 'CSV export', text: 'Download results for your records' },
]

const steps = [
  ['Add your identifiers', 'Paste one CIN or LLPIN per line, or upload a .txt or single-column .csv file up to 3 MB.'],
  ['Review the results', 'See decoded fields for valid entries and the exact issue on each invalid line.'],
  ['Export what you need', 'Download all rows or just the ones that need a correction.'],
]

const questions = [
  ['Does a valid format mean the company is registered?', 'No. This tool checks the structure of the identifier and the codes it contains. Use the MCA register to confirm registration or current status.'],
  ['What can I learn from a CIN?', 'A Corporate Identity Number has 21 characters. It encodes the listing status, industry code, registered state or territory, incorporation year, company type and registration number.'],
  ['Why is there no state or year for an LLPIN?', 'An LLPIN is a Limited Liability Partnership Identification Number. It has three letters, a hyphen and four digits. It does not encode a state or an incorporation year.'],
  ['Can I check CINs and LLPINs together?', 'Yes. Put one identifier on each line in the bulk checker. Blank lines are skipped and duplicates keep their original line numbers.'],
  ['Are my identifiers stored or shared?', 'Checks run in your browser. This tool does not send or save the identifiers. It remembers only your theme preference. Refreshing the page clears your batch.'],
]

function Benefits() {
  return (
    <ul className="home-width benefits">
      {benefits.map(({ icon: Icon, title, text }) => (
        <li key={title}>
          <span className="benefit-icon"><Icon size={25} strokeWidth={1.8} /></span>
          <div><strong>{title}</strong><span>{text}</span></div>
        </li>
      ))}
    </ul>
  )
}

// Keep the report in sync with the sample loaded by the bulk editor.
const rows = sample.split('\n').map((value, i) => checkLine(value, i + 1))
const valid = rows.filter((row) => !row.errors.length).length

function Walkthrough({ hasDraft, openBatch }: BatchLink) {
  return (
    <section className="home-width walkthrough" id="how-it-works" tabIndex={-1} aria-labelledby="steps-title">
      <div className="step-copy">
        <h2 id="steps-title">How it works</h2>
        <ol>
          {steps.map(([title, details], i) => (
            <li key={title}>
              <span aria-hidden="true">{i + 1}</span>
              <div><h3>{title}</h3><p>{details}</p></div>
            </li>
          ))}
        </ol>
        <button className="home-link" onClick={() => openBatch(sample)}>
          {hasDraft ? 'Continue your batch' : 'Try a sample batch'} <ArrowRight size={18} />
        </button>
      </div>
      <div className="report-art">
        <figure className="sample-report">
          <figcaption><Files size={21} /> Sample results</figcaption>
          <div className="report-summary">
            <span>{rows.length} entries</span>
            <span className="correct">{valid} valid</span>
            <span className="incorrect">{rows.length - valid} invalid</span>
          </div>
          <ul>
            {rows.map((row) => (
              <li key={row.line}>
                <code>{row.id}</code>
                {row.errors.length
                  ? <span className="fail"><CircleX size={14} /> Invalid</span>
                  : <span className="pass"><CircleCheck size={14} /> Valid</span>}
              </li>
            ))}
          </ul>
        </figure>
      </div>
    </section>
  )
}

function Questions() {
  return (
    <section className="home-faq" id="faq" tabIndex={-1} aria-labelledby="faq-title">
      <div className="home-width faq-layout">
        <div>
          <h2 id="faq-title">Frequently asked questions</h2>
          <a href="#checker" className="home-link">Open bulk checker <ArrowRight size={18} /></a>
        </div>
        <div>
          {questions.map(([question, answer]) => (
            <details key={question}>
              <summary>{question} <Plus size={20} /></summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

export function Landing({ dark, ...batch }: BatchLink & { dark: boolean }) {
  const image = dark ? 'bay-night' : 'bay-day'
  return (
    <main>
      <section className="panorama" aria-labelledby="home-title">
        <picture aria-hidden="true">
          <source media="(max-width: 700px)" srcSet={`./${image}-small.webp`} />
          <img src={`./${image}.webp`} width="2000" height="714" alt="" fetchPriority="high" />
        </picture>
        <div className="home-width hero-copy">
          <h1 id="home-title" tabIndex={-1}>CIN &amp; LLPIN<br />Checker</h1>
          <p>Check the format of an Indian company or LLP identifier and decode the details it contains.</p>
          <QuickCheck {...batch} />
        </div>
      </section>
      <div className="benefit-strip"><Benefits /></div>
      <Walkthrough {...batch} />
      <Questions />
    </main>
  )
}
