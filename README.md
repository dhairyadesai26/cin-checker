# CIN & LLPIN Checker

[Check one identifier](https://dhairyadesai26.github.io/cin-checker/) · [Open the bulk checker](https://dhairyadesai26.github.io/cin-checker/#checker)

An independent take-home project for FileSure. Check a mixed list of Indian Corporate Identity Numbers (CINs) and Limited Liability Partnership Identification Numbers (LLPINs) in a browser. No account or API key is needed.

## Try it

Choose a CIN or LLPIN example on the home page, or enter an identifier and press **Check**. The result shows decoded fields or specific corrections. Press Escape to edit the identifier.

For a batch, paste multiple lines on the home page or open **Bulk checker**. Try this list, then choose **Check identifiers** or press Ctrl/⌘ + Enter.

```text
L17110MH1973PLC019786
AAA-1234
U62013MH2023PTC411571
L74999TZ1984PLC001456
L17110MH 1973PLC019786
AAB1234
```

The first four rows pass the format check. Filter to **Invalid** and choose **Edit line 5** to select the faulty line in the original text. Remove the extra space after MH. Line 6 needs a hyphen after AAB. Checking again refreshes the results. **Export CSV** includes all pages of the active filter.

- Entries stay in input order. Blank lines are skipped. Repetitions are intentional and keep their original line numbers.
- Import appends UTF-8 plain text or single-column CSV. The CSV reader skips a first row named CIN, LLPIN, CIN/LLPIN, Identifier or Identifiers. Line numbers refer to the editable text after import.
- Input limits are 100,000 non-empty entries, 3,000,000 text code units and 3 MB per file. Oversized files and pastes receive a visible error.
- The editor splits long lists into sections of 500 lines. Use the arrows under the editor to browse them. **Check all identifiers** processes every section. **Edit line** opens the right section and selects the original line.
- The example diagram switches between CIN and LLPIN. The format guide lists every supported region and company type. The theme switch is the only preference saved by the app.

## What a valid result means

A valid result means the input matches this tool's format and code rules. It does not establish that a registration exists, is active, or still has the same particulars. Check the [MCA register](https://mcacdm.nic.in/company-master-details) for those questions.

| CIN positions | Example | Meaning and rule |
| --- | --- | --- |
| 1 | L | L for listed, U for unlisted |
| 2–6 | 17110 | Five industry digits |
| 7–8 | MH | A supported regional code, here Maharashtra |
| 9–12 | 1973 | Four digits, from 1850 through the current year in India |
| 13–15 | PLC | A supported company type, here public limited |
| 16–21 | 019786 | Six registration digits including any leading zeroes |

The year floor is a plausibility policy based on the start of joint stock company legislation in India. Industry and registration fields are checked for shape only. No assumption is made about whether a serial has been issued or whether a particular combination of otherwise recognized fields exists. Codes can change, and uncommon legacy records outside the supported table need manual review.

An LLPIN has three ASCII letters, a literal hyphen, then four digits. It identifies an LLP. The state and incorporation year cannot be inferred from that serial. Corporate listing status is inapplicable. The checker trims outer whitespace, accepts either letter case and rejects internal spacing, Unicode lookalikes and substituted punctuation.

## Local development

Use Node.js 24 or newer and npm.

```sh
npm ci
npm run dev
```

```sh
npm test
npm run bench
npm run build
npm run preview
```

The test suite uses Node's native TypeScript support and test runner. The benchmark checks a mixed 100,000-entry input, verifies the last page and counts the rows in the exported file. It measures local parser and export work. Network traffic, UI rendering, service uptime and simultaneous visitors are outside this benchmark.

### Validation and browser tests

The [edge tests](tests/edges.test.mjs) exercise every supported region and ownership code, all unsupported alphabetic region and ownership combinations, and printable ASCII substitutions at each position of the two sample identifiers. They also cover Unicode lookalikes, numeric bounds, combined identifiers, invalid CSV rows and formula-like cells. [Editor tests](tests/editor.test.mjs) check decoding, line numbers and edits across section boundaries.

To run the optional [Chromium tests](tests/browser.cjs) after building, install Playwright locally. It is only used for browser tests.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node --test tests/browser.cjs
```

Set `CHROME_PATH` to use an existing Chromium executable. The suite serves the production files from `dist/` through Playwright's request handler. It checks clipboard denial, slow and failed imports, worker failures, stale replies, download retries, narrow screens and a full 100,000-entry check, edit and export.

## Implementation

- [Navigation](src/Site.tsx) uses hash links so the page works on a static host. The bulk editor stays mounted when you visit Home, preserving the draft, results and filters until you clear or reload. A new paste on Home cannot overwrite an open batch. Identifiers are never placed in the URL.
- The [home page](src/Landing.tsx) and [single check](src/QuickCheck.tsx) use the same validation function as the batch worker. The sample report is computed from the [editor's example list](src/examples.ts).
- [Identifier rules](src/domain/identifiers.ts) contain the code maps, India-local year and field-level checks. A malformed CIN of the correct length can report several errors together. Invalid rows withhold decoded facts.
- [Batch processing](src/domain/batch.ts) separates validation, paging, file parsing and spreadsheet-safe CSV encoding. Quote escaping and a leading apostrophe on formula-like cells reduce the risk of spreadsheet formula execution. Import industry and registration columns as text in spreadsheets to preserve leading zeroes.
- [Web worker](src/worker.ts) retains all checked rows and sends the UI only the active 25-row page. It builds CSV files in chunks. Editing cancels outstanding checks and discards stale results.
- The [editor](src/main.tsx) keeps a [sectioned draft](src/domain/editor.ts) in memory and renders one section in a native text area. [Results](src/Results.tsx) show a table on wide screens and labelled fields on phones.
- The [worker controller](src/useBatch.ts) cancels stale jobs when the input changes. A worker that stops responding times out after 60 seconds. A file read times out after 30 seconds. Failed imports preserve the previous draft and results. A failed download can be retried from the same report.
- [Guide](src/Guide.tsx) uses each segment’s length to calculate both its position and the highlighted slice in the full example. Select a segment with a mouse, touch, Enter or Space. The [CSS](src/style.css) rotates two faces of a key around a shared axis. Reduced motion switches to the selected face immediately.
- React, TypeScript and Vite produce static assets with relative paths. Fonts and icons are bundled. The application has no server-side validator, analytics, third-party scripts or identifier storage. The static host still handles normal page and asset requests.
- [GitHub Pages](https://github.com/dhairyadesai26/cin-checker/tree/gh-pages) serves the contents of the production build. To publish an update, run the tests and build, then deploy the contents of `dist/` with a `.nojekyll` file to the root of `gh-pages`. Never publish local caches, environment files or user lists. For sustained high traffic, select CDN capacity and availability targets based on measured traffic and the host's service limits.

## A regression worth testing

The first separator rule treated any two long runs of characters divided by whitespace as two identifiers. It gave the wrong advice for `L17110MH 1973PLC019786`. The [regression tests](tests/identifiers.test.mjs) distinguish a space inside one CIN from two complete identifiers on the same line. The parser now reports position 9 for that input and reserves the newline advice for distinct identifiers or field separators.

## Research and coverage

- [Ministry of Statistics and Programme Implementation, ASI instructions](https://www.mospi.gov.in/sites/default/files/publication_reports/instruction_for_filling_part-I-II_ASI_Schd16-17.pdf#page=4) and [FIU India, FINGate manual, page 70](https://www.fiuindia.gov.in/pdfs/quicklinks/User_Manual_Reports_FINGate_Portal.pdf#page=70) describe CIN segments and ownership codes. For differing terminology on FLC, the labels follow the statistical manual's public foreign-company category.
- [MCA Form 3 examples](https://www.mca.gov.in/content/mca/global/en/help-faq/faqs/e-filing2/revised-filing-steps-faqs-of-form-3-llp.html) and [LLPIN format notes](https://datagalactica.com/blog/llpin-number-format-check-india) illustrate the LLPIN serial.
- [Gazette of India, July 2023](https://egazette.gov.in/WriteReadData/2023/247131.pdf#page=30) contains OPC and PLN examples. [ICSI’s historical overview](https://www.icsi.edu/Portals/86/Geeta%20Saar/Inaugural_Geeta_saar_vol1_formatted%20on%2010.6.2017.pdf) provides context for 1850.
- [Regional code table](https://bizexpress.in/business-birth-rate/methodology/) and [older state codes](https://ofinlegal.com/tools-calculators/cin-llpin-lookup/) inform the regional mapping. PN, ME and MR map to Maharashtra, TZ to Tamil Nadu, DC to Delhi, UW to Uttar Pradesh and WR to West Bengal. DD and DN retain their historical geographic labels.
- Examples cross-checked against [FileSure](https://www.filesure.in/contact), [Titan’s filing](https://www.titancompany.in/sites/default/files/2025-07/SEnewspaperadwindow.pdf#page=3) and [Ladakh’s SIDCO](https://cdnbbsr.s3waas.gov.in/s395192c98732387165bf8e396c0f2dad2/uploads/2026/10/202610291816992114.pdf).

Geist fonts are distributed under the [SIL Open Font License](public/Geist-LICENSE.txt). Icons use [Lucide](https://lucide.dev/license). The day and night Mumbai harbour panoramas and the bulk editor illustrations were generated with OpenAI image generation and compressed as WebP. The page loads the artwork for the selected theme, with a smaller panorama for phones.
