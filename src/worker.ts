import {
  checkBatch,
  exportCsv,
  getPage,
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
self.onmessage = ({ data }: MessageEvent<Request>) => {
  try {
    if (data.action === 'check') {
      batch = checkBatch(data.text)
      self.postMessage({ page: getPage(batch, 'all', 1) })
    } else if (batch && data.action === 'page') {
      self.postMessage({ page: getPage(batch, data.filter, data.page) })
    } else if (batch) {
      self.postMessage({ file: exportCsv(batch[data.filter]) })
    }
  } catch (error) {
    self.postMessage({
      error:
        error instanceof RangeError
          ? error.message
          : 'Could not process this batch. Try a smaller list.',
    })
  }
}
