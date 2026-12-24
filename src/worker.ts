import {
  checkBatch,
  exportCsv,
  filteredRows,
  getPage,
  sizeError,
  type Batch,
  type Filter,
  type Page,
} from './domain/batch.ts'

export type Request =
  | { action: 'check'; text: string }
  | { action: 'page'; filter: Filter; page: number }
  | { action: 'export'; filter: Filter }

export type Reply = { page: Page } | { file: Blob } | { error: string }

let batch: Batch | undefined
const retry = 'No results are available. Check the identifiers again.'
self.onmessageerror = () => self.postMessage({ error: retry })

self.onmessage = ({ data }: MessageEvent<Request>) => {
  try {
    if (data?.action === 'check') {
      batch = undefined
      batch = checkBatch(data.text)
      self.postMessage({ page: getPage(batch, 'all', 1) })
    } else if (batch && data?.action === 'page') {
      self.postMessage({ page: getPage(batch, data.filter, data.page) })
    } else if (batch && data?.action === 'export') {
      self.postMessage({ file: exportCsv(filteredRows(batch, data.filter)) })
    } else {
      self.postMessage({ error: retry })
    }
  } catch (error) {
    const tooLarge = error instanceof RangeError && error.message === sizeError
    const message = data?.action === 'export'
      ? 'Could not prepare the CSV. Try exporting fewer rows.'
      : 'Could not process this batch. Try checking a smaller list.'
    self.postMessage({ error: tooLarge ? sizeError : message })
  }
}
