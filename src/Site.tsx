import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowUpRight, Layers, Menu, Moon, Sun, X } from 'lucide-react'
import { Guide } from './Guide.tsx'
import { Landing } from './Landing.tsx'
import './landing.css'

function initialDark() {
  try {
    return localStorage.getItem('checker-theme') === 'dark'
  } catch {
    return false
  }
}

type SiteProps = {
  children: ReactNode
  hasDraft: boolean
  startBatch: (value: string) => void
}

function useRoute() {
  const [hash, setHash] = useState(window.location.hash)
  useLayoutEffect(() => {
    const sync = () => setHash(window.location.hash)
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  const bulk = hash === '#checker'
  useLayoutEffect(() => {
    document.title = bulk ? 'Bulk CIN & LLPIN Checker | FileSure' : 'CIN & LLPIN Checker | FileSure'
    if (!hash) return
    const anchor = hash === '#faq' || hash === '#how-it-works'
    const target = anchor ? document.getElementById(hash.slice(1)) : document.querySelector('h1')
    if (target instanceof HTMLElement) target.focus({ preventScroll: true })
    if (anchor) target?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [hash, bulk])
  return bulk
}

export function Site({ children, hasDraft, startBatch }: SiteProps) {
  const bulk = useRoute()
  const [dark, setDark] = useState(initialDark)
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    try {
      localStorage.setItem('checker-theme', dark ? 'dark' : 'light')
    } catch {
      /* Optional preference */
    }
  }, [dark])
  const [menu, setMenu] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const header = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!menu) return
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) {
        setMenu(false)
        menuButton.current?.focus()
      }
    }
    function dismiss(event: Event) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setMenu(false)
    }
    const close = () => setMenu(false)
    document.addEventListener('keydown', escape)
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    window.addEventListener('hashchange', close)
    return () => {
      document.removeEventListener('keydown', escape)
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
      window.removeEventListener('hashchange', close)
    }
  }, [menu])

  function openBatch(value: string) {
    // A trip to Home never overwrites a draft or its results.
    if (!hasDraft) startBatch(value)
    window.location.hash = 'checker'
  }

  return (
    <div className={bulk ? 'workspace' : 'homepage'}>
      <header ref={header}>
        <div className="topbar">
          <div className={bulk ? 'wrap bar' : 'home-width home-bar'}>
            <a href="#home" aria-label="FileSure checker home" className="brand" onClick={() => setMenu(false)}>
              <img width="1985" height="293" src="./filesure-logo.png" alt="FileSure" />
            </a>
            {!bulk && (
              <button
                type="button"
                className="menu-trigger icon-button"
                ref={menuButton}
                aria-label={menu ? 'Close navigation' : 'Open navigation'}
                aria-expanded={menu}
                aria-controls="home-menu"
                onClick={() => setMenu(!menu)}
              >
                {menu ? <X size={21} /> : <Menu size={21} />}
              </button>
            )}
            {bulk ? (
              <nav aria-label="Tools">
                <a href="#home" className="back-link"><ArrowLeft size={16} /> Home</a>
                <Guide />
                <span className="divider" />
                <button
                  className="theme"
                  aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
                  onClick={() => setDark(!dark)}
                >
                  <Sun size={17} />
                  <Moon size={16} />
                </button>
              </nav>
            ) : (
              <>
                <nav aria-label="Main" id="home-menu" className={menu ? 'home-links open' : 'home-links'}>
                  <a href="#how-it-works" onClick={() => setMenu(false)}>How it works</a>
                  <Guide />
                  <a href="#faq" onClick={() => setMenu(false)}>FAQs</a>
                </nav>
                <div className="home-tools">
                  <button
                    className="home-theme"
                    aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
                    onClick={() => setDark(!dark)}
                  >
                    {dark ? <Sun size={20} /> : <Moon size={19} />}
                  </button>
                  <a href="#checker" className="home-action bulk-link" onClick={() => setMenu(false)}>
                    <Layers size={17} /> Bulk checker
                  </a>
                </div>
              </>
            )}
          </div>
        </div>
        {bulk && (
          <div className="wrap intro">
            <div>
              <h1 tabIndex={-1}>CIN &amp; LLPIN Checker</h1>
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
        )}
      </header>
      {!bulk && <Landing dark={dark} hasDraft={hasDraft} openBatch={openBatch} />}
      {/* Keep the editor and its worker alive during in-page navigation. */}
      <div hidden={!bulk}>{children}</div>
      <footer className={bulk ? 'wrap' : 'home-width'}>
        <span>Independent project for FileSure. Checks format only.</span>
        <a href="https://mcacdm.nic.in/company-master-details" target="_blank" rel="noreferrer">
          MCA master data <ArrowUpRight size={15} />
        </a>
      </footer>
    </div>
  )
}
