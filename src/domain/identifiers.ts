// Codes observed in Indian CINs. See README for sources and coverage.
export const regions = new Map(
  Object.entries({
    AN: 'Andaman and Nicobar Islands',
    AP: 'Andhra Pradesh',
    AR: 'Arunachal Pradesh',
    AS: 'Assam',
    BR: 'Bihar',
    CH: 'Chandigarh',
    CT: 'Chhattisgarh',
    CG: 'Chhattisgarh',
    DD: 'Daman and Diu',
    DN: 'Dadra and Nagar Haveli',
    DC: 'Delhi',
    DL: 'Delhi',
    GA: 'Goa',
    GJ: 'Gujarat',
    HP: 'Himachal Pradesh',
    HR: 'Haryana',
    JH: 'Jharkhand',
    JK: 'Jammu and Kashmir',
    KA: 'Karnataka',
    KL: 'Kerala',
    LD: 'Lakshadweep',
    LH: 'Ladakh',
    ME: 'Maharashtra',
    MH: 'Maharashtra',
    MR: 'Maharashtra',
    ML: 'Meghalaya',
    MN: 'Manipur',
    MP: 'Madhya Pradesh',
    MZ: 'Mizoram',
    NL: 'Nagaland',
    OD: 'Odisha',
    OR: 'Odisha',
    PB: 'Punjab',
    PN: 'Maharashtra',
    PY: 'Puducherry',
    RJ: 'Rajasthan',
    SK: 'Sikkim',
    TG: 'Telangana',
    TS: 'Telangana',
    TN: 'Tamil Nadu',
    TZ: 'Tamil Nadu',
    TR: 'Tripura',
    UP: 'Uttar Pradesh',
    UW: 'Uttar Pradesh',
    UR: 'Uttarakhand',
    UT: 'Uttarakhand',
    WB: 'West Bengal',
    WR: 'West Bengal',
  }),
)

export const companyTypes = new Map(
  Object.entries({
    PLC: 'Public limited',
    PTC: 'Private limited',
    OPC: 'One person company',
    GOI: 'Central government company',
    SGC: 'State government company',
    NPL: 'Non-profit company',
    PLN: 'Nidhi company',
    FTC: 'Foreign subsidiary (private)',
    FLC: 'Foreign company (public)',
    GAP: 'Guarantee and association (public)',
    GAT: 'Guarantee and association (private)',
    ULL: 'Unlimited liability (public)',
    ULT: 'Unlimited liability (private)',
  }),
)

export type Result = {
  line: number
  id: string
  kind: 'CIN' | 'LLPIN' | 'Unknown'
  errors: string[]
  listing?: 'Listed' | 'Unlisted'
  state?: string
  year?: string
  companyType?: string
  industry?: string
  registration?: string
}

const yearInIndia = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', year: 'numeric' })

export function indiaYear(date = new Date()) {
  return Number(yearInIndia.format(date))
}

function checkLLPIN(id: string, errors: string[]) {
  const parts = id.split('-')
  if (parts.length === 1) {
    if (/^[A-Z]{3}\d{4}$/.test(id)) {
      errors.push(`Missing hyphen after the first 3 letters. Use ${id.slice(0, 3)}-${id.slice(3)}.`)
    } else {
      errors.push('An LLPIN needs 3 letters, a hyphen at position 4 and 4 digits (AAA-1234).')
    }
    return
  }
  if (parts.length > 2) {
    errors.push('Use exactly one hyphen at position 4, as in AAA-1234.')
    return
  }
  if (!/^[A-Z]{3}$/.test(parts[0]))
    errors.push('The LLPIN prefix must be 3 letters (A–Z) before the hyphen.')
  if (!/^\d{4}$/.test(parts[1]))
    errors.push('The LLPIN must end in exactly 4 digits after the hyphen.')
}

const idShape = /^(?:[A-Z]{3}-?\d{4}|[A-Z]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6})$/i
const joinedIds = /^(?:[A-Z]{3}-\d{4}|[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}){2,}$/i

function hasMultipleIds(value: string) {
  if (!/[,;|\s]/.test(value)) return value.length >= 16 && joinedIds.test(value)
  const tokens = value.split(/[,;|\s]+/).filter(Boolean)
  if (tokens.length < 2) return false
  // A space can also be a typo inside a single CIN. Be stricter for spaces.
  return /[,;|\t]/.test(value)
    ? tokens.some((token) => idShape.test(token))
    : tokens.every((token) => idShape.test(token))
}

// Preserve invalid text and line numbers for correction. Never coerce Unicode
// lookalikes with toUpperCase() before checking for non-ASCII input.
export function checkLine(raw: string, line = 1, currentYear = indiaYear()): Result {
  const value = raw.trim()
  const errors: string[] = []
  const result: Result = { line, id: value, kind: 'Unknown', errors }
  if (!value) {
    errors.push('Enter a CIN or LLPIN.')
    return result
  }
  if (value.length > 64) {
    errors.push(
      `Found ${value.length} characters. Use one 21-character CIN or 8-character LLPIN per line.`,
    )
    return result
  }
  // Handle misplaced column separators before looking for multiple identifiers.
  // Unicode substitutions still get the unsupported-character diagnostic below.
  if (/^[A-Za-z]{3}[ ,;|\t]\d{4}$/.test(value)) {
    result.kind = 'LLPIN'
    errors.push('Use a standard hyphen (-) at position 4, as in AAA-1234.')
    return result
  }
  if (hasMultipleIds(value)) {
    errors.push('Separate identifiers with a new line. Paste just one identifier per line.')
    return result
  }
  const bad = value.match(/[^\x20-\x7e]|[,;|]/)
  if (bad) {
    const pos = (bad.index ?? 0) + 1
    errors.push(
      `Unsupported character at position ${pos}. Use A–Z, 0–9 and a standard hyphen (-) for LLPINs.`,
    )
    return result
  }
  const id = value.toUpperCase()
  const cinLike =
    id.length === 21 || /^[LU]\d{4}/.test(id) || /^[A-Z0-9]\d{5}[A-Z]{2}\d{4}/.test(id)
  const llpLike =
    id.length === 8 ||
    /^[A-Z]{3}[-\d]/.test(id) ||
    /^.{0,5}-\d/.test(id) ||
    /^[A-Z0-9]{1,4}-[A-Z0-9]{1,5}$/.test(id)
  result.kind = cinLike ? 'CIN' : llpLike ? 'LLPIN' : 'Unknown'
  const space = id.indexOf(' ')
  if (space >= 0) {
    errors.push(`Remove the space at position ${space + 1}. Identifiers cannot contain spaces.`)
  } else if (result.kind === 'LLPIN') {
    checkLLPIN(id, errors)
  } else if (result.kind === 'Unknown') {
    errors.push(
      `Unrecognized format (${id.length} characters). Use a 21-character CIN starting with L or U, or an LLPIN like AAA-1234.`,
    )
  } else if (id.length !== 21) {
    errors.push(
      `A CIN needs 21 characters. Found ${id.length} (${Math.abs(21 - id.length)} ${id.length < 21 ? 'missing' : 'extra'}).`,
    )
  } else {
    const [industry, stateCode, year, typeCode, registration] = [
      id.slice(1, 6),
      id.slice(6, 8),
      id.slice(8, 12),
      id.slice(12, 15),
      id.slice(15),
    ]
    const state = regions.get(stateCode)
    const companyType = companyTypes.get(typeCode)
    if (!/^[LU]/.test(id)) errors.push('Position 1 must be L (listed) or U (unlisted).')
    if (!/^\d{5}$/.test(industry)) errors.push('Industry code (positions 2–6) must be 5 digits.')
    if (!/^[A-Z]{2}$/.test(stateCode)) errors.push('State code (positions 7–8) must be 2 letters.')
    else if (!state) errors.push(`Unknown state code “${stateCode}” at positions 7–8.`)
    if (!/^\d{4}$/.test(year)) errors.push('Incorporation year (positions 9–12) must be 4 digits.')
    else if (+year < 1850 || +year > currentYear)
      errors.push(
        `Incorporation year ${year} is outside the supported range of 1850–${currentYear}.`,
      )
    if (!/^[A-Z]{3}$/.test(typeCode))
      errors.push('Company type (positions 13–15) must be 3 letters.')
    else if (!companyType) errors.push(`Unknown company type “${typeCode}” at positions 13–15.`)
    if (!/^\d{6}$/.test(registration))
      errors.push('Registration number (positions 16–21) must be 6 digits.')
    if (!errors.length) {
      result.listing = id[0] === 'L' ? 'Listed' : 'Unlisted'
      Object.assign(result, { industry, state, year, companyType, registration })
    }
  }
  if (!errors.length) result.id = id
  return result
}
