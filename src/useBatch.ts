import { useEffect, useRef, useState } from 'react'
import type { Page } from './domain/batch.ts'
import type { Reply, Request } from './worker.ts'

const unavailable = 'The background checker stopped. Your list is still here. Try Check identifiers again.'
const downloadError = 'Could not start the CSV download. Check your browser’s download permissions and try again.'

function downloadCsv(file: Blob) {
  const url = URL.createObjectURL(file)
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = 'identifier-results.csv'
    link.click()
  } finally {
    // Give the browser time to start the download before releasing the blob.
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
  }
}

type Session = { worker: Worker; timer?: number }

function stop(session: Session | null) {
  if (!session) return
  window.clearTimeout(session.timer)
  session.worker.terminate()
}

export function useBatch() {
  const session = useRef<Session | null>(null)
  const [data, setData] = useState<Page>()
  const [pending, setPending] = useState<Request['action']>()
  const [failure, setFailure] = useState('')

  useEffect(() => () => {
    stop(session.current)
    session.current = null
  }, [])

  function reset() {
    stop(session.current)
    session.current = null
    setData(undefined)
    setPending(undefined)
    setFailure('')
  }

  function run(request: Request) {
    if (session.current?.timer !== undefined) return
    if (request.action === 'check') {
      reset()
      try {
        session.current = {
          worker: new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
        }
      } catch {
        setFailure('Could not start the background checker. Try again in a current browser.')
        return
      }
    }
    const active = session.current
    if (!active) {
      setFailure(unavailable)
      return
    }

    // One in-flight request per worker. Edits retire the session and all its callbacks.
    setFailure('')
    setPending(request.action)
    function abort(message: string) {
      if (session.current !== active) return
      reset()
      setFailure(message)
    }
    active.timer = window.setTimeout(() => {
      abort('The check timed out. Try again with a smaller list.')
    }, 60_000)
    active.worker.onerror = (event) => {
      event.preventDefault()
      abort(unavailable)
    }
    active.worker.onmessageerror = () => abort(unavailable)
    active.worker.onmessage = ({ data: reply }: MessageEvent<Reply>) => {
      if (session.current !== active || active.timer === undefined) return
      window.clearTimeout(active.timer)
      active.timer = undefined
      setPending(undefined)
      if (!reply || typeof reply !== 'object') {
        abort(unavailable)
      } else if ('error' in reply && typeof reply.error === 'string') {
        setFailure(reply.error)
      } else if (request.action === 'export' && 'file' in reply && reply.file instanceof Blob) {
        try {
          downloadCsv(reply.file)
        } catch {
          setFailure(downloadError)
        }
      } else if (request.action !== 'export' && 'page' in reply && Array.isArray(reply.page?.rows)) {
        setData(reply.page)
      } else {
        abort(unavailable)
      }
    }
    try {
      active.worker.postMessage(request)
    } catch {
      abort(unavailable)
    }
  }

  return { data, pending, failure, reset, run }
}
