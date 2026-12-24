import { countEntries } from './batch.ts'

// Browsers lay out every line in a native textarea, even below the viewport.
// Keep only one section in the DOM. A boundary represents exactly one newline.
export const SECTION_LINES = 500

function section(value: string) {
  let lines = 1
  for (let i = value.indexOf('\n'); i !== -1; i = value.indexOf('\n', i + 1)) lines++
  return { value, lines, entries: countEntries(value) }
}

type Section = ReturnType<typeof section>

function view(parts: Section[], index: number) {
  let first = 1
  let entries = 0
  let length = parts.length - 1
  let lines = 0
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]
    if (i < index) first += part.lines
    entries += part.entries
    length += part.value.length
    lines += part.lines
  }
  return { parts, index, first, entries, length, lines, current: parts[index] }
}

export type Draft = ReturnType<typeof view>

export function createDraft(input: string): Draft {
  const text = input.replace(/\r\n?/g, '\n')
  const parts: Section[] = []
  let start = 0
  let lines = 0
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) {
    if (++lines === SECTION_LINES) {
      parts.push(section(text.slice(start, i)))
      start = i + 1
      lines = 0
    }
  }
  parts.push(section(text.slice(start)))
  return view(parts, 0)
}

export function updateSection(draft: Draft, value: string) {
  const parts = draft.parts.slice()
  parts[draft.index] = section(value)
  return view(parts, draft.index)
}

export function readDraft(draft: Draft) {
  return draft.parts.map(part => part.value).join('\n')
}

export function sectionAt(draft: Draft, index: number) {
  return view(draft.parts, Math.max(0, Math.min(draft.parts.length - 1, index)))
}

export function sectionForLine(draft: Draft, line: number) {
  let last = 0
  const index = draft.parts.findIndex((part) => {
    last += part.lines
    return last >= line
  })
  return sectionAt(draft, index)
}
