// Run against the real production build with an isolated browser context per test.
// See README for optional Playwright setup. All requests are served from dist/.
const { test, before, after, beforeEach, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs/promises')
const { chromium } = require('playwright')

const root = path.resolve(__dirname, '../dist')
const origin = 'http://127.0.0.1:4218'
const cin = 'L17110MH1973PLC019786'
const llpin = 'AAA-1234'
let browser, p, errors
const el = (css) => p.locator(css)
const text = (css) => el(css).innerText()
const editor = () => el('#identifiers')
const ready = async () => {
  await el('.results tbody tr').first().waitFor()
  await el('.results .secondary:enabled').waitFor()
}
async function check(value) {
  if (value !== undefined) await editor().fill(value)
  await el('.primary').click()
  await ready()
}
async function paste(css, value) {
  return el(css).evaluate((target, contents) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', contents)
    return target.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }))
  }, value)
}
async function file(name, value) {
  await el('input[type=file]').setInputFiles({
    name, mimeType: name.endsWith('.csv') ? 'text/csv' : 'text/plain', buffer: Buffer.from(value),
  })
}
async function errorMatching(pattern) {
  await el('#input-error').filter({ hasText: pattern }).waitFor()
  assert.equal(await el('.upload').isEnabled(), true)
  assert.equal(await el('.primary').isEnabled(), true)
}
async function download() {
  const waiting = p.waitForEvent('download')
  await el('.results .secondary').click()
  const result = await waiting
  assert.equal(result.suggestedFilename(), 'identifier-results.csv')
  return fs.readFile(await result.path(), 'utf8')
}

before(async () => {
  await fs.access(path.join(root, 'index.html'))
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH })
})
after(async () => browser?.close())
beforeEach(async () => {
  errors = []
  p = await browser.newPage()
  p.setDefaultTimeout(10_000)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/*', (route) => {
    const url = new URL(route.request().url())
    const target = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
    if (url.origin !== origin || !target.startsWith(root + path.sep)) {
      errors.push('Unexpected request ' + url.href)
      return route.abort()
    }
    return route.fulfill({ path: target })
  })
  await p.goto(origin + '/#checker')
  await editor().waitFor()
})
afterEach(async () => {
  await p.context().close()
  assert.deepEqual(errors, [])
})

test('single checks, corrections, large paste rejection and multiline handoff on mobile', async () => {
  await p.setViewportSize({ width: 360, height: 760 })
  await el('.brand').click()
  const input = el('.search-box input')
  await input.press('Enter')
  assert.match(await text('#quick-message'), /Enter a CIN/)
  for (const [id, result] of [[cin, /Maharashtra/], ['aaa-1234', /Limited liability partnership/],
    ['ABC,1234', /position 4/], ['a'.repeat(1000), /1000 characters/]]) {
    await input.fill(id)
    await input.press('Enter')
    assert.match(await text('.quick-dialog'), result)
    await p.keyboard.press('Escape')
    await el('.quick-dialog').waitFor({ state: 'hidden' })
    assert.ok(await input.evaluate(field => field === document.activeElement))
  }
  await input.fill('')
  await paste('.search-box input', 'x\n'.repeat(100001))
  assert.match(await text('#quick-message'), /too large/)
  await paste('.search-box input', cin + '\r\n' + llpin)
  await editor().waitFor()
  assert.equal(await editor().inputValue(), cin + '\n' + llpin)
  await check()
  assert.equal(await el('.results tbody tr').count(), 2)
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 360)
  await el('.brand').click()
  await paste('.search-box input', 'ABC-0001\nABC-0002')
  assert.match(await text('#quick-message'), /already open/)
  await el('.bulk-link').click()
  await ready()
  assert.equal(await editor().inputValue(), cin + '\n' + llpin)
})

test('malformed or excessive files and pastes keep the last successful results intact', async () => {
  await el('.primary').click()
  await errorMatching(/at least one/)
  await check(cin)
  for (const [name, value, message] of [
    ['wrong.xlsx', 'abc', /single-column/],
    ['empty.txt', '\n  \t', /no identifiers/],
    ['empty.csv', 'Identifier\n""', /no identifiers/],
    ['broken.csv', 'Identifier\nAAZ-0001\nfoo,bar', /row 3/],
    ['binary.txt', Buffer.from([0xff, 0xfe, 0x00]), /UTF-8/],
    ['huge.txt', 'X'.repeat(3000001), /3 MB/],
    ['rows.txt', 'A\n'.repeat(100000), /too large/],
  ]) {
    await file(name, value)
    await errorMatching(message)
    assert.equal(await editor().inputValue(), cin)
    assert.equal(await el('.results tbody tr').count(), 1)
  }
  await editor().evaluate(t => t.setSelectionRange(0, 0))
  assert.equal(await paste('#identifiers', 'x\n'.repeat(100000)), false)
  assert.equal(await editor().inputValue(), cin)
  await file('valid.CSV', '\uFEFF" CIN/LLPIN "\r\n"AAA-1234"\r\n""')
  await el('.results').waitFor({ state: 'hidden' })
  assert.equal(await editor().inputValue(), cin + '\n' + llpin)
  await check()
  assert.equal(await el('.results .pass').count(), 2)
})

test('failed, delayed and cancelled file reads keep user edits and allow a retry', async () => {
  await editor().fill(llpin)
  await p.evaluate(() => {
    const read = File.prototype.arrayBuffer
    File.prototype.arrayBuffer = function () {
      if (this.name === 'denied.txt') return Promise.reject(new Error('private internal details'))
      if (this.name === 'slow.txt') return new Promise(resolve => { window.finishRead = resolve })
      return read.call(this)
    }
  })
  await file('denied.txt', 'private')
  await errorMatching(/Could not read/)
  assert.doesNotMatch(await text('#input-error'), /private/)
  await file('slow.txt', 'ignored')
  await el('.upload:disabled').waitFor()
  await editor().fill(cin)
  await el('.upload:enabled').waitFor()
  await file('retry.txt', llpin)
  await p.waitForFunction(() => document.querySelector('#identifiers').value.includes('\n'))
  await p.evaluate(() => window.finishRead(new TextEncoder().encode('SHOULD NOT BE ADDED').buffer))
  await check()
  assert.equal(await editor().inputValue(), cin + '\n' + llpin)
})

test('clipboard denials show usable alternatives for paste and copy', async () => {
  await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await el('.paste').click()
  await errorMatching(/Paste directly/)
  await check(llpin)
  await el('.id-cell button').click()
  assert.match(await text('.results small'), /Select the text/)
})

test('a file read that never completes times out without replacing the current draft', async () => {
  await editor().fill(cin)
  await p.evaluate(() => {
    const delay = window.setTimeout
    File.prototype.arrayBuffer = () => new Promise(() => {})
    window.setTimeout = (fn, ms, ...args) => delay(fn, ms === 30000 ? 10 : ms, ...args)
  })
  await file('offline.txt', llpin)
  await errorMatching(/timed out/)
  assert.equal(await editor().inputValue(), cin)
})

test('a long paste keeps order and edits across sections, filters and CSV pages', async () => {
  await p.setViewportSize({ width: 320, height: 740 })
  const raw = (cin + '\n').repeat(500) + llpin + '\n' + 'BAD\n'.repeat(35) + '=1+2'
  assert.equal(await paste('#identifiers', raw), false)
  assert.match(await text('.input-pages'), /Lines 1–500 of 537/)
  await p.getByRole('button', { name: 'Next input section' }).click()
  assert.match(await text('.input-pages'), /501–537/)
  assert.equal((await editor().inputValue()).split('\n')[0], llpin)
  await editor().fill('AAZ-0001\n' + 'BAD\n'.repeat(35) + '=1+2')
  await p.getByRole('button', { name: 'Previous input section' }).click()
  assert.equal((await editor().inputValue()).split('\n').length, 500)
  await check()
  await el('.filters button').last().click()
  await el('.filters button[aria-pressed=true]').filter({ hasText: 'Invalid' }).waitFor()
  const csv = await download()
  assert.equal(csv.trimEnd().split('\r\n').length, 37)
  assert.ok(csv.includes('"537","\'=1+2"'))
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 320)
  await p.getByRole('button', { name: 'Next page', exact: true }).click()
  await p.getByRole('button', { name: 'Edit line 537' }).click()
  assert.equal(await editor().evaluate(t => t.value.slice(t.selectionStart, t.selectionEnd)), '=1+2')
  assert.ok((await editor().inputValue()).startsWith('AAZ-0001\n'))
})

test('failed downloads recover and a filtered retry downloads the correct rows', async () => {
  await check(cin + '\nAAA1234\n' + llpin)
  await el('.filters button').last().click()
  await el('.filters button[aria-pressed=true]').filter({ hasText: 'Invalid' }).waitFor()
  await p.evaluate(() => {
    const create = URL.createObjectURL
    URL.createObjectURL = () => {
      URL.createObjectURL = create
      throw new Error('download denied')
    }
  })
  await el('.results .secondary').click()
  await el('.result-error').waitFor()
  assert.match(await text('.result-error'), /CSV download/)
  assert.equal(await el('.results .secondary').isEnabled(), true)
  const csv = await download()
  assert.match(csv, /"2","AAA1234","Invalid"/)
  assert.doesNotMatch(csv, /Maharashtra/)
  assert.equal(csv.trimEnd().split('\r\n').length, 2)
  assert.equal(await el('.result-error').count(), 0)
})

test('worker start, post, crash, unreadable message, malformed reply and timeout all recover', async () => {
  await check(cin)
  for (const mode of ['constructor', 'postMessage', 'error', 'messageerror', 'malformed', 'timeout']) {
    await p.evaluate(mode => {
      const Original = window.Worker
      const delay = window.setTimeout
      window.Worker = class {
        constructor() {
          window.Worker = Original
          if (mode === 'constructor') throw new Error(mode)
        }
        postMessage() {
          if (mode === 'postMessage') throw new Error(mode)
          if (mode === 'error') this.onerror(new ErrorEvent('error'))
          if (mode === 'messageerror') this.onmessageerror(new MessageEvent('messageerror'))
          if (mode === 'malformed') this.onmessage({ data: null })
        }
        terminate() {}
      }
      if (mode === 'timeout') {
        window.setTimeout = (fn, ms, ...args) => {
          if (ms === 60000) {
            window.setTimeout = delay
            ms = 10
          }
          return delay(fn, ms, ...args)
        }
      }
    }, mode)
    await el('.primary').click()
    await errorMatching(/background checker|timed out/i)
    assert.equal(await el('.results').count(), 0, mode)
    assert.equal(await editor().inputValue(), cin)
    await check()
    assert.match(await text('.results'), /Maharashtra/)
  }
})

test('a stale worker reply cannot replace newer edits', async () => {
  await p.evaluate(() => {
    const Original = window.Worker
    window.Worker = class {
      constructor() { window.Worker = Original }
      postMessage() { window.deliver = () => this.onmessage({ data: { error: 'stale result' } }) }
      terminate() {}
    }
  })
  await editor().fill('bad')
  await el('.primary').click()
  await el('.primary:disabled').waitFor()
  await editor().fill(llpin)
  await check()
  await p.evaluate(() => window.deliver())
  assert.equal(await text('#input-error'), '')
  assert.match(await text('.results'), /AAA-1234/)
})

test('100,000 entries use paged results and editing the last line invalidates the report', async () => {
  await file('maximum.txt', (cin + '\n').repeat(99999) + 'AAB1234')
  await el('.upload:enabled').waitFor()
  await editor().press('Control+Enter')
  await ready()
  assert.equal(await el('.results tbody tr').count(), 25)
  const page = el('.pagination input')
  await page.fill('4001')
  await page.press('Enter')
  assert.equal(await page.inputValue(), '1')
  assert.match(await text('#page-error'), /1 to 4,000/)
  await page.fill('4000')
  await page.press('Enter')
  const edit = p.getByRole('button', { name: 'Edit line 100000' })
  await edit.waitFor()
  assert.equal(await el('.results tbody tr').count(), 25)
  await edit.click()
  assert.equal(await editor().evaluate(t => t.value.slice(t.selectionStart, t.selectionEnd)), 'AAB1234')
  await p.keyboard.insertText(llpin)
  assert.equal(await el('.results').count(), 0)
  await check()
  assert.ok(await el('.filters button').last().isDisabled())
  const csv = await download()
  assert.equal(csv.trimEnd().split('\r\n').length, 100001)
  assert.match(csv, /"100000","AAA-1234","Valid","LLP"/)
})
