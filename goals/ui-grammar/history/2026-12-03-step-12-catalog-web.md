---
type: History
title: "Step 12, packages/catalog/web: every file and where it went, and every ledger line that fell"
description: Where each file of packages/catalog/web went in each pull request of step 12, how many importers each move rewrote, each catalog ledger line before and after, what was proven by breaking the code, the build's chunk lists, what was not checked, and what differs from the plan.
from: goals/ui-grammar
---

# packages/catalog/web, 2026-12-03

Step 12's status cell in [PLAN.md](../PLAN.md) is left to the orchestrator. The step is built as about ten pull requests,
each cut from `main` after the one before merges; each adds its section here. The plan is the orchestrator's
`step12-plan.json` (files, keys, laws, risks with the critic's corrections, the order of the pull requests).

## Pull request B: the keys and `Reading/`

On `ui-grammar/step-12-b-reading`, cut at `7ed6612a` (main after pull request 728). Five commits, three of them
code: the pins first, in a commit of their own, then the plan's B0 and B1, then this record, then the fixes two
reviewers asked for (see "After review" below).

### The build before anything moved

`bun run build` in `apps/inventory` at `7ed6612a` (the command `docs/commands.md` names, run for the app alone; `tsc -b`,
`vite build` and the identity step). The browser's chunks, minified size. The four first are the worker's own (Vite
builds the worker as a bundle of its own); the rest are the page's:

- The worker: SheetLayout.rules 13.70 kB; csv 27.09 kB; xlsx 108.30 kB; reader.worker 246.51 kB.
- The page: SessionDecode.rules 0.14; HeldCsv.rules 0.17; rotate-ccw-clock 0.29; result 0.34; Views.component 0.41;
  NotImported.rules 0.46; sparkles 0.54; TablePageSkeleton.component 0.55; PageHeader.component 1.32; itemText 1.52;
  ColumnMatch.hook 1.59; badge 1.61; ReviewStepSkeleton.component 1.83; data-table-records 2.13; SavedProgress.atoms
  2.19; progress 2.19; PastImports.screen 2.30; dialog 2.49; format 2.50; data-table-date-filter 2.88; collapsible 3.09;
  MatchStep.screen 3.36; ProposedValue.component 4.24; alert-dialog 4.56; ListTable.component 5.13;
  data-table-sort-menu 5.94; ActivityPage.screen 6.51; TableSkeleton.component 7.40; PeoplePage.screen 8.43;
  data-table-toolbar 9.65; ResultStep.screen 9.66; SavedProgress.rules 11.12; data-table-filter-menu 13.67;
  data-table-slider-filter 15.77; Otlp.layer 15.92; Workspace.component 17.55; PhoneDrawer.component 31.51; data-table
  31.96; data-table-view-options 33.09; dropdown-menu 34.64; Csv 38.59; browserClient 40.66; ReviewDraft.atoms 48.39;
  ItemsPage.screen 51.72; sortable 56.50; ImportPage.screen 57.25; calendar 71.96; Imports.atoms 72.47;
  NotSet.component 101.86; ReviewStep.screen 259.07; index (the first download) 1,402.10 kB.

55 chunks in all. The plan's figures from step 11 (csv 27.08, xlsx 108.16, reader.worker 244.52, ReviewStep 258.65)
are older: the pull requests merged since grew them a little.

### What was built

0. **The pins** (`test(catalog-web): pin the reader wire's encoded shapes and descriptions`). The wire's schemas
   have no identifier, so the pins hold what they have: `ChunkCrossing.test.ts` gained "the reader wire's schemas",
   the encoded shape of `BrowserFile` (the `File` itself), `ReaderProgress` (a null and a counted total),
   `WorkbookDetails` and `ReaderWorkbook` (a workbook, and `null` for none), `StagedRows` (an absent `shown` left out)
   and `ReaderCause` (`[{"_tag":"Fail","error":{...}}]`), each decoded and written back, and the description of each
   of the six. `ReadRequest`'s shape was pinned already. They passed on the flat `internal/protocol.ts`, and pass
   unchanged after the split. Proven by breaking once: `ReaderProgress`'s description shortened and its `rowsAbout`
   made `OptionFromUndefinedOr`, both tests failed (2 of 9); `ReaderWorkbook` made `OptionFromUndefinedOr`, the shape
   test failed (1 of 9).
1. **The keys** (`B0`). `package.json` gains `./*.screen`, `./*.atoms`, `./*.runtime`, `./*.rules` and `./*.state`
   beside `./*.component` and the exact keys, which stay in the pattern-keys ledger until their last reader moves.
   `bun run imports:fix` rewrote 30 test files that read those kinds by a relative path to read them by key (74 lines,
   among them four dynamic `import()`s in `TabRows.test.ts`, whose `notLoaded` labels were made to say the same key);
   `bun run beep laws encoded --write` found nothing to change. No ledger line moved. catalog-web's tests (604) and
   `check:changed` passed.
2. **`Reading/`** (`B1`). Where each file went:
   - `internal/spreadsheet/index.ts` is `Reading/Spreadsheet.rules.ts` (R082): `readSpreadsheet` and the types
     `ReadProgress`, `ReadSpreadsheetInput`; its `import("./read.ts")` is `import("./SpreadsheetReader.rules.ts")`, so
     the reader stays a chunk of its own.
   - `internal/spreadsheet/read.ts` is `Reading/SpreadsheetReader.rules.ts` (R098); its three lazy imports name
     `./Xlsx.rules.ts` (two) and `./Csv.rules.ts`.
   - `internal/spreadsheet/csv.ts` is `Reading/Csv.rules.ts` (R094), and `xlsx.ts` is `Reading/Xlsx.rules.ts` (R099).
     `pieceChars`, a literal constant, is `Reading/Csv.data.ts`: `laws block-files` refused it in a rules file and
     named the data file. The reader imports it from there statically (it imports nothing), so the CSV chunk is still
     fetched only for a CSV.
   - `internal/protocol.ts` is seven files; git sees it deleted. `Reading/values/BrowserFile.value.ts` (with the
     private `DrawnFile`), `ReadRequest.value.ts`, `WorkbookDetails.value.ts` (with `ReaderWorkbook`),
     `ReaderProgress.value.ts`, `ReaderCause.value.ts`, `StagedRows.value.ts`, and `Reading/Reader.rules.ts`
     (`ReadMessage`, a `Data.taggedEnum` as before, and `isLast`). `PlainHead` is gone: `ReadMessage.Head` says
     `StagedHead.Encoded`, and so does its one other reader, `UploadOwner.test.ts`.
   - `internal/reader.worker.ts` is `Reading/Reader.main.ts` (R086) and exports nothing. `throttleProgress` and the
     worker's `crashedSentence` are in `Reader.rules.ts`; `throttleProgress` now takes `{ sample, post }`, and the worker
     hands it its own `post` (`self.postMessage`).
   - From `Upload.atoms.ts`, the spawn is `Reading/Reader.browser.ts`: `reader` (a function that answers a `Stream`),
     with `stopped`, `encodeStopped` and `encodeUnloaded` private. The page's own sentence for a stopped worker, which
     was a second `crashedSentence`, is `stoppedSentence` in `Reader.rules.ts`. Both sentences read as before, byte for
     byte: "\"<file>\" could not be read. Try again, and reload the page if it keeps happening." from the worker, and
     "\"<file>\" could not be read. Reload the page and choose it again." from the page.
   - The worker's address is `new Worker(new URL("./Reader.main.ts", import.meta.url), { type: "module", name:
     "spreadsheet-reader" })` in `Reader.browser.ts`, the one expression Vite reads, beside the file it names;
     `apps/inventory/vite.config.ts`'s `optimizeDeps.entries` names `../../packages/catalog/web/src/Reading/Reader.main.ts`.
   - The tests `ReaderWorker`, `readSpreadsheet`, `readInPieces`, `readerWarnings`, `csvDifferential`, `xlsxParity`,
     `fixtureLoader` and `ChunkCrossing` are under `test/Reading/` (git renames, R052 to R099), with their fixture
     addresses `../fixtures/`, `../support/`, `../xlsxCorpus.ts`, `../csvCorpus.ts` and `../xlsxParityCases.ts`.
   - `beep.modules` is `Items`, `Notices`, `Reading`, `Review`, `Upload`.

   Imports run one way: `Reader.main` and `Reader.browser` read `Reader.rules` and the values; `Reader.rules` reads
   types only; the values read nothing of the module but `ReadRequest` reading `BrowserFile`. `bunx fallow architecture
   --cycles` finds no cycle.

   Readers rewritten, each once to its final key:
   - `./Spreadsheet` went for `@inventory/catalog-web/Reading/Spreadsheet.rules`: 7 lines in 5 files
     (`test/support/files.ts`, `readerWarnings`, `readSpreadsheet` twice, `readInPieces` twice, and the app's
     `test/server/support/files.ts`).
   - `./SpreadsheetCsv` went for `Reading/Csv.rules`: `csvDifferential` and the app CLI's `Parity/Record.command.ts`.
   - `./SpreadsheetXlsx` went for `Reading/Xlsx.rules`: `xlsxParity` and `Parity/Record.command.ts`.
   - `protocol.ts` had 9 importers: `Imports.atoms.ts` (the two value files), `Upload.atoms.ts`, `Upload.state.ts`
     (`ReaderProgress`), the reader and the worker, and the tests `ChunkCrossing`, `ReaderWorker`, `UploadOwner` and
     `UploadRetries`. Tests read `Reader.rules` by key (the rules kind is open) and the values by a relative path (the
     value kind stays closed to catalog-web, as nothing outside reads one).
   - The strings the type-check does not read: `ReaderWorker.test.ts`'s `vi.doUnmock`/`vi.doMock` (three, now
     `../../src/Reading/Csv.rules.ts`) and its `import()` of the worker (now `../../src/Reading/Reader.main.ts`; the
     throttle case no longer imports the worker, since it tests `Reader.rules`); `UploadOwner.test.ts`'s stand-in event
     names `Reader.main.js`; the `runs` exception (`Failures.check.ts`) names `Reading/Reader.main.ts` and the
     `native-arrays` exception (`IdiomRules.check.ts`, 3 places) `Reading/SpreadsheetReader.rules.ts`.
   - Documents: `docs/laws.md` (the runs exception), `docs/patterns.md` (`@inventory/catalog-web/Reading/Spreadsheet.rules`),
     `docs/review-table.md` and the observability reference of the effect-first skill (`ReaderCause`'s file). Left as
     written: `docs/qa/QA.md` and the decision of 2026-12-01 on a renamed workbook part, which say what was true on
     their day, and the generic `import("./csv.ts")` examples in `Chunk.browser.ts` and that reference.
   - `rg` for `internal/spreadsheet`, `internal/protocol`, `reader.worker`, `catalog-web/Spreadsheet` and `PlainHead`
     over the repository finds only those records. The first search left out the eight moved tests' old paths; the
     review found five places still naming them (see "After review"), now re-pointed. `git grep` for
     `test/<name>.test` of the eight, outside `test/Reading/`, now finds only records: `BRIEF-xlsx.md`, the
     module-taxonomy research, `goals/defaults-at-boundaries/VERDICTS.md` and `goals/test-services/PLAN.md` (a
     `PLAN.md`, which a code branch may not edit).

### The ledger lines

| Ledger | Before | After | What |
| --- | --- | --- | --- |
| block-files | 80 lines, 144 places | 74, 138 | `protocol`, `reader.worker` and the four `spreadsheet/*` fall |
| pattern-keys | 29 | 26 | the three `spreadsheet/*` keys fall |
| words | 14 lines, 29 places | 12, 27 | `Upload.atoms.ts` and `reader.worker.ts` (`crashedSentence`) fall |
| module-folders | 93 | 85 | the eight moved tests fall |
| unchecked | 22 lines, 100 places | 22, 100 | four re-keyed with the renames: `Reader.main` 2, `Csv.rules` 5, `SpreadsheetReader.rules` 1, `Xlsx.rules` 3 |
| test-asserts | 32 lines, 119 places | 32, 119 | `test/Reading/ReaderWorker` 1 and `test/Reading/readSpreadsheet` 2, re-keyed |

The defaults baseline: `internal/reader.worker.ts` `[1, 0, 0, 0]` is `Reading/Reader.main.ts` (the `crash` message's
`O.match`, which stays in the worker); `Upload.atoms.ts` `[3, 0, 0, 0]` is `[1, 0, 0, 0]` (`cancel`'s `O.match`), and the
one carried line is `Reading/Reader.browser.ts` `{ "held": [2, 0, 0, 0], "from": ["packages/catalog/web/src/Upload.atoms.ts"] }`
(the two `O.match`es of `stopped`, unchanged). 3 in all, as before. `laws defaults` says two other files hold fewer
places than their lines (`apps/inventory/src/web/Workspace.component.tsx`, `packages/catalog/host/src/internal/importRows.ts`);
they are other packages' and were left for their owners.

### What was proven

Each by breaking the code once and seeing the tests fail, then putting it back:

- The worker's address spelled `./Reader.mian.ts`: the new `test/Reading/ReaderStart.test.ts` failed. With its exact
  address check taken out as well, its second check (the address is one of the source's `*.main.ts` files, as Vite
  finds them) failed alone. `isLast` no longer ending the stream: it timed out.
- `stoppedSentence` shortened: `UploadOwner.test.ts`'s "stopped with an error" failed (it now reads the whole Failed
  state with the sentence; before, it read only that the upload failed).
- The worker's `crashedSentence` shortened: 2 of `ReaderWorker.test.ts`'s cases failed.
- Each of the two `vi.doMock` strings misspelled: the case of a missing CSV chunk, then the case of a broken one,
  failed. So both mocks are live under their new path.
- The worker handing `throttleProgress` a `post` that drops the message: the first worker case failed, since it now
  reads that progress reached the page before the head.
- The lazy imports: `import("./SpreadsheetReader.rules.ts")` misspelled, every reading test failed; the workbook
  reader's import misspelled, 21 failed; the CSV reader's, 23.
- `pieceChars` set to 0: `readInPieces`' progress case failed.

Run after B1: the laws of the plan (block-files, defaults, words, pattern-keys, module-folders, unchecked,
test-asserts, runs, native-arrays, atom-builds, atom-names, component-names, props-types, fast-refresh, event-props,
literal-aliases, unions, schema-types, imports, dual, tags, readonly), catalog-web's type-check, lint and tests (68
files, 605 tests), the app's type-check (its `cli` project with the parity command among them) and fast tests (48
files, 238), the repository CLI's tests (140 files, 2,076), `fallow architecture --cycles`, and `check:changed` (84
tasks).

### The build after

`bun run build` in `apps/inventory` at `5bc55897`: 55 chunks, as before. What changed:

- The worker's chunks are named for their files: `csv` 27.09 is `Csv.rules` 27.06 kB (`pieceChars` left it), `xlsx`
  108.30 is `Xlsx.rules` 108.30 kB, `reader.worker` 246.51 is `Reader.main` 245.86 kB (the protocol's page-only parts
  are no longer in it). Each is still its own file: the worker loads `Csv.rules` for a CSV and `Xlsx.rules` for a
  workbook, and both name `Reader.main` as the chunk they share.
- `ImportPage.screen` 57.25 is 58.28 kB and `Imports.atoms` 72.47 is 71.39 kB: the reader's wire (`ReadRequest`,
  `ReaderProgress`, `ReaderCause`, `StagedRows`, `ReadMessage`) was one module with the two values `Imports.atoms.ts`
  reads, and so sat in the shared `Imports.atoms` chunk; split, the parts only the upload reads go with
  `Upload.atoms.ts` into the import page's chunk. About 1 kB moved; nothing joined the first download.
- `index` 1,402.10 is 1,402.11 kB, `ReviewDraft.atoms` 48.39 is 48.40 and `ReviewStep.screen` 259.07 is 259.06 kB;
  every other chunk has the size it had.

Read in the chunks: the worker's address (`Reader.main-<hash>.js`) and "Reload the page and choose it again" are in
`ImportPage.screen`, as the spawn was before; "Try again, and reload the page if it keeps happening" is in
`Reader.main`; `Spreadsheet.readCsv` is only in `Csv.rules`.

### Not checked

- Not seen on screen: no dev server was given to this builder, which may not start one. What to look at is in the
  hand-back to the orchestrator: a CSV and an XLSX upload on a cold dev server and in a build served by preview,
  a workbook of several sheets, Cancel during a read.
- `bun run check` (the full check) was not run: `check:changed` before each commit, CI as the full gate. The app's
  slow tests (the stack test reads `test/server/support/files.ts`, rewritten here) were not run; that file passes the
  type-check.
- The Vite dev server's dependency scan of the new `optimizeDeps` entry was not run; the path names a file that is
  there.
- `main` moved while this was built (pull requests 735 to 742, among them a change to `Upload.atoms.ts`'s
  `startedAs` and to the defaults baseline). `git merge-tree` of this branch with `origin/main` at `3a319dfd`
  reports no conflict; the merged tree was not type-checked or tested here.

### What differs from the plan

- The data key is not opened. The plan's B0 adds six keys; the decision of 2026-11-30 on what a slice's web package
  opens adds a key "only when something outside the package reads a file of that kind", and nothing outside
  catalog-web reads one of its data files today (`./Keys`, the one exact key to a data file, has no reader). It opens
  with the first such reader, Activity's data files in pull request C. Each of the other five kinds has a file read
  from outside, which is what the decision asks, but not all through the new key: only rules is read by its pattern
  (the parity command and the app's `test/server/support/files.ts`). Screen, atoms, runtime and state are read
  through their exact keys today (`./ImportPage`, `./Imports`, `./Catalog`, `./UploadMachine` and the rest), which
  move to the pattern as their files move in the later pull requests. (`AtomBuilds.test.ts` names
  `@inventory/catalog-web/Catalog.runtime` only as a string the law's test reads, not as an import.)
- The pins are a commit of their own before B0, so they pass on the files as they were.
- `pieceChars` went to `Reading/Csv.data.ts`; the plan kept it in `Csv.rules.ts`, which `laws block-files` refuses.
- `ChunkCrossing.test.ts` and `ReaderWorker.test.ts` read `Reader.rules` by key, since `./*.rules` is open; the plan
  said the tests read by relative path, which `laws imports` refuses for an open kind.
- A new test, `test/Reading/ReaderStart.test.ts`, holds the worker's address: nothing tested it before.
- `UploadOwner.test.ts` reads the whole Failed state of a stopped worker, so `stoppedSentence` is held byte for byte.
- `throttleProgress`'s test now calls it from `Reader.rules` with a spy, and the first worker case reads that the
  worker's progress reaches the page, so the worker's own `post` stays held.
- `protocol.ts` is seen by git as deleted, not renamed: no piece kept half of it. Its one ledger line (block-files)
  falls, so nothing needed to follow it.

### After review

Two reviewers read the build. What each finding came to:

- **Five places still named the moved tests' old paths** (both reviewers). Real: `docs/standards/errors.md` (twice,
  `ReaderWorker.test.ts`), `docs/patterns.md` (`readSpreadsheet.test.ts`, `csvDifferential.test.ts`) and the doc
  comment of `apps/inventory/cli/src/commands/Parity/Record.command.ts` now say `packages/catalog/web/test/Reading/`.
- **`docs/architecture.md` said catalog-web opens only `./*.component`.** Real: it now names the six kinds, says the
  exact keys stay in `ledgers/pattern-keys.json` until each file's last reader moves, and that data opens with the
  first data file read from outside.
- **`Spreadsheet.rules.ts` named `Reader.browser.ts` as the worker that calls it.** Real: neither side of the worker
  reads it. The comment now says the worker (`Reader.main.ts`) reads `SpreadsheetReader.rules.ts` itself, and this
  door is for the tests and the app's server-side test support.
- **`unchecked.json` was out of the writer's order.** Real: the four `Reading/` lines now sit where `Order.String`
  puts them (after `ItemsPage.screen.tsx`, before `ReviewDraft.atoms.ts`; `Csv.rules`, `Reader.main`,
  `SpreadsheetReader.rules`, `Xlsx.rules`). Same 22 lines and 100 places.
- **Three comment lines past 120 columns after the path changes.** Real: `Upload.atoms.ts` (the `StagedRows`
  comment), `Spreadsheet.rules.ts` and `Csv.rules.ts` are rewrapped. `Csv.rules.ts`'s header line was 127 columns on
  `main` too; it is now within 120. The other long lines in these files were long on `main` and are left.
- **Two history sentences said more than the code** (`encoded --write`, and how the five kinds are read from
  outside). Corrected above.
- **The commit count and the merge check.** Corrected above. `git merge-tree` of this branch with `origin/main` at
  `9eedd7f7` reports no conflict; the merged tree was not type-checked or tested.
- **`./*.rules` also opens `SpreadsheetReader.rules`, `Csv.rules` and `Xlsx.rules` from outside.** Held as it is: the
  decision of 2026-12-03 on `main` since this branch was cut ("in a pattern-key package, private is a kind the
  package does not open") makes a file's surface follow its kind, and rules is open. A static
  import of `SpreadsheetReader.rules` from outside would skip the lazy door's chunk, though CSV and XLSX would stay
  lazy; nothing outside imports it. When `main` comes in, its decision that a null key closes each `internal/`
  folder will want `"./internal/*": null` here; that belongs to public-surface's step 12 or the merge, not to this
  pull request.
- **`throttleProgress` keeps state (`let last`) and posts, yet sits in a rules file.** Held for pull request B: the
  plan put it in `Reader.rules.ts`, the laws pass and the behaviour is the same. Whether a stateful helper belongs in
  the rules kind, or in `Reader.main.ts`, is raised with the orchestrator.

No behaviour changed in this commit (comments, documents and the order of a ledger's lines), so no test was broken
for it; `check:changed` passed before it.

### The screen check of pull request B

Done by the orchestrating session after the review, with `main` merged in. Seen in the headless browser at 1440 px
on a dev server of this branch (port 5177, plain Vite, a fresh local database, Vite's cache of dependencies removed
first, so a cold start).

- "Use items_messy.csv" on the first screen reached the review: Needs a decision 24, Cannot import 21, Ready 155,
  All 200, "Import 155, skip 45". Before the press the page had asked for `Reader.browser.ts`, `Reader.rules.ts` and
  the value files only; `Reader.main.ts`, `SpreadsheetReader.rules.ts` and `Csv.rules.ts` were asked for after it,
  and `Xlsx.rules.ts` not at all.
- Chose `sheets.xlsx` (the test fixture with several sheets): the Match step opened, "sheets.xlsx · 4 of 15 fields
  matched", "Review 6 rows"; `Xlsx.rules.ts` was asked for and `Csv.rules.ts` was not.
- Chose `password.xlsx`: the page stayed on Upload and said "This file could not be read. "password.xlsx" is
  protected with a password, so it cannot be read. Open it in Excel, remove the password (File > Info > Protect
  Workbook > Encrypt with Password, then clear it), save, and choose it again."
- No page error and no console error but the failed WebSocket of the live read.

The build (`bun run build` in `apps/inventory`, exit 0) holds the three as files of their own: `Csv.rules` 27.06 kB,
`Xlsx.rules` 108.10 kB, `Reader.main` 245.87 kB.

Not seen on screen: an upload in the built app. `vite preview` serves the build, but its Worker has no binding to
the model's Worker and answers 500, so the page could not be used; the step's close asks for that proof again.
Also not seen: Cancel during a read (the samples read too fast to press it), the sheet chooser, phone width.
