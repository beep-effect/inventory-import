---
type: History
title: "Step 12, packages/catalog/web: every file and where it went, and every ledger line that fell"
description: Where each file of packages/catalog/web went in each pull request of step 12, how many importers each move rewrote, each catalog ledger line before and after, what was proven by breaking the code, the build's chunk lists, what was not checked, and what differs from the plan.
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

## Pull request G: the draft's files and its queue of review acts to `Draft/`

On `ui-grammar/step-12-g-draft`, cut at `d662a41e` (main after pull request 769). Six commits: the plan's G1
(`b80125bc`), its G2 (`14ff4cdf`), the first record of them, then G4 (`887b0906`), G3 (`b93b054d`) and the record of
those two ("G4 and G3", below). `ReviewDraft.atoms.ts` and `LiveReview.atoms.ts` stay where they are (pull request
F's), and the editor's forms are untouched (another session's change to `@inventory/form`).

### The build before anything moved

`bun run build` in `apps/inventory` at `d662a41e`, exit 0. The browser's 55 chunks, in kB:

- The reader's Worker: `SheetLayout.rules` 13.59, `Csv.rules` 27.06, `Xlsx.rules` 108.10, `Reader.main` 245.87.
- The page: `SessionDecode.rules` 0.14, `HeldCsv.rules` 0.17, `rotate-ccw-clock` 0.29, `result` 0.34,
  `Views.component` 0.41, `NotImported.rules` 0.46, `sparkles` 0.54, `TablePageSkeleton.component` 0.55,
  `PageHeader.component` 1.32, `itemText` 1.52, `ColumnMatch.hook` 1.61, `badge` 1.61,
  `ReviewStepSkeleton.component` 1.83, `data-table-records` 2.13, `SavedProgress.atoms` 2.19, `progress` 2.19,
  `PastImports.screen` 2.30, `dialog` 2.49, `format` 2.50, `data-table-date-filter` 2.88, `collapsible` 3.09,
  `MatchStep.screen` 3.36, `ProposedValue.component` 4.24, `alert-dialog` 4.56, `ListTable.component` 5.13,
  `data-table-sort-menu` 5.94, `ActivityPage.screen` 6.51, `TableSkeleton.component` 7.40, `PeoplePage.screen` 8.61,
  `data-table-toolbar` 9.65, `ResultStep.screen` 9.66, `SavedProgress.rules` 11.12, `data-table-filter-menu` 13.67,
  `data-table-slider-filter` 15.77, `Otlp.layer` 15.91, `Workspace.component` 17.67, `PhoneDrawer.component` 31.51,
  `data-table` 31.96, `data-table-view-options` 33.08, `dropdown-menu` 34.66, `Csv` 38.59, `browserClient` 40.66,
  `ReviewDraft.atoms` 48.52, `ItemsPage.screen` 51.57, `sortable` 56.50, `ImportPage.screen` 58.28,
  `Imports.atoms` 71.49, `calendar` 71.96, `NotSet.component` 101.85, `ReviewStep.screen` 259.07, `index` 1,413.01.

The Worker's own bundle (`dist/inventory/index.js`, 6,289.58 kB) and its database chunks are not the browser's and
did not change.

### What was built

Every move is a `git mv`, so each file keeps its history; the paths are under `packages/catalog/web/`.

G1, the draft's transition files, its kept rows and its lines:

| Was | Is now | Git |
| --- | --- | --- |
| `src/internal/draftConfirm.ts` | `src/Draft/DraftConfirm.rules.ts` | rename |
| `src/internal/draftEvents.ts` | `src/Draft/DraftTransition.rules.ts` | rename, 96% |
| `src/internal/draftHolds.ts` | `src/Draft/DraftHolds.rules.ts`, its three constants in `DraftHolds.data.ts` | rename |
| `src/internal/draftLines.ts` | `src/Draft/DraftLines.rules.ts`, its shapes in `values/` | rename |
| `src/internal/draftNaming.ts` | `src/Draft/DraftNaming.rules.ts` | rename |
| `src/internal/draftParts.ts` | `src/Draft/DraftParts.rules.ts` | rename |
| `src/internal/draftPictures.ts` | `src/Draft/DraftPictures.rules.ts` | rename |
| `src/internal/draftPresses.ts` | `src/Draft/DraftPresses.rules.ts` | rename |
| `src/internal/draftSaves.ts` | `src/Draft/DraftSaves.rules.ts` | rename |
| `src/internal/draftSends.ts` | `src/Draft/DraftSends.rules.ts` | rename |
| `src/internal/leftOver.ts` | `src/Draft/LeftOver.rules.ts`, `linesAtOnce` in `LeftOver.data.ts` | rename, 79% |
| `src/internal/storedWaiting.ts` | `src/Draft/StoredWaiting.rules.ts`, its nine shapes in `values/` | rename, 58% |
| `src/UndoStays.rules.ts` | `src/Draft/UndoStays.rules.ts` | rename |

The new value files of G1, in `src/Draft/values/`, one for each exported shape: `Asked`, `LineAction`,
`LinesAction`, `LineGroup` (from `draftLines.ts`), and `StoredDecision`, `StoredSeveral`, `StoredSide`,
`StoredLine`, `OlderClosed`, `OlderHold`, `OlderHeld`, `WaitingEntry`, `StoredWaiting` (from `storedWaiting.ts`).
`Asked` is now a `LiteralKit` with its encoded side declared, as the schema-types law asks of a new file.

The nine sentence builders of `leftOver.ts` are named `...Sentence` (`decisionSentence`, `mineSentence`,
`sideSentence`, `refusedSentence`, `lineSentence`, `matchSentence`, `takeBackSentence`, `namedSentence`,
`rowsSentence`): each builds a sentence, so it is a rule, not a table of words; what each says is unchanged.

G2, the queue of review acts:

| Was | Is now | Git |
| --- | --- | --- |
| `src/internal/QueuedReviewAct.schema.ts` | split into `src/Draft/values/`: `QueuedReviewAct`, `QueuedCommand`, `ReviewActEntry` (with `ReviewActState`, `ActWaiting`, `ActSent`, `ActHeld`, `ActNotSaved`), `Retry` (with `RetryKind`, `RetryHold`, `RetryDrop`, `RetrySend`), `Outcome`, `ReviewActSend`, `StoredReviewQueue` | git pairs it with `ReviewActEntry.value.ts`, 65% |
| `src/internal/retryQueuedReviewAct.ts` | `src/Draft/RetryQueuedReviewAct.rules.ts` | rename |
| `src/internal/reviewActOutcome.ts` | `src/Draft/ReviewActOutcome.rules.ts` | rename |
| `src/internal/reviewActQueue.ts` | `src/Draft/ReviewActQueue.rules.ts` | rename |
| `src/internal/reviewActStorage.ts` | `src/Draft/ReviewActStorage.rules.ts` | rename |
| `src/internal/reviewHistoryAct.ts` | `src/Draft/ReviewHistoryAct.rules.ts` | rename |
| `src/internal/reviewPressAct.ts` | `src/Draft/ReviewPressAct.rules.ts` | rename |
| `src/internal/sendQueuedReviewAct.ts` | `src/Draft/SendQueuedReviewAct.rules.ts` | rename |

The two tagged errors stay beside the code that fails with them: `QueuedActRefused` in
`SendQueuedReviewAct.rules.ts`, `ReviewQueueNotKept` in `ReviewActStorage.rules.ts`.

Tests moved with their subject to `test/Draft/`: in G1 `LeftOver`, `StoredWaiting`, `UndoStays`, `TakenBackWords`,
`DraftLines`, `DraftPicks`; in G2 `QueuedReviewAct`, `ReviewActOutcome`, `ReviewActQueue`, `ReviewActStorage`,
`ReviewHistory`, `ReviewPressAct`, `RefusedStorage`. New: `test/Draft/DraftShapes.test.ts` and
`test/Draft/DraftHolds.test.ts` (see "What was proven"). `package.json`'s `beep.modules` gains `Draft`.

Importers, each rewritten once to its final path or key:

- G1: 15 files outside the moved ones: `Draft.atoms.ts`, `Draft.rules.ts`, `LiveReview.atoms.ts`,
  `MatchNotices.atoms.ts`, `Notices/Notices.rules.ts`, `ResultStep.screen.tsx`, `ReviewDraft.atoms.ts`,
  `ReviewStep.screen.tsx`, and the tests `Draft.state`, `DraftServer`, `Notices/MatchWords` and
  `support/draftWorld`, `draftWorldCommands`, `draftWorldParts`, `draftWorldPlay`; also `.claude/agents/domain.md`
  (the path it names). The moved files' imports of one another were rewritten with them.
- G2: 3 files outside the moved ones: `Draft.atoms.ts`, `LiveReview.atoms.ts`, `test/DraftModel.test.ts`, plus the
  moved files' imports of one another.
- Nothing outside `packages/catalog/web` imported any of these files. The git-ignored `test/Encoded.types.test.ts` was
  generated again (`bun run beep laws encoded --write`).

### The ledger lines

Lines and places, before G1, after G1 and after G2. Nothing was carried with `from`: every line followed a rename git
sees or fell.

| Ledger | Before | After G1 | After G2 |
| --- | --- | --- | --- |
| `block-files` | 74 lines, 138 places | 71, 126 | 63, 118 |
| `module-folders` | 84 lines | 77 | 70 |
| `words` | 12 lines, 27 places | 11, 18 | 11, 18 |
| `test-asserts` | 32 lines, 119 places | 32, 119 | 32, 119 |
| `unchecked` | 22 lines, 100 places | 22, 100 | 22, 100 |
| `pattern-keys` | 26 lines | 26 | 26 |

- `block-files`, G1: each moved file's line re-keyed and lowered to the named picks from `Draft.state.ts` it still
  makes (held until H1): `DraftConfirm` 2, `DraftLines` 2, `DraftNaming` 2, `DraftPictures` 2, `DraftPresses` 3,
  `DraftSends` 2, `DraftTransition` 2, `LeftOver` 2, `StoredWaiting` 1; `DraftHolds`, `DraftParts` and `DraftSaves`
  fell off. G2: the eight lines of the queue's files (one `internal/` place each) fell off.
- `module-folders`: G1 lost seven lines and G2 seven, each a test whose subject now sits in `Draft/`.
- `words`: `leftOver.ts`'s line of nine places fell off.
- `unchecked` and `test-asserts`: re-keyed only, the same counts (`DraftConfirm` 9, `DraftTransition` 15,
  `DraftHolds` 2, `DraftNaming` 1, `DraftPictures` 10, `DraftPresses` 2, `DraftSaves` 11, `DraftSends` 7,
  `StoredWaiting` 3; `TakenBackWords` 5, `DraftPicks` 2, `ReviewActStorage` 1, `RefusedStorage` 1).
- `defaults-baseline.json` (root): re-keyed with the same counts (`DraftConfirm` 1, `DraftHolds` 3, `DraftLines` 2,
  `DraftNaming` 2, `DraftParts` 2, `DraftPictures` 1, `DraftPresses` 2, `DraftSaves` 1, `LeftOver` 2,
  `StoredWaiting` 1, `ReviewPressAct` 2).

### What was proven

`DraftShapes.test.ts` pins each moved shape's name and description, the encoded text of a group of lines, and that an
older held act, a kept refusal and an empty queue read back from this browser byte for byte. It passed on the files
before they moved (G1's part on `d662a41e` with the old paths; G2's on `b80125bc` in a throwaway worktree, removed
after). Each change below was made once, run, seen to fail, and undone:

- Pull request 757's strays expression in `deciding` taken out: `Draft.state.test` failed on "her decision of a row,
  sent while somebody confirmed and landed after they reopened, is this tab's after a reload" (1 of 83). Its pinned
  order in `test/Draft.state.test.ts` was compared with `main` and carried unchanged; pull request 735's changes are
  kept.
- `linesAtOnce` 9, and `linesDrawn` one more: `DraftPicks` failed. `overBound` 49 or 51: `DraftHolds` failed (49 was
  caught by nothing before; that test was added for it).
- `OlderHold`'s tag `elsewhere` renamed: `StoredWaiting` failed. `StoredSide`'s `refused` made required: 2 failed.
  "took your decision back" reworded: `LeftOver`, `TakenBackWords` and `Notices` failed. `LineGroup`'s identifier,
  a description, `Asked` renamed: `DraftShapes` failed.
- `ReviewActState` `waiting` to `wait`: `ReviewActStorage` failed to load. An `Outcome` literal changed: 3 failed.
  `QueuedCommand` without `UndoGroup`: 2 failed. A retry's `send` made `hold`: `DraftModel` 1 failed.
  `ReviewActSend`'s queue limited: 4 failed. The refusal's key and `StoredReviewQueue`'s empty form changed: caught by
  nothing until `DraftShapes`' read-back case was added, then it failed.

After each commit: `bun run beep check laws` passed, `packages/catalog/web` tests passed (610 in 69 files after G1,
611 in 70 after G2), `apps/inventory` tests passed (238 in 48 files), `bunx fallow architecture --cycles` found none,
and `bun run check:changed` passed before the commit.

### The build after

`bun run build` in `apps/inventory` at `14ff4cdf`, exit 0: the same 55 browser chunks by name, each the same size but
two: `ReviewDraft.atoms` 48.52 to 48.51 kB, `ReviewStep.screen` 259.07 to 259.08 kB. No chunk appeared or went.

### Not checked

- Not seen on screen: no dev server was started by this session.
- `bun run check` (the full check) was not run; `check:changed` was, before each commit.
- `laws defaults` reports four files with fewer places than their lines (`Workspace.component`, access-web's
  `Session.atoms` and `SignIn.rules`, catalog host's `importRows`): none is this pull request's; left for their owners.
- The merged tree with `main` since `d662a41e` was not built or tested.

### What differs from the plan

- `DraftHolds.data.ts` is new: the block-files law keeps constants out of a rules file, so `noSides`, `noRows` and
  `overBound` moved there.
- `LeftOver.data.ts` holds only `linesAtOnce`. The plan put `mineWords` and its kin there, but all nine `...Words`
  were functions building sentences, so they stay in the rules file as `...Sentence`.
- The shapes are a value file each, not one file per source: the decision of 2026-11-29 (a values file for each
  exported shape). A union's cases travel with the union in its file (`ReviewActEntry`, `Retry`); `QueuedCommand` has
  its own.
- `Outcome.value.ts`, not `ReviewActOutcome.value.ts`: a value file exports a value named for its stem, and the
  shape is `Outcome`.
- `QueuedActRefused` and `ReviewQueueNotKept` stay in their rules files, not a value file: the decision of 2026-11-30
  (a UI tagged error sits beside the code that fails with it).
- The pins are in G1's commit, not a commit before it: the module-folders law refuses `Draft` in `beep.modules`
  while no file sits in `src/Draft/`. They were proven on the old files before the move.
- Tests moved with their subject in G1 and G2, not in a later commit.

### G4 and G3: the state, the rules and the atoms into `Draft/`

Built by a second session on the same branch, after `52c83edc`. G4 came first: G3's `dismissalsKey` was to land in
`Draft/Draft.rules.ts`, and the new runtime file could then import the parts from `Draft/values/` at once instead of
being rewritten a second time.

G4 (`887b0906`), the state and the rules:

| Was | Is now | Git |
| --- | --- | --- |
| `src/Draft.state.ts` | `src/Draft/Draft.state.ts`, its part shapes in `values/` | rename (384 lines out) |
| `src/Draft.rules.ts` | `src/Draft/Draft.rules.ts` | rename |
| `test/Draft.state.test.ts`, `DraftServer`, `DraftModel`, `DraftWorld.types` | `test/Draft/` | rename |

The fourteen part shapes another file imports each got a value file in `src/Draft/values/`, moved verbatim with their
`Encoded` namespaces and statics: `Picture`, `Side` (with the type `Sides`), `Line` (with `Lines`), `Keep`,
`LinePick`, `Named`, `Waiting`, `Flight`, `Stray`, `HeldBack`, `TakenBackAt`, `MemberRef`, `ConfirmPhase` and `Said`.
The state file keeps `Draft`, `emptyDraft`, `DraftEvent`, `DraftEffect`, `Stepped`, the types `RowDecision`,
`RowChanges`, `Several` and `MadeOn`, and its helpers (`only`, `over`, `sameDecision` and the rest), all under their
names until H1. Its hand-on `export type { StaleAccept }` is gone: its one reader, `ReviewDraft.atoms.ts`, imports it
from the contract.

Importers, each rewritten once: inside `Draft/`, the 12 rules and data files and `LineAction` and `LinesAction`
values; outside it, 8 source files (`Draft.atoms.ts`, `LiveReview.atoms.ts`, `MatchNotices.atoms.ts`,
`Notices/Notices.atoms.ts`, `Notices.rules.ts`, `Notices.runtime.ts`, `ReviewDraft.atoms.ts`,
`ReviewStep.screen.tsx`) and 22 test files (the 4 moved, `ConfirmDraft`, `DraftRegion`, `KeptRows`, `RemoveImport`,
`ReviewDraft`, `SessionAsked`, `StoredDraft`, `TabRows` with its dynamic import of the state file, `Notices/StoredNotices`,
`Draft/DraftLines`, `DraftPicks`, `DraftShapes`, `LeftOver`, `RefusedStorage`, `StoredWaiting`, `TakenBackWords`,
and `support/draftWorld`, `draftWorldCommands`, `draftWorldParts`, `draftWorldPlay`). A reader that took a part through
`DraftState.<Part>` now imports the part; the Notices module and `MatchNotices.atoms.ts` read the state file no more.
Nothing outside `packages/catalog/web` imports the state or the rules. The CLI's test "the pilot's real files against
rule state" had asserted that the Notices module reads `Draft.state.ts` whole; it now reads the three files of the
draft that read it whole and nothing by name (`DraftHolds.rules.ts`, `DraftParts.rules.ts`, `DraftSaves.rules.ts`),
named in `test/support/rootSources.ts` and in the CLI's test inputs (`turbo.json`).

G3 (`b93b054d`), the atoms:

| Was | Is now | Git |
| --- | --- | --- |
| `src/Draft.atoms.ts` | `src/Draft/Draft.runtime.ts` (the registry functions) | rename, 173 lines changed |
| (part of it) | `src/Draft/Draft.atoms.ts`: `draftOf`, `draftOwnerOf`, `waitingAtOf`, `keysRead`, `takeBackDismissalsOf`, `entriesToSend` | new |
| (part of it) | `src/Draft/Leaving.atoms.ts`: `askBeforeLeaving` | new |
| (part of it) | `src/Draft/Dismissals.rules.ts`: `dismissalsKey` | new |
| `test/KeptRows`, `TabRows`, `StoredDraft`, `SessionAsked`, `ConfirmDraft`, `DraftRegion` | `test/Draft/` | rename |

The runtime keeps `ownedByAnother`, `ownerOf`, `signedInAs`, `anotherThan`, `claimDraft`, `letAnothersDraftGo`,
`takeUpGoneTabs`, `keptWaiting`, `unreadKept`, `keepWaiting`, `forgetDraft`, `removedHere`, `rememberReviewWaiting`
and the private helpers; it exports `entriesOfThisTab` and `forgetIfRemoved` too, which `Leaving.atoms.ts` reads.
The two `Atom.family` atoms (`waitingAt`, `takeBackDismissals`) are keyed with `perKey`, and the private `draftOwner`
is exported as `draftOwnerOf`. The stored keys keep their bytes: `import:<id>:waiting`, `…:waiting:<tab>`,
`inventory-kept:<key>` and `import:<id>:takenBack`.

Importers, each rewritten once: `Imports.atoms.ts` (its hand-on of `askBeforeLeaving` dropped, `forgetDraft` and
`removedHere` from the runtime), `LiveReview.atoms.ts`, `MatchNotices.atoms.ts`, `ReviewDraft.atoms.ts`, the app's
`Workspace.component.tsx` (`@inventory/catalog-web/Draft/Leaving.atoms`, through the `./*.atoms` key, so no key was
opened) and its test `test/web/workspace.test.ts` (it loads that module to find the mounted atom), and the tests
`StoredDraft`, `RefusedStorage`, `DraftRegion`, `RemoveImport`, `KeptRows` and `TabRows` (its dynamic import and its
`notLoaded` string now name `Draft/Leaving.atoms`); two comments name the new path (`Notices.runtime.ts`,
`test/support/catalog.ts`). `rg` for `Draft.atoms` (outside `Draft/`), `catalog-web/Draft.state`,
`catalog-web/Draft.rules` and `takeBackDismissals(` comes back empty.

`beep.modules` already listed `Draft` (G1). The git-ignored `test/Encoded.types.test.ts` was written again after each
commit. No `docs/` page named a moved path; none changed.

#### The ledger lines of G4 and G3

Lines and places, before G4 (`52c83edc`), after G4 and after G3. Nothing was carried with `from`: each line followed a
rename git sees, fell, or was lowered.

| Ledger | Before | After G4 | After G3 |
| --- | --- | --- | --- |
| `block-files` | 63 lines, 118 places | 58, 109 | 58, 108 |
| `module-folders` | 70 lines | 64 | 57 |
| `atom-builds` | 11 lines, 51 places | 11, 51 | 10, 49 |
| `atom-names` | 5 lines, 44 places | 5, 44 | 4, 43 |
| `unchecked` | 22 lines, 100 places | 22, 100 | 22, 100 |
| `test-asserts` | 32 lines, 119 places | 32, 119 | 32, 119 |

- `block-files`, G4: re-keyed `Draft.state.ts` 5, `Draft.rules.ts` 2, `test/Draft.state.test.ts` 2,
  `test/DraftServer.test.ts` 2. Lowered by the picks of parts that left: `DraftConfirm` 2 to 1, `DraftPresses` 3 to 2,
  `DraftTransition` 2 to 1, `ReviewStep.screen` 2 to 1. Fell off: `StoredWaiting.rules`, `LiveReview.atoms`, the tests
  `LeftOver`, `StoredWaiting`, `StoredDraft`. G3: `Draft.atoms.ts` 2 followed the rename to `Draft/Draft.runtime.ts`
  and was lowered to 1 (its one pick, `startAgain`); the tests `ConfirmDraft` 1, `DraftRegion` 1, `KeptRows` 1 and
  `SessionAsked` 1 were re-keyed under `test/Draft/`. The new `Draft.atoms.ts` reads the state file whole, so it holds
  none.
- `module-folders`: G4 lost `Draft.state.ts`, `Draft.rules.ts` and the four tests it moved; G3 lost `Draft.atoms.ts`
  and the six tests it moved.
- `atom-builds`: `Draft.atoms.ts` 2 fell (its two `Atom.family` are `perKey` now). `atom-names`: its 1
  (`takeBackDismissals`) fell.
- `unchecked` and `test-asserts`: re-keyed only (`Draft.state` 5, `Draft.rules` 3; `ConfirmDraft` 13, `Draft.state` 3,
  `DraftModel` 1, `DraftRegion` 2, `DraftServer` 1, `KeptRows` 17, `SessionAsked` 2, `TabRows` 1).
- `defaults-baseline.json`: re-keyed with the same counts: `Draft.state.ts` [1], `Draft.atoms.ts` [1] to
  `Draft/Draft.runtime.ts`, the tests `Draft.state` [2], `DraftModel` [2], `KeptRows` [4], `TabRows` [3]. `--write`
  also wanted to lower four lines that are not this pull request's (`Workspace.component`, access-web's
  `Session.atoms` and `SignIn.rules`, the host's `importRows`); they were put back as they were.

#### What was proven, G4 and G3

Each change was made once, run, seen to fail, and undone:

- `DraftShapes.test.ts` gained the parts' descriptions, `ConfirmPhase`'s identifier and the encoded fields of a draft
  and of a side, in order. It passed on `Draft.state.ts` before the move. A description shortened and a field renamed
  in the state file: 2 failed.
- `dismissalsKey`'s `takenBack` written `takenback`: `StoredDraft` and `KeptRows` failed (2), in `Draft.rules.ts` and
  again in `Dismissals.rules.ts`.
- The question's `event.preventDefault()` taken out of `Leaving.atoms.ts`: `RefusedStorage`, `KeptRows` and `TabRows`
  failed (6).
- `waitingAtOf` keyed one character off: `StoredDraft` failed (2).
- The workspace's `useAtomMount(askBeforeLeaving)` taken out: `workspace.test` failed.
- A named pick of the state file added to `DraftSaves.rules.ts`: the CLI's real-files test failed.
- Pull request 757: `git show 91aada7b` compared with the moved files. The strays expression in `deciding` is in
  `Draft/DraftPresses.rules.ts` unchanged; `test/Draft/Draft.state.test.ts` differs from `main`'s only in its import
  lines and one comment's path, so its pinned order is carried.

After each commit: `bun run beep check laws` passed (75 tasks), `packages/catalog/web` tests passed (614 in 70 files),
`apps/inventory` tests passed (238 in 48 files), `bunx fallow architecture --cycles` found none, and
`bun run check:changed` passed (it ran the CLI's 2,093 tests too).

#### The build after G4 and G3

`bun run build` in `apps/inventory` at `52c83edc` before the first change, and again with G3 built, exit 0: 55 browser
chunks both times. Two chunks changed size and one its name; the lazy ones are the same:

- `Imports.atoms` 71.49 to 70.90 kB and `Workspace.component` 17.67 to 18.37 kB: `askBeforeLeaving` and what it reads
  now load with the workspace, which imports `Draft/Leaving.atoms` itself, not through `Imports`.
- The 11.12 kB chunk of `SavedProgress.rules` is named `Catalog.data` now, the same size and modules: Rollup names a
  shared chunk after one of its modules, and the order it met them changed.
- `ReviewDraft.atoms` 48.51, `ReviewStep.screen` 259.07, `ResultStep.screen` 9.66, `MatchStep.screen` 3.36,
  `Csv.rules` 27.06, `Xlsx.rules` 108.10, `Reader.main` 245.87, `NotImported.rules` 0.46 and `index` 1,413.01 kB, as
  before, give or take 0.01 kB.
- A first try put `dismissalsKey` in `Draft.rules.ts`, as the plan said: `ReviewDraft.atoms` fell to 33.49 kB and
  `Imports.atoms` rose to 84.91 kB, the draft's transition pulled out of the Review step's chunk. It went to
  `Dismissals.rules.ts` instead.

#### Not checked, G4 and G3

- Not seen on screen: no dev server was started by this session.
- `bun run check` (the full check) was not run; `check:changed` was, before each commit.
- That `perKey` keeps the two kept atoms through a garbage collection where `Atom.family` might not: the reason for
  `perKey`, not tested here (`PerKey.runtime.ts` holds it).
- The merged tree with `main` since `d662a41e` was not built or tested.

#### What differs from the plan, G4 and G3

- G4 before G3, so no new file was written twice (see above).
- `dismissalsKey` is in `Draft/Dismissals.rules.ts`, not `Draft/Draft.rules.ts`: in `Draft.rules.ts` it moved 15 kB
  of the draft's transition from the Review step's lazy chunk into `Imports.atoms`.
- The runtime exports `entriesOfThisTab` and `forgetIfRemoved` for `Leaving.atoms.ts`; the plan named neither.
- `Draft/Draft.atoms.ts` is the new piece and `Draft/Draft.runtime.ts` the rename, since most of the file's lines
  went to the runtime: git pairs the old path with the runtime, which kept its `block-files` and `defaults` lines.
- The part types `Sides` and `Lines` went with `Side` and `Line`; `RowDecision`, `RowChanges`, `Several` and `MadeOn`
  stay in the state file for H1.
- The CLI's real-files test of rule state and its inputs changed (not in the plan): the Notices module reads no state
  file once its two parts are values.
- The workspace's test loads `Draft/Leaving.atoms` beside `Imports` to find the mounted atom: the plan dropped the
  hand-on it read.

### After review, pull request G

Two reviewers read G1 to G3; five notes, none a fault. Each was checked against the code:

- **The order modules run in when the page loads.** True: `Workspace.component.tsx` imports
  `Draft/Leaving.atoms` before `Imports`, so `Leaving.atoms`, `Draft.atoms`, `Draft.runtime` and `Catalog.runtime` run
  before `Imports.atoms`, where they ran after its own imports before. It does not matter: none of these files does
  work at the top level (constants, atoms and schemas only; `catalogRuntime()` is called when first used). Nothing
  changed; the pull request body says so.
- **`perKey` in place of `Atom.family`** (`waitingAtOf`, `takeBackDismissalsOf` in `Draft/Draft.atoms.ts`). True, and
  the one intended change of behaviour in a pull request otherwise mechanical: `perKey` holds each atom for the life of
  the page, where `Atom.family` held it weakly. A person can only see it as steadier (kept rows and dismissals never
  start empty after a garbage collection). It follows explorations/module-taxonomy/decisions/2026-11-29-perkey-is-the-one-way-to-key-an-atom.md
  and the `atom-builds` and `atom-names` laws. Kept; the pull request body names it. Still not tested (see "Not
  checked, G4 and G3").
- **The CLI's real-files test names three `Draft/*.rules.ts` files by hand.** True; it still fails on a named pick
  (proven above). Left for H1, which must change `draftWholeReaders` in
  `packages/tooling/tool/cli/test/support/rootSources.ts` and the test inputs in `turbo.json` together.
- **`claimKept` in the runtime file.** True: explorations/module-taxonomy/decisions/2026-11-30-a-runtime-file-refuses-a-literal-constant-and-a-schema.md
  sends a literal constant to the `.data.ts` beside it, and the law passed it only because it reads exports. Fixed:
  `claimKept` is in a new `Draft/Draft.data.ts`, typed `Duration.Input`, still `"500 millis"`, with its comment;
  `Draft.runtime.ts` imports it. The file takes only a type import, so it adds no cycle and no ledger line, and it
  passes every law with nothing set aside. No test was broken for it: the value and where it is used are unchanged,
  and the tests of a tab taken up (`TabRows`) run through `claimOne` as before.
- **The defaults line of `Workspace.component.tsx`** (`[1, 0, 0, 0]`, the file holds none). True, and already so on
  `main` at `d662a41e`: this pull request only split one import line there. Left as it was, with the other three lines
  `--write` offers, so the baseline's diff in this pull request is only its own moves; lowering it is a one-line
  change any later pull request may make.

After the fix: `bun run check:changed` passed (84 tasks; catalog-web 614 tests in 70 files).

### The screen check of pull request G

Done by the orchestrating session after the review, with `main` merged in. Seen in the headless browser at 1440 px
on a dev server of this branch (port 5177, plain Vite, a fresh local database).

- "Use items_messy.csv" reached the review: Needs a decision 24, Cannot import 21, Ready 155, All 200, "Import 155,
  skip 45".
- "Leave out 2" on the SKU fix: 20, 21, 157, Left out 2, "Import 157, skip 43". A refresh kept those counts, and
  Undo read "Undo: 2 rows left out".
- Undo: 24, 21, 155. Redo: 20, 21, 157, Left out 2.
- A second tab on the same import showed the same counts. Undo there: that tab read 24, 21, 155. The first tab still
  read 20, 21, 157 after 20 seconds, and read 24, 21, 155 after a refresh.
- No page error and no console error but the failed WebSocket of the live read.

Seen, and the same on `main` (b7368a59, same port, its own database, the same presses): the first tab does not
follow the second tab's undo until a refresh, on plain Vite, which has no Worker for the live read. The toast
"Updated with what changed on another screen" after a press is main's too (step 10's history).

Not seen on screen: the question before leaving with work not saved, the "Show more of the N rows left" line (no
import here had more than ten lines waiting), an accepted fix (the button was not found by the name tried, so
nothing was pressed), phone width.

## Pull request A: the notices' sentence and `Catalog/`

On `ui-grammar/step-12-a-catalog`, cut at `2d0f341b` (pull request G's head, which was waiting on its checks). Built
in two parts by two sessions. This first part holds A1 (`fe1c4eb8`) and the first half of A2 (`88f063d0`): the
`Catalog/` module with the forms runtime, `Drawn.rules` and `NewerVersion`. `LazyScreen` (its component, its atoms
with `screenOf`, its call sites keyed, its test) is the second part's, and so is the key `./LazyScreen`.

### The build before anything moved

`bun run build` in `apps/inventory` at `2d0f341b`, exit 0. Its browser chunks are pull request G's list with these
sizes: `Csv.rules` 27.05, `Xlsx.rules` 108.11, `Reader.main` 245.99, `result` 0.34, `ImportPage.screen` 58.27,
`ItemsPage.screen` 51.36, `Imports.atoms` 70.90, `ReviewDraft.atoms` 48.51, `ReviewStep.screen` 259.07,
`ResultStep.screen` 9.66, `Workspace.component` 18.49, `index` 1,413.10 kB. (The chunk G's list calls
`SavedProgress.rules`, 11.12 kB, is named `Catalog.data` in this build: the same size, Rollup named it for another of
its modules.)

### What was built

A1, `noticeWords` becomes `noticeSentence` (the decision of 2026-11-30): it builds a notice's title and text, so it
is a sentence builder in a rules file. Its readers, each rewritten once: `Notices/KeptNotices.component.tsx` and the
tests `Draft/TabRows`, `Draft/KeptRows`, `Draft/DraftPicks`, `Notices/StoredNotices` (6 files with the rules file).
In the tooling: `Words.test.ts`'s case on the Notices folder now expects no finding, `Words.check.ts`'s header says
the new name, and `docs/laws.md` says it was renamed. `Findings.test.ts` keeps `noticeWords` in its printed example of
a finding: it is a made-up finding the printer's test formats, not a reading of the file.

A2, first half: catalog-web's package-wide files go to `Catalog/` (the decision of 2026-12-03). Every move is a
`git mv`, and git sees each as a rename.

| Was | Is now | Git | Importers rewritten |
| --- | --- | --- | --- |
| `src/Forms.runtime.ts` | `src/Catalog/CatalogForms.runtime.ts` | rename, 100% | 3: `Dimensions.form`, `Vendors.form`, `ItemEdit.form`; and `docs/standards/forms.md` |
| `src/internal/result.ts` | `src/Catalog/Drawn.rules.ts` | rename, 100% | 4: `ImportPage.screen`, `ItemsPage.screen`, `UploadStep.screen`, `test/Draft/SessionAsked` |
| `src/NewerVersion.screen.tsx` | `src/Catalog/NewerVersion.component.tsx` | rename, 100% | 2: `UploadStep.screen`, `LazyScreen.atoms` |
| `test/CatalogUnbound.test.ts` | `test/Catalog/CatalogUnbound.test.ts` | rename, 92% | none |
| `test/SessionStandIn.test.ts` | `test/Catalog/SessionStandIn.test.ts` | rename, 96% | none |

The keys:

- `./Catalog` goes; its readers read `@inventory/catalog-web/Catalog.runtime` through `./*.runtime`: the app's
  `src/web/lib/Api.runtime.ts`, two dynamic imports in `apps/inventory/test/web/session.test.ts`, and the package's
  tests `Catalog/CatalogUnbound`, `Draft/SessionAsked`, `Draft/DraftModel`, `ModelColumnMatch`, `UploadOwner` and
  `support/catalog.ts` (9 files, 11 lines). The plan named five of them; pull requests B and G had added the rest.
- `./Keys` and `./NewerVersion` go: nothing read them.
- `beep.modules` gains `Catalog`. No `vi.mock` or `vi.doMock` named any moved path or removed key (`rg`).
- `bun run beep laws encoded --write` was run after the keys went.

New: `test/Catalog/Drawn.test.ts` pins what `resultOf` and `openedOf` answer, since no test read `openedOf`'s
`behind` before.

### The ledger lines

| Ledger | Before | After A1 | After A2's first half |
| --- | --- | --- | --- |
| `words` | 11 lines, 18 places | 10, 17 | 10, 17 |
| `module-folders` | 57 lines | 57 | 53 |
| `pattern-keys` | 26 lines | 26 | 23 |
| `block-files` | 58 lines, 108 places | 58, 108 | 57, 107 |

- `words`: `Notices/Notices.rules.ts` 1 fell.
- `module-folders`: `Forms.runtime.ts`, `NewerVersion.screen.tsx`, `test/CatalogUnbound.test.ts` and
  `test/SessionStandIn.test.ts` fell.
- `pattern-keys`: `Catalog.data.ts` (`./Keys`), `Catalog.runtime.ts` (`./Catalog`) and `NewerVersion.screen.tsx`
  fell.
- `block-files`: `internal/result.ts` 1 fell.
- Nothing was carried with `from`, and no other ledger or the defaults baseline named a moved file.
  `Catalog.runtime.ts`'s line of the defaults baseline stays where it is.

### What was proven

Each change below was made once, run, seen to fail, and undone:

- `noticeSentence` named `noticeWords` again: `Words.test.ts`' case on the Notices folder failed, and `laws words`
  refused `Notices.rules.ts:91`.
- `NewerVersion`'s title given the sentence's words: `LazyScreen.test` failed on "draws the newer-version words and
  the Reload button where its chunk did not load, and never reloads".
- `catalogForms` given no reader of a refused request's issues: `ItemEditor.test` failed on "rolls back the pending
  row, reopens on the typed values and a refused box, then keeps the corrected edit". (`Dimensions.form`,
  `Vendors.form` and `CellFormsFocus` did not catch it.)
- `Drawn.rules`: `behind` always none, `updating` always false, a gone read's `data` kept, and a failure shown while
  it is asked again: each failed `Drawn.test`. The file is the old `internal/result.ts` byte for byte (a 100% rename),
  so the pin holds of both.
- A dynamic import in `session.test.ts` given the removed key `@inventory/catalog-web/Catalog` again (once at line
  1198, once at 1337): the file failed to load with `"./Catalog" is not exported`. So the rewritten dynamic imports
  are live, and the old key is gone.

Before each commit `bun run check:changed` passed (catalog-web 614 tests in 70 files at A1, 616 in 71 at A2's half;
the app 238 in 48; the tooling 2,099 in 144). At A1 `laws words` and `laws defaults` passed; at A2's half
`bun run beep check laws` passed (74 tasks) and `bunx fallow architecture --cycles` found none.

### The build after

`bun run build` in `apps/inventory` at A2's half, exit 0: the same chunks by name but `result` 0.34, now
`Drawn.rules` 0.34 kB. Sizes moved by 0.01 kB in four (`ImportPage.screen` 58.28, `ItemsPage.screen` 51.37,
`Workspace.component` 18.50, `index` 1,413.11), the longer import paths. No chunk appeared or went; `NewerVersion`
and the forms runtime are inside the chunks they were in before.

### Not checked

- Not seen on screen: no dev server was started by this session.
- `bun run check` (the full check) was not run; `check:changed` was, before each commit.
- The second part of A2 (`LazyScreen`) is not built here.

### What differs from the plan

- A2 is two commits, not one: this part leaves `LazyScreen` to the next session, so its call sites, its key and its
  test move together in one commit of their own.
- `./Catalog` had nine reading files, not the plan's five: pull requests B and G had made more tests read it.
- `test/Catalog/Drawn.test.ts` is new: the plan had no test for `Drawn.rules`, and breaking `openedOf`'s `behind`
  failed no test before it.

### The second part: `LazyScreen` in `Catalog/`

Built by a second session on the same branch, in two commits: `c1fb0b70` moves the file and its test whole, and
`0d67b3e7` turns the factory into a component. Two commits so that git sees the move as a rename: the split file
changes too much for git to match it with its old path.

**The build before.** `bun run build` in `apps/inventory` at `17ccd3d2`, exit 0: the same 66 chunks as the list after
A2's first half, with the same sizes (`ImportPage.screen` 58.28, `ItemsPage.screen` 51.37, `Workspace.component` 18.50,
`index` 1,413.11 kB).

**What was built.**

| Was | Is now | Git | Importers rewritten |
| --- | --- | --- | --- |
| `src/LazyScreen.atoms.ts` (`lazyScreen`) | `src/Catalog/LazyScreen.atoms.ts` (`screenOf`) | rename, at `c1fb0b70` (2 lines changed) | 4: `ImportPage.screen`, `ItemsPage.screen`, the app's `Workspace.component` and `App.component`; and `docs/standards/errors.md` |
| (new) | `src/Catalog/LazyScreen.component.tsx` (`LazyScreen`, `LazyScreenProps`) | added at `0d67b3e7` | the same 4 files |
| `test/LazyScreen.test.ts` | `test/Catalog/LazyScreen.test.ts` | rename at both commits | none |

- `screenOf` is a `perKey` keyed by the Effect each module declares once. Each key builds its own runtime, as each
  `lazyScreen` call did, and its atom stays `keepAlive`. The atoms file imports nothing of catalog-web; the component
  file imports only it and `NewerVersion.component`. So the first download gets no more catalog code than before.
- `LazyScreen` takes `screen` and `props`, the screen's props in one object: `<LazyScreen screen={matchStep}
  props={{ view, table, canImport }} />`. Spreading the props beside `screen` would have needed a type assertion to
  hand them on without `screen`.
- The call sites: 12 in 5 files, as the plan counted. ImportPage has 3 steps (`matchStep`, `reviewStep` and
  `resultStep`, each drawn with a `key` of its step). ItemsPage has 2 menus (`sortMenu`, `filterMenu`). The app's
  Workspace has 4 pages (`importPageScreen`, `itemsPageScreen`, `activityPageScreen`, `peoplePageScreen`) in its one
  slot, each keyed by its path. App has 3: the workspace, and the review and grid galleries (development only, keyed
  by their path). The test has 2.
- The key `./LazyScreen` was removed at `c1fb0b70`, in the commit that rewrote 5 of its 6 readers; the sixth, the
  skill reference `.agents/skills/effect-first-development/references/observability-here.md`, was missed (a plain `rg`
  skips dot-folders) and is rewritten in the review's fix-up (below). `bun run beep laws
  encoded --write` ran after it.
- `docs/standards/errors.md` gives the new form and the test's new path. `docs/laws.md` (component-names) no longer
  says the app holds `lazyScreen` constants (the law's own header in `componentNamesCode.ts` still did, until the
  review's fix-up). The comment in `packages/client/src/Chunk.browser.ts` names `LazyScreen`.
  The tooling's law tests keep `lazyScreen(…)` in the made-up sources they read: the law still refuses such a
  constant. `ModuleFolders.test.ts` and `moduleFoldersCode.ts` keep `src/LazyScreen.atoms.ts` as an example path: it
  is a string the law places, not the file.
- Found on the way: the build's walk over the app's sources (`inventory:used-sources`, `ReachableSources`) reads
  imports as text, comments too. The moved file's example said `import("./MatchStep.screen.tsx")`, which from
  `Catalog/` names no file, so the build stopped. The examples in both files now load a named `matchStepCode`.

**The ledger lines.**

| Ledger | Before this part | After `c1fb0b70` | After `0d67b3e7` |
| --- | --- | --- | --- |
| `module-folders` | 53 lines | 51 | 51 |
| `pattern-keys` | 23 lines | 22 | 22 |
| `component-names` | 8 lines, 45 places | 8, 45 | 8, 40 |

- `module-folders`: `src/LazyScreen.atoms.ts` and `test/LazyScreen.test.ts` fell. At its new path the test is in a
  listed module, so the law said to take the line off, not to move it.
- `pattern-keys`: `src/LazyScreen.atoms.ts` fell (the key `./LazyScreen`).
- `component-names`: `ImportPage.screen.tsx` 4 became 1 (its three lazy steps went; `NotReadAgain` stays for pull
  request D). `ItemsPage.screen.tsx` 21 became 19 (its two menus went).
- Nothing was carried. The app's ledgers did not change: a component file's unexported constants were never
  counted, and the app's `Workspace.component.tsx` line in `atom-builds` is about its own atoms.

**What was proven.** Each change below was made once, run, seen to fail, and undone:

- `LazyScreen` drawing nothing where the chunk did not load: "draws the newer-version words and the Reload button
  where its chunk did not load, and never reloads" failed.
- `screenOf` with no `perKey`, a new atom on every call: the new test "fetches each screen's code once, keyed by the
  screen as its module declares it" failed. With the whole file run, the worker ran out of memory: each render built
  a new atom and suspended again forever. That is what the key prevents.
- The warning logged at Debug instead of Warn: the newer-version test failed on its warnings.
- The test's dynamic import of `support/lazyTestScreen.ts` named the old relative path at first. The type-check
  caught it (`Cannot find module './support/lazyTestScreen.ts'`); the test itself passed, since it interrupts the
  render before the import ends. It now names `../support/lazyTestScreen.ts`.
- No `vi.mock` or `vi.doMock` named a moved path or the removed key (`rg`). The `ReviewStep.screen.tsx` mocks in
  `UploadOwner` and `UploadRetries` still name a file ImportPage loads.
- `bun run check:changed` passed before each commit: catalog-web 617 tests in 71 files, the app 238 in 48, the client
  202, the tooling 2,099. Three tooling tests that start the binary (`HookCommand`, `PrHook`, `PushHook`) timed out
  at 30 s in the first run, while the machine was loaded; run alone, all 118 tests of those files passed.
  `bunx fallow architecture --cycles` found no cycle. `tsrs` passed for catalog-web and for the app.

**The build after.** `bun run build` in `apps/inventory` at `0d67b3e7`, exit 0. The same 66 chunks, by name. Every
lazy chunk is still its own: `MatchStep.screen` 3.36, `ReviewStep.screen` 259.07, `ResultStep.screen` 9.66,
`data-table-sort-menu` 5.98, `data-table-filter-menu` 13.67, `ActivityPage.screen` 6.50, `PeoplePage.screen` 8.62,
`ItemsPage.screen` 51.40, `ImportPage.screen` 58.34, `Workspace.component` 18.59, `Csv.rules` 27.05, `Xlsx.rules`
108.11, `Reader.main` 245.99, `ReviewDraft.atoms` 48.51. Four sizes moved by less than 0.1 kB, from the props objects
and keys: `ImportPage.screen` 58.28 to 58.34, `ItemsPage.screen` 51.37 to 51.40, `Workspace.component` 18.50 to 18.59,
`index` (the first download) 1,413.11 to 1,413.20. At `c1fb0b70` the list was the before list exactly.

**Not checked.**

- Not seen on screen: this session started no dev server. The keyed swaps (pages, steps) and the newer-version alert
  in a browser are the orchestrator's screen check.
- No test draws a swap from one screen to another: the static renderer draws one tree. The keys are read in the code,
  not proven by a test.
- `bun run check` (the full check) was not run.

**What differs from the plan.**

- Two commits, not one, so the move is a rename git detects.
- `LazyScreen` takes the screen's props as one `props` object, not spread beside `screen`; the plan left the typing
  open ("typing the passed props is the cost").
- ImportPage's steps are keyed too, though each sits in a `StepperContent` of its own and so never shares a slot. A
  key there changes nothing, and it matches the plan. App's workspace is not keyed: it never shares its place.
- The examples in the JSDoc no longer write `import(…)`, because of the build's walk (above).

### Pull request A, the review's fix-up

Two reviewers read the branch at `152152ba`. What each finding was, and what was done:

- **The skill reference still taught the removed key** (both reviewers). Real: `rg --hidden 'catalog-web/LazyScreen'`
  found `.agents/skills/effect-first-development/references/observability-here.md` alone (it is also what
  `.claude/skills/effect-first-development` links to). Its block now declares `matchStep` once at the top of the
  module, draws `<LazyScreen key="match" screen={matchStep} props={{ … }} />` from
  `@inventory/catalog-web/Catalog/LazyScreen.component`, says why a `key` is given where one slot swaps screens, and
  names `screenOf` as the kept atom that logs at Warn. It adds that a capitalised constant drawn as JSX is refused.
  The example keeps a literal `import("./MatchStep.screen.tsx")` inside `loadChunk`, as `docs/standards/errors.md`
  does: the build's walk over sources reads the app's and packages' code, not `.agents/`, so the reason the JSDoc
  examples avoid it does not apply here. After the change `rg --hidden 'catalog-web/LazyScreen|lazyScreen\('` outside
  the explorations, the history and the law tests' made-up sources finds only comments of the laws' code (below).
- **The component-names law's header still named the app's `lazyScreen` constants** (both reviewers). Real:
  `componentNamesCode.ts` dropped the clause, as `docs/laws.md` had, and its member-access example is now a made-up
  `<Gallery.value />` of an `O.some(Component)`. Its opening list of counted constants says `React.lazy(…)`, a
  factory's result or an alias, as the two documents below now do.
- **`docs/laws.md` and `docs/standards/building-screens.md` gave `lazyScreen(…)` as an example of a counted
  constant.** Real: both now list `React.lazy(…)`, a factory's result, or an alias. The ruling's title "a lazyScreen
  constant is a second component" stays as it is quoted. `moduleFoldersCode.ts` and `ModuleFolders.test.ts` keep
  `src/LazyScreen.atoms.ts` as a path the law places: it is a string, not the file, and the test asserts on it.
  The comments of `uiComponentsCode.ts` and `propsTypesCode.ts` that say `lazyScreen(…)` describe what the law reads
  in any source, and were left.
- **The moved test's header ran to 151 characters.** Real: re-wrapped at 120.
- **No test draws a swap from one keyed screen to another.** Held as a note, not built: the static renderer the
  tests use draws one tree, so a swap is seen on screen or not at all. It is the first item of the screen check.

Nothing here changes code that runs: comments, one test's header, two documents and the skill reference. No ledger
line moved. The build's chunk list was not rebuilt for this fix-up, since no source a chunk holds changed except
comments.


### The screen check of pull request A

Done by the orchestrating session after the review, with `main` merged in (pull request G, #810, is on it). Seen in
the headless browser at 1440 px on a dev server of this branch (port 5177, plain Vite, a fresh local database).

- The workspace's slot: Import, Items, Activity, People, Items, Import from the sidebar. Each drew its own page
  ("Items · 0 items", "Activity · Decisions 0", "People · 3 people", the upload screen). The first view of each
  asked for its own screen file (`ItemsPage.screen`, `ActivityPage.screen`, `PeoplePage.screen`); the second view of
  Items asked for none.
- The import's steps: "Use items_clean.csv" reached Review ("25 rows read", Ready 25, "Import 25 items") and asked
  for `ReviewStep.screen`. "Import 25 items" reached Result ("Imported items_clean.csv", Imported 25, All 25) and
  asked for `ResultStep.screen`.
- State under another page: on Items, with 25 items, "Oak" typed in the search read "1 of 25 items, best matches
  first". Activity then showed its own table ("Imports 1", "Imported items · Dana Whitfield"). Back on Items the
  search was empty and it read "25 items".
- `/gallery/review` drew the review gallery ("Accept 17 safe fixes", "Leave out 29") and `/gallery/grid` the grid
  gallery, one after the other.
- The newer-version words: with the request for `ItemsPage.screen` refused, Items read "A newer version is out |
  Reload to carry on." with a Reload button, and the page stayed there for the four seconds watched.
- "Use items_messy.csv" reached Review: Needs a decision 24, Cannot import 21, Ready 155, All 200.
- No page error. The console's errors were the failed WebSocket of the live read (plain Vite has no Worker for it)
  and the one screen file refused on purpose.

Not seen on screen: the Match step (both sample files go straight to Review), the Items sort and filter menus as
chunks of their own, the Reload button pressed, phone width, a build. Whether Items kept a typed search across pages
on `main` was not compared; the search is an atom's, and the page was a different component before this change too.

## Pull request C: `Activity/` and `Assistant/`

On `ui-grammar/step-12-c-activity-assistant`, cut at `db565eec` (pull request A's head, with `main` merged in, while
A waited on its checks). Built by several sessions in four commits, each described below: C1 (`3f1bac988`, the
Activity page's two lists into the `Activity/` module), C2 (`3a1cf898c`, the table view's values and rules and
`AnsweredBy.rules`), C3 (`9dd5bb2d0`, `Conversation.state`) and C4 (`9ed5a46ce`, `TableAssistant`, `askAssistant` and
`useTableView`). A last commit holds the fixes the two reviews asked for ("Review fixes", at the end).

### The build before anything moved

`bun run build` in `apps/inventory` at `db565eec`, exit 0: 65 JavaScript chunks. The two this part touches:
`ActivityPage.screen` 6.50 kB and `PastImports.screen` 2.30 kB (the list's own chunk, shared by the Activity page and
the import's first screen).

### What was built (C1)

One commit. Each list became a component, the cells it draws as JSX, a table of constants, its atoms and, for the
decisions, its rules, in the shape step 11 gave `AuditEvents/` in access-web.

| Was | Is now | Git |
| --- | --- | --- |
| `src/PastImports.screen.tsx` | `src/Activity/PastImports.data.ts` (`pastImportStatusWords`, was `statusWords`; `pastImportColumns`, `pastImportColumnsShort`, `pastImportsCaption`) | rename (`git mv`, then rewritten) |
| | `src/Activity/PastImportsTable.component.tsx` (`PastImportsTableFile`, `PastImportsTableStatus`, `PastImportsTableWhen`, each with its Props; private `PastImportsTableDate`, was `ConfirmedDate`) | added |
| | `src/Activity/PastImports.atoms.ts` (`pastImportRows`; `pastImportColumnList`, was the private `pastImportColumnsAtom`; `pastImportShortColumnList`, was `pastImportColumnsShortAtom`) | added |
| | `src/Activity/PastImports.component.tsx` (`PastImports`, was `PastImportsList`, and `PastImportsProps`) | added |
| `src/ImportDecisions.screen.tsx` | `src/Activity/ImportDecisionsTable.data.ts` (`importDecisionColumns`) | added (git sees the old file deleted: the header and the cells left it) |
| | `src/Activity/ImportDecisionsTable.component.tsx` (`ImportDecisionsTableSku`, `...Change`, `...Source`, `...File`, `...When`, each with its Props; private `ImportDecisionsTableDate`, was `DecisionDate`) | added |
| | `src/Activity/ImportDecisions.data.ts` (`importDecisionSourceWords`, was `sourceWords`; `importDecisionsCaption`) | added |
| | `src/Activity/ImportDecisions.rules.ts` (`proposedBy`, `decidedBy`, `confidenceOf`, each private before) | added |
| | `src/Activity/ImportDecisions.atoms.ts` (`importDecisions`; `importDecisionRows`, private before; `importDecisionColumnList`, was the private `importDecisionColumnsAtom`) | added |
| | `src/Activity/ImportDecisions.component.tsx` (`ImportDecisions`) | added |

Importers rewritten, each once, to its final path:

- `apps/inventory/src/web/pages/ActivityPage.screen.tsx` (the one reader outside the package): six imports from
  `Activity/*.atoms`, `*.component` and `*.data`, `<PastImportsList>` drawn as `<PastImports>`, and its header's
  pointer to the decisions list.
- `src/UploadStep.screen.tsx`: `pastImportRows` and `pastImportShortColumnList` from `./Activity/PastImports.atoms.ts`.
  Its own local `PastImports` (the first screen's short list) stays for pull request E.
- No test, document, skill reference (`rg --hidden`), `vi.mock`, `vi.doMock`, dynamic import or vite config named the
  two files or their keys. `goals/contexts/PLAN.md` and the explorations name the old files as history and were left.

The keys:

- `./PastImports` and `./ImportDecisions` go, in the same commit that rewrote their one reader.
- `./*.data` is opened: the app's Activity page reads both lists' columns and captions for its skeletons. With it open,
  `test/Draft/DraftHolds.test.ts` had to read `@inventory/catalog-web/Draft/DraftHolds.data` instead of a relative path
  (IM-4).
- `beep.modules` gains `Activity`. `bun run beep laws encoded --write` was run after the keys changed.

New tests, `test/Activity/PastImports.test.ts` and `test/Activity/ImportDecisions.test.ts`: no test read either list
before. They were written first, against the old files and their old keys, and passed there; then the files were split
and the tests' imports re-pointed, and they passed unchanged. They pin every column's id, label, width, alignment,
facet, search and sort, each value, cell (as markup) and title for an import of each status and for a value a rule
applied, a proposal accepted and a value typed; the status pill's tone; the first screen's four columns; the "N older
imports are not listed" line; the props each list hands `ListTable`; the decisions' row keys; and the rows read from
the server (none until the answer comes).

### The ledger lines (C1)

| Ledger | Before | After |
| --- | --- | --- |
| `atom-builds` | 10 lines, 49 places | 8, 44 |
| `block-files` | 57 lines, 107 places | 55, 99 |
| `component-names` | 8 lines, 40 places | 6, 37 |
| `fast-refresh` | 8 lines, 31 places | 6, 23 |
| `module-folders` | 51 lines | 49 |
| `pattern-keys` | 22 lines | 20 |
| `props-types` | 12 lines, 15 places | 11, 14 |
| `words` | 10 lines, 17 places | 8, 15 |

- Fell: `PastImports.screen.tsx` (atom-builds 3, block-files 5, component-names 2, fast-refresh 5, module-folders 1,
  pattern-keys 1, props-types 1, words 1) and `ImportDecisions.screen.tsx` (atom-builds 2, block-files 3,
  component-names 1, fast-refresh 3, module-folders 1, pattern-keys 1, words 1). The new files break none of these
  laws.
- The defaults baseline, carried with `from` (`defaults-baseline.json`), each place where it landed:
  - `PastImports.screen.tsx` `[1, 0, 0, 0]` (the rows' `O.match` that gives the imports back) went to
    `Activity/PastImports.atoms.ts`, carried `[1, 0, 0, 0]`. Git sees the screen renamed to `PastImports.data.ts`,
    which holds none.
  - `ImportDecisions.screen.tsx` `[3, 0, 0, 0]` went to three files, each carried `[1, 0, 0, 0]`: `decidedBy`'s name
    or "Not recorded" to `Activity/ImportDecisions.rules.ts`, the basis column's basis or how-words to
    `Activity/ImportDecisionsTable.data.ts`, and the rows' `O.match` to `Activity/ImportDecisions.atoms.ts`.
  - No place was respelled: each `O.match` is the line it was.

### What was proven (C1)

Each change below was made once on the moved code, run, seen to fail, and undone:

- Taken back's pill given the success tone: "gives the status pill the tone of each status" failed.
- The first screen's columns without the status: "keeps the first screen's few columns" failed.
- The older-imports line saying "import is" for 2 instead of 1: the list's props test failed.
- The past rows always empty, and the decisions' rows always empty: each list's rows test failed.
- The file link pointing at the review step: the columns test failed.
- `decidedBy` saying "Person" for a rule's value; `importDecisionSourceWords` saying "AI" for the model; "taken back"
  respelled; the basis of a typed value left empty: the decisions' columns test failed each time.
- An empty "was" drawn as "(empty)": the columns test failed once it read the struck-through value whole (its first
  version only looked for the word "empty", and passed; it was tightened before the commit).
- A decision's row key without its part: the props test failed.

`bun run check:changed` passed before the commit: catalog-web 624 tests in 73 files, the app 246 in 48.
`bun run beep check laws` passed (74 tasks) once `DraftHolds.test.ts` read the data key. `bunx fallow architecture
--cycles` found no cycle. `tsrs` passed for catalog-web (source and tests) and the app.

### The build after (C1)

`bun run build` in `apps/inventory` after C1, exit 0: 65 chunks, the before list but for two lines.
`PastImports.screen` 2.30 kB is now `PastImports.atoms` 1.87 kB (the list's table, words and atoms, still shared by the
Activity page and the import's first screen), and `ActivityPage.screen` grew from 6.50 to 7.03 kB, since
`PastImports.component` is read by the Activity page alone and Rollup put it there. Together 8.80 kB became 8.90 kB.
No chunk appeared or went, and every other chunk kept its size.

### Not checked (C1)

- Not seen on screen: this session started no dev server.
- `bun run check` (the full check) was not run.
- The first screen's short list of past imports is not drawn by a test; its atoms are the ones the new test reads.

### What differs from the plan (C1)

- The decisions' columns are in `ImportDecisionsTable.data.ts`, not `ImportDecisions.data.ts`. The rules read the
  source words from the data file, and the columns read the rules, so one data file would have made an import cycle
  (data, rules, data). `ImportDecisions.data.ts` keeps the words and the caption; the Activity page reads the columns
  from the table's data file.
- `PastImportsTableStatus` takes the status's words and tone (`{ words, tone }`), not the row, for the same reason:
  read from the row it would import the data file that names it.
- The decisions' row cell ("14 · 2") stays an arrow in the columns: it draws text, not JSX, so it is no component.
  The plan named `ImportDecisionsTableRow`.
- `ImportDecisions` takes no props, so it has no `ImportDecisionsProps`; `importDecisionAnswer` stays private, as
  `pastImportsAnswer` does.
- The cells' `when` is read from `@inventory/ui/Dates.rules`, which `internal/format.tsx` only handed on.
- `DraftHolds.test.ts` changed: opening `./*.data` made its relative import one the imports law refuses.

### What was built (C2)

One commit: the table view's shapes and rules, and the line that says who answered, into the `Assistant/` module.

| Was | Is now | Git |
| --- | --- | --- |
| `src/internal/view.ts` | `src/Assistant/ViewPatch.rules.ts` (`describe`, `applyChange`, `revert`, `applyAll`, `revertAll`, `overtaken`, `takeBack`, type `Kept`; private `labelOf`, `valueSentence` (was `valueWords`), the in-memory `Target` and its readers) | rename (`git mv`, then the shapes and the words taken out) |
| | `src/Assistant/values/Sort.value.ts` (`Sort`) | added |
| | `src/Assistant/values/ViewFilter.value.ts` (`ViewFilter`) | added |
| | `src/Assistant/values/ViewState.value.ts` (`ViewState`) | added |
| | `src/Assistant/values/FilterRestore.value.ts` (`FilterRestore`, private before, with its type and `Encoded`) | added |
| | `src/Assistant/values/Patch.value.ts` (`Patch`; `StoredPatch` and `PatchModel` stay private) | added |
| | `src/Assistant/ViewPatch.data.ts` (`operatorWords`, private before) | added |
| `src/internal/answeredBy.ts` | `src/Assistant/AnsweredBy.rules.ts` (`answeredByLine`); the hand-on of the contract's `modelSentences` and `ModelTrouble` is dropped | `git mv`; git sees a rename (`git show --stat -M 3a1cf898c`: `src/{internal/answeredBy.ts => Assistant/AnsweredBy.rules.ts}`, 14 lines changed) |
| `test/tableView.test.ts` | `test/Assistant/tableView.test.ts` | rename |

Every schema was moved as it was written: no identifier, annotation or encoded field changed. The stored `Patch` text
is pinned by `tableView.test.ts` (the old filter patches, the `isBetween` filter, the JSON schema's descriptions) and
`StoredConversation.test.ts` (the whole conversation as text), both of which passed before and after.

Importers rewritten, each once, to its final path:

- `apps/inventory/src/web/web.main.tsx`: `modelSentences` from `@inventory/catalog-contract/Answer/AiUnavailable.rejection`,
  the contract's own file, which `internal/answeredBy.ts` only handed on (the same object).
- `src/TableAssistant.screen.tsx` (4 lines: the rules and three values), `src/ItemsPage.screen.tsx` (`ViewState`),
  `src/Conversation.state.ts` (the rules, `Patch`, `ViewState`): relative paths into `./Assistant/`.
- Tests: `test/Conversation.test.ts` (`answeredByLine` through `./*.rules`, `Patch` by relative path),
  `test/StoredConversation.test.ts` (four values by relative path), `test/TableAssistant.test.ts` (`ViewFilter` by
  relative path), `test/Assistant/tableView.test.ts` (the rules through `./*.rules`, four values by relative path).
  The values are read by relative path because `./*.value` stays closed: nothing outside the package reads one.
- `docs/kit.md` lines 27 and 267 name the new files. `docs/standards/errors.md` names `answeredByLine` without a path
  and was left. No `vi.mock`, `vi.doMock`, dynamic import, vite config or skill reference (`rg --hidden`) named the
  files or keys.

The keys `./TableViewState` (4 readers, all tests) and `./AnsweredByWords` (the app's `web.main.tsx` and one test) go
in the same commit. `beep.modules` gains `Assistant`. `bun run beep laws encoded --write` was run.

### The ledger lines (C2)

| Ledger | Before | After |
| --- | --- | --- |
| `block-files` | 55 lines, 99 places | 53, 97 |
| `module-folders` | 49 lines | 48 |
| `pattern-keys` | 20 lines | 18 |
| `words` | 8 lines, 15 places | 7, 13 |

- Fell: `internal/view.ts` (block-files 1, pattern-keys 1, words 2), `internal/answeredBy.ts` (block-files 1,
  pattern-keys 1), `test/tableView.test.ts` (module-folders 1). The new files break none of these laws.
- The defaults baseline: `internal/view.ts` `[4, 0, 0, 0]` goes, carried with `from` to
  `Assistant/values/Patch.value.ts` `[1, 0, 0, 0]` (the decode's `O.match(columnFilters, { onNone: A.empty, ... })`)
  and `Assistant/ViewPatch.rules.ts` `[3, 0, 0, 0]` (the three `O.match` lines of `applyChange` and `revert`). No
  place was respelled.
- `bun run beep laws defaults` says four files hold fewer places than their lines; none is a file of this pull request
  (`Workspace.component.tsx`, access-web's `Session.atoms.ts` and `SignIn.rules.ts`, the host's `importRows.ts`), so
  they were left for their owners.

### What was proven (C2)

A new test came first: "each change in the past tense" in `tableView.test.ts`, every operator in its words with its
values, a yes-or-no column's Yes and No, a column the catalog does not name, no value, each order, search, column and
clear. It was written against `internal/view.ts` through the old key and passed there, then moved with the file. A
second new test, "a filter on a column the table does not describe" (a text filter of the first value, an empty one
when none is given), was written after the move: breaking `ViewFilter`'s two constructor defaults showed no test held
them.

Each change below was made once on the moved code, run, seen to fail, and undone:

- `operatorWords` saying "is under" for `lt`: the operator test failed.
- `valueSentence` giving No for "true", and "and" for "or" in a list: the two new words tests failed.
- `Patch` encoding an all-columns restore as `columnFilters`: the old-filter-patches test failed.
- `answeredByLine` spelling "Openrouter": `Conversation.test.ts` "who answered, in a line" failed.
- `ViewFilter`'s default variant "number", and its default value "x": the new unknown-column test failed each time.

`bun run check:changed` passed: catalog-web 627 tests in 73 files, the app 246 in 48, every root law.
`bunx fallow architecture --cycles` found no cycle. `tsrs` passed for catalog-web's source and tests.

### The build after (C2)

`bun run build` in `apps/inventory` after C1 and after C2, exit 0 both times: 66 lines of JavaScript each (65 chunks
and the Worker's bundle), the same names. Two sizes moved by 0.01 kB: `ItemsPage.screen` 51.40 to 51.39 kB and
`ReviewDraft.atoms` 48.51 to 48.50 kB. The table view's rules sit in the Items page's chunk, as before.

### Not checked (C2)

- Not seen on screen: this session started no dev server.
- `bun run check` (the full check) was not run.
- No test reads `web.main.tsx`'s `modelSentences`; the type-check holds the import, and it is the object the old file
  handed on.

### What differs from the plan (C2)

- `FilterRestore` has a value file of its own (`values/FilterRestore.value.ts`). It was private to `view.ts`, but both
  `Patch` and the rules (`applyChange`, `revert`) build and read it, so it is a shape another file imports. The plan
  listed four value files, not five.
- `valueSentence` stays private: nothing outside the rules file reads it. `operatorWords` is exported, since the rules
  read it from the data file.
- The defaults line of `view.ts` was carried with `from` to both files rather than followed by the rename, as C1 did
  for its screen.

### What was built (C3)

One commit: the assistant's kept conversation into `Assistant/`. `Conversation.state.ts` was no machine (it read and
wrote the browser's storage), so by the decision of 2026-11-29 ("a web state file has one shape", its finding on this
file) it becomes values, rules and a browser file, and no `.state.ts` is left of it. Nothing of it needed the five
names (`State`, `Message`, `Intent`, `initial`, `update`) or the decisions of 2026-12-03 on `update` and guards:
there is no transition, and its one predicate, `lastAnsweredByRules`, reads a list of entries, not a state, so it
went to the rules with the other two functions.

| Was | Is now | Git |
| --- | --- | --- |
| `src/Conversation.state.ts` | `src/Assistant/Conversation.browser.ts` (`readConversation`, `writeConversation`; the private decoders and the storage holder) | `git mv`, then the shapes and the rules taken out; the commit shows a delete and an add, since most of the file left |
| `src/TableAssistant.screen.tsx` (`keptVisibility` only) | `src/Assistant/Conversation.browser.ts` (`keptVisibility`: the columns a kept conversation left, read from storage for the Items table's first state) | moved |
| | `src/Assistant/values/Applied.value.ts` (`Applied`) | added |
| | `src/Assistant/values/Entry.value.ts` (`Entry`, with its static `undo`) | added |
| | `src/Assistant/values/Conversation.value.ts` (`Conversation`, `emptyConversation`) | added |
| | `src/Assistant/values/ConversationFromV1.value.ts` (`ConversationFromV1`; `EntryV1`, `ConversationV1`, `LegacyRules`, `answeredByV1` and `fromV1` private) | added |
| | `src/Assistant/Conversation.rules.ts` (`answererName`, `lastAnsweredByRules`, `conversationKey`) | added |
| `test/Conversation.test.ts` | `test/Assistant/Conversation.test.ts` | rename |
| `test/StoredConversation.test.ts` | `test/Assistant/StoredConversation.test.ts` | rename |

The stored key (`progressKey({ ...scope, screen: \`assistant:${table}\` })`), the version tag 2, every field and
annotation, and the version 1 reading are moved as they were written. `StoredConversation.test.ts` pins the key and
the whole record as text, and `Conversation.test.ts` the version 1 reading; both passed before and after.

Importers rewritten, each once, to its final path:

- `src/TableAssistant.screen.tsx`: its two named picks from the state file became six imports from
  `./Assistant/Conversation.browser.ts`, `Conversation.rules.ts` and three values; it no longer exports
  `keptVisibility`, nor imports `ProgressScope`.
- `src/ItemsPage.screen.tsx`: `keptVisibility` from `./Assistant/Conversation.browser.ts`.
- Tests: `test/Assistant/Conversation.test.ts` and `StoredConversation.test.ts` (the rules through `./*.rules`; the
  browser file and the values by relative path, since `./*.browser` and `./*.value` stay closed: nothing outside the
  package reads them), `test/TableAssistant.test.ts` (left in place for C4; `conversationKey` through `./*.rules`,
  `writeConversation` and `emptyConversation` by relative path), `test/Draft/RefusedStorage.test.ts` (it read the
  state file whole as `ConversationState`; now three names by relative path).
- `docs/kit.md` line 267 and `.claude/agents/domain.md` line 318 name the browser file. No `vi.mock`, `vi.doMock`,
  dynamic import, vite config or skill reference under `.agents/` named the file or the key.

The key `./Conversation` (4 test readers) goes in the same commit. `./*.state` stays open for `Upload.state.ts` and
`Draft/Draft.state.ts`. `bun run beep laws encoded --write` was run.

### The ledger lines (C3)

| Ledger | Before | After |
| --- | --- | --- |
| `block-files` | 53 lines, 97 places | 49, 86 |
| `fast-refresh` | 6 lines, 23 places | 6, 22 |
| `module-folders` | 48 lines | 45 |
| `pattern-keys` | 18 lines | 17 |

- Fell: `Conversation.state.ts` (block-files 5, module-folders 1, pattern-keys 1), `test/Conversation.test.ts` and
  `test/StoredConversation.test.ts` (block-files 1 and module-folders 1 each), `test/TableAssistant.test.ts`
  (block-files 1: it named picks from the state file). `TableAssistant.screen.tsx` was lowered from 9 to 6 in
  block-files (the two picks, and `keptVisibility`, a function a screen file may not export) and from 7 to 6 in
  fast-refresh (`keptVisibility` again); its other lines wait for C4. The new files break none of these laws.
- The defaults baseline: `Conversation.state.ts` `[1, 0, 0, 0]` (the `O.match` that gives back an empty conversation
  when none can be read) went to `Assistant/Conversation.browser.ts`, carried `[1, 0, 0, 0]` with `from`. No place was
  respelled.

### What was proven (C3)

A new test, "undoing a request" in `Conversation.test.ts`: a change the person removed is not taken back again when
its request is undone, even after the person changed the same part of the table by hand. Breaking `Entry.undo` so that
it took back removed changes showed no test held this; the test was written after the move, on code moved line for
line, and it failed on the break.

Each change below was made once on the moved code, run, seen to fail, and undone:

- The key's screen `assistants:` for `assistant:`: "is kept under the person's scope and the table's name" failed.
- `answererName` saying "rules", and `lastAnsweredByRules` reading the model's case: the two "who answered the
  assistant" tests failed.
- A conversation that cannot be read not erased: "starts empty and is erased" failed.
- Version 1 not read, and a version 1 "Rules" not told from a model: "a conversation kept as version 1" failed.
- The version tag 3: the version 1 test and two stored-text tests failed.
- `Applied`'s `removed` defaulting to true: "undoes a request in reverse and keeps ... the saved removal flags"
  failed.
- `keptVisibility` reading another table's key: `TableAssistant.test.ts` "hides and shows columns for the person in
  the organization it was asked in, and for nobody else" failed.

`bun run check:changed` passed before the commit: catalog-web 629 tests in 73 files, the app 246 in 48, every root
law. `bunx fallow architecture --cycles` found no cycle;
`Entry.value.ts` reads `ViewPatch.rules.ts`, which reads only the view's values, so the imports run one way. `tsrs`
passed for catalog-web's source and tests.

### The build after (C3)

`bun run build` in `apps/inventory`, exit 0: the same 66 lines as after C1 and C2, the same names. Against C1,
`ItemsPage.screen` is 51.39 kB (was 51.40) and `ReviewDraft.atoms` 48.50 kB (was 48.51); every other chunk kept its
size. The conversation's code sits in the Items page's chunk, as before.

### Not checked (C3)

- Not seen on screen: this session started no dev server.
- `bun run check` (the full check) was not run.

### What differs from the plan (C3)

- The version 1 reading is its own value file, `ConversationFromV1.value.ts`, not private to `Conversation.value.ts`:
  the browser file decodes with it, so it is a shape another file imports.
- `keptVisibility` moved here, in C3, with the browser file it reads through, not in C4 with the screen. The plan
  gives it the browser file too; only the part differs.

### What was built (C4)

One commit: the table assistant's screen into the `Assistant/` module, its one request out of `Items.atoms`, and
`useTableView` renamed `tableView`.

| Was | Is now | Git |
| --- | --- | --- |
| `src/TableAssistant.screen.tsx` | `src/Assistant/TableAssistant.component.tsx` (`TableAssistant` and `TableAssistantProps`, which was an inline type; private `TablePrompt`, `readPrompt` and `bringNewest`) | rename (`git mv`, then the rest taken out) |
| | `src/Assistant/TableAssistant.atoms.ts` (`conversationOf`, `noConversation`, `assistantOf`, `assistantPendingOf` (was the private `assistantPending`), `noPending`, `assistantScreenOf` (was `assistantScreen`), `assistantPresentOf` (was `assistantPresent`), `lastLineOf` (was the private `lastLine`), `noLine`, type `LastLine`, and `askAssistant`; `drawings` and `AssistantUi` stay private) | added |
| | `src/Assistant/TableAssistant.runtime.ts` (`askingFrom`, `stillAsked`: each reads the registry) | added |
| | `src/Assistant/TableView.rules.ts` (`tableView`, was `useTableView`; `whoAnswered`, `suggestionsFor`, type `AssistedTable`; the three equivalences and type `TableView` private) | added |
| | `src/Assistant/values/AssistantScreen.value.ts` (`AssistantScreen`, identifier `"AssistantScreen"`) | added |
| | `src/Assistant/values/AskedFrom.value.ts` (`AskedFrom`, identifier `"AskedFrom"`) | added |
| `src/Items.atoms.ts` (`askAssistant` only) | `src/Assistant/TableAssistant.atoms.ts` | moved; `Items.atoms.ts` keeps the rest for pull request I |
| `test/TableAssistant.test.ts` | `test/Assistant/TableAssistant.test.ts` | rename |

The perKey atoms take the `Of` names the atom-names law asks of an atoms file's exports. Every schema, identifier,
description and text a person reads was moved as it was written. `askAssistant` is the same `apiRuntime.fn`; it reads
`ViewRequest` as a type now, and the component still reads it as a value, so nothing new is loaded at import.

Importers rewritten, each once, to its final path or key:

- `src/ItemsPage.screen.tsx` (1 line): `TableAssistant` from `./Assistant/TableAssistant.component.tsx`.
- `apps/inventory/test/web/session.test.ts` (1 line, a dynamic `import()`): `@inventory/catalog-web/Assistant/TableAssistant.atoms`
  for `assistantOf`.
- `test/Assistant/TableAssistant.test.ts`: the atoms, the runtime and the rules through `./*.atoms`, `./*.runtime` and
  `./*.rules`; the values and the browser file by relative path (`./*.value` and `./*.browser` stay closed).
- `useTableView` had no reader in the app: its one reader outside the file was this test. The plan's "1 app line" was
  written before the app stopped reading it.
- `docs/kit.md:267`, `docs/architecture.md:301` and `.claude/agents/frontend.md:46` name the component file. No `vi.mock`,
  `vi.doMock`, vite config or skill reference under `.agents/` (`rg --hidden`) named the file, its key or the moved
  names. `docs/architecture.md:241` names `TableAssistant` as the server's service in a diagram and was left.

The key `./TableAssistant` (2 readers: the test and `session.test.ts`) goes in the same commit. No key is opened:
`./*.atoms`, `./*.runtime` and `./*.rules` were already open, and `./*.data` since C1. `Assistant` was already in
`beep.modules` (C2). `bun run beep laws encoded --write` was run.

### The ledger lines (C4)

| Ledger | Before | After |
| --- | --- | --- |
| `atom-builds` | 8 lines, 44 places | 7, 35 |
| `block-files` | 49 lines, 86 places | 48, 80 |
| `fast-refresh` | 6 lines, 22 places | 5, 16 |
| `module-folders` | 45 lines | 43 |
| `pattern-keys` | 17 lines | 16 |
| `props-types` | 11 lines, 14 places | 10, 13 |
| `unchecked` | 22 lines, 100 places | 22, 100 |
| `test-asserts` | 32 lines, 119 places | 32, 119 |

- Fell: `TableAssistant.screen.tsx` (atom-builds 9, block-files 6, fast-refresh 6, module-folders 1, pattern-keys 1,
  props-types 1) and `test/TableAssistant.test.ts` (module-folders 1). The new files break none of these laws.
- Re-keyed by the rename git sees, with no `from`: `unchecked` `TableAssistant.screen.tsx` 5 is now
  `Assistant/TableAssistant.component.tsx` 5 (the `ViewRequest.make` and the four `Entry.make` of the component's
  `send`, all still there); `test-asserts` `test/TableAssistant.test.ts` 1 is now `test/Assistant/TableAssistant.test.ts` 1.
- `Items.atoms.ts` stays at 3 in `unchecked`. The plan said `askAssistant` held one of its places and would carry it
  as `{ places: 6, from: [TableAssistant.screen.tsx, Items.atoms.ts] }`; on this tree it holds none (its three are
  `ItemQueryParams.make`, `ItemSort.make` and `ItemFilter.make` in `itemsPage`, and the request is built in the
  component), so nothing is carried and no line changed.
- The defaults baseline: `TableAssistant.screen.tsx` `[2, 0, 0, 0]` went to `Assistant/TableAssistant.component.tsx`,
  carried `[2, 0, 0, 0]` with `from`, as C1 to C3 wrote theirs: both places (the `O.match` of `record`'s visibility and
  the header's `O.match` of the last request) stayed in the component. `laws defaults --write`, run and undone, lowers
  only the four files of other packages C2 named.

### What was proven (C4)

New tests in `test/Assistant/TableAssistant.test.ts`, written after the move (the shapes were not exported before,
and `whoAnswered` and `suggestionsFor` were private): a view written only where it changed, and the search only on a
table that has one; the suggestions for a table's columns, and none but "Clear" when nothing fits; who answered, with
the rules' reason or the model's note; the identifiers, descriptions and encoded shapes of `AssistantScreen` and
`AskedFrom`.

Each change below was made once on the moved code, run, seen to fail, and undone:

- `tableView` writing the search on a table with none; writing the sort when it had not changed: the write test failed.
- "Only" respelled "Just"; a column that cannot be hidden offered to hide: the suggestions test failed.
- The rules' reason dropped for the model's note: the who-answered test failed.
- The identifier `"AssistantScreens"`, and `"Asked"` for `"AskedFrom"`: the shapes test failed.
- `stillAsked` not comparing the drawing: "is not applied once the person has left the table" failed.
- `assistantPresentOf` not taking its drawing back when it leaves: the same test failed.
- `assistantOf` made a plain atom, not one member's: the app's `session.test.ts` "is one member's ... gone in another
  organization" failed, so its dynamic import of the new key is live.

`bun run check:changed` passed before the commit: catalog-web 633 tests in 73 files, the app 246 in 48, every root law.
`bunx fallow architecture --cycles` found no cycle: the component reads the atoms, the runtime and the rules; the
runtime reads the atoms and a value; the atoms read the browser file and the values; the rules read the values only.
`tsrs` passed for catalog-web's source and tests. No package's `mutants/` names a file this part moved.

### The build after (C4)

`bun run build` in `apps/inventory` before and after C4, exit 0 both times: 66 lines of JavaScript each, the same
names but one. The 3.09 kB chunk Rollup named `collapsible` is now named `CatalogForms.runtime`, the same size: Rollup
names a shared chunk after one of its modules, and the order it met them in moved. Five chunks grew by 0.01 or 0.02 kB
(`index` 1,414.01 to 1,414.02, `ImportPage.screen` 58.34 to 58.35, `ReviewStep.screen` 259.07 to 259.08,
`Workspace.component` 18.59 to 18.60, `ItemsPage.screen` 51.39 to 51.41): each names that chunk, and the new name is
nine letters longer. The assistant's code stays in the `ItemsPage.screen` chunk, which is lazy as before; it was never
a chunk of its own, since the Items page imports it statically.

### Not checked (C4)

- Not seen on screen: this session started no dev server.
- `bun run check` (the full check) was not run.
- The component itself (the panel drawn, a request sent and applied) is drawn by no test, before or after; the type
  check holds its imports, and its body moved line for line but for the three renamed atoms and `tableView`.

### What differs from the plan (C4)

- No unchecked place was carried, and `Items.atoms.ts` was not lowered: `askAssistant` holds none on this tree (above).
- `useTableView` had no app line to rename; only the test read it.
- `drawings` stays private: only `assistantPresentOf` reads it. `lastLineOf`'s type `LastLine` is exported, since the
  component's `bringNewest` takes it.
- `assistantPendingOf`, `assistantScreenOf`, `assistantPresentOf` and `lastLineOf` are the names the plan gave; the
  old names were the screen's.

### Review fixes

Two reviewers read C1 to C4. What each finding came to:

- The C2 table said the `answeredBy.ts` move showed as a delete and an add. It shows as a rename (above, corrected).
  Only `ImportDecisions.screen.tsx` (C1, 214 lines deleted) and `Conversation.state.ts` (C3, 225 lines deleted) show
  as a delete and an add.
- `Conversation.state.ts` is not a rename git can follow: `git log --follow` and blame on `Conversation.browser.ts`
  start at `9dd5bb2d0`. No ledger number is touched by it (its lines fell, and the defaults line was carried with
  `from`), and the moved bodies of `readConversation` and `writeConversation` are the old text. Left as it is; a later
  split like this one keeps enough of the old text in the renamed file for git's 50% similarity to hold.
- The pins of `AssistantScreen` and `AskedFrom` were written after the move: both classes were private to the screen,
  so no test could reach them before. Their text was compared with `db565eec:TableAssistant.screen.tsx` by diff: the
  fields, the identifiers, the descriptions and the encoded namespaces are the same; only `export` was added.
- The two tests written after the move, "a filter on a column the table does not describe" (`tableView.test.ts`)
  and "undoing a request" (`Conversation.test.ts`), were run against `db565eec` in a scratch worktree (removed after),
  with the old paths (`@inventory/catalog-web/TableViewState`, `@inventory/catalog-web/Conversation`) and their own
  fixtures: both passed, and both failed once when an expected value was changed.
- `answeredByLine` has no reader in any source file, before this pull request or after; only
  `test/Assistant/Conversation.test.ts` reads it, and `docs/kit.md` lists it. The "Answered by the rules" words on the
  review come from `internal/WhyFlagged.tsx`. Left as it is: this pull request did not make it so, and whether the
  line comes back on a screen or goes is the kit list's question, not this step's.
- `Activity/ImportDecisions.data.ts`: the docblock's stray apostrophe is gone, and it reads "The columns are in
  `ImportDecisionsTable.data.ts`".
- `test/Activity/PastImports.test.ts` imports the component as `PastImports`; the contract's answer of the same name is
  now `PastImportsRead` in that test, so the old name `PastImportsList` is gone.
- No screen was seen by either reviewer or by this commit; the orchestrator's walk is still to do.

### After the merge of main, and the screen check of pull request C

Done by the orchestrating session after the review.

`main` brought the comment-paths law (a comment names code by its identifier, never by a repository path). Three
comments of this pull request broke it and were rewritten: `Assistant/AnsweredBy.rules.ts` (now "`modelSentences`,
beside its `AiUnavailable`"), `Assistant/values/Patch.value.ts` (the two tests named in words) and `Items.atoms.ts`
(the new sentence names `askAssistant`). The ledger line of the moved `internal/answeredBy.ts` (3) is gone: the file
names no path any more. `Items.atoms.ts` stays at its 1.

Seen in the headless browser at 1440 px on a dev server of this branch (port 5177, plain Vite, a fresh local
database, no AI key):

- The import's first screen, after one import: "Imported before" with File, Status, Items, When; "items_clean.csv |
  Imported | 25 | Dec 3, 7:49 AM", the file a link to `?import=<id>&step=result`.
- Activity, Imports, after two imports: File, Status, Items, Not imported, Rows, Confirmed by, When;
  "items_messy.csv | Imported | 155 | 45 | 200 | Dana Whitfield" and "items_clean.csv | Imported | 25 | 0 | 25 |
  Dana Whitfield", each file a link to its result.
- Activity, Decisions (20): Item, Row, Field, Was, now, Proposed by, Decided by, Basis, File, When; "YYE-9806 | 8 |
  First received | was Jun 19, 2024 | now 2024-06-19 | Rule · high | Rule | "Jun 19, 2024" on 1 row is 2024-06-19
  written another way; it has no other reading. | items_messy.csv", the file a link to its result.
- Items, "Ask the table assistant": "Say what you want to see in Items" and the suggestions "Sort by Name", "Only
  components", "Hide SKU", "Clear". "Sort by Name" sent: the address read `/items?sort=name.asc`, the first row
  "Aluminum Box 12x12x8", and the panel "Answered by Rules | No AI key is set, so the rules answered. | Applied
  changes | Undo | Sorted by Name, A to Z" with the line of what the rules read under it.
- A refresh kept the sort and the conversation; the browser held `progress:v1:org_prairie:mem_dana:assistant%3AItems`.
  Undo after the refresh: the address read `/items` and the first row "Brass Washer M6", as before the request.
- No page error. The console's errors were the failed WebSocket of the live read.

Not seen on screen: the pills "Taken back" and "Opened again", "taken back" on a decision, the line of older imports
not listed, an answer by a model, the sentence for an answer that came after leaving Items, a hidden column kept
over a refresh, phone width, a build. On the review, "Accept for the 2 ticked" was pressed and three seconds later
the button still read "Import 155, skip 45"; the review is not this pull request's, and it was not compared with
`main`.

## Pull request D: `Import/`, `Match/` and the first `Result/` file

On `ui-grammar/step-12-d-import-match`, cut at `3b04fdd4` (pull request C's head, with `main` merged in, while C
waited on its checks). All five parts are built. D1 moved the import’s words, D2 its address, D3 its page,
D4 its atoms and D5 the Match step. The browser walk on a fresh database remains to be done.

### The build before anything moved

`bun run build` in `apps/inventory` at `3b04fdd4`, exit 0: 66 lines of JavaScript (the client's chunks, the
Worker's bundle and the server's). The ones this part touches: `format` 2.50 kB (the import's words, a chunk of its
own shared by the four steps and Items), `SavedProgress.atoms` 2.18 kB, `NotSet.component` 101.94 kB (Rollup's name
for the shared table code), `ResultStep.screen` 9.66 kB, `MatchStep.screen` 3.36 kB, `ReviewStep.screen` 259.08 kB,
`ImportPage.screen` 58.35 kB, `ItemsPage.screen` 51.41 kB, `Workspace.component` 18.60 kB.

### What was built (D1)

| Was | Is now | Git |
| --- | --- | --- |
| `src/internal/format.tsx` | `src/Import/ImportWords.rules.ts` (`leftToDecide`, `heldBackSentence`, `notImportedColumn`) | rename (`git mv`, then the rest taken out; `git show -M f751c5720`: `{internal/format.tsx => Import/ImportWords.rules.ts}`) |
| | `src/Import/ImportWords.data.ts` (`importWords`, `reviewStepWords`) | added |
| | `src/Result/ResultTable.component.tsx` (`ResultTableText`, was `Text`; `ResultTableOutcome`, was `OutcomePill`; each with its Props; private `outcomeTone`) | added |
| | the hand-on of `day`, `when` (`Dates.rules`) and `download` (`saveCsv` of `SaveFile.browser`) | dropped: readers import the kit's own files |

Importers rewritten, each once, to its final path (9):

- `src/UploadStep.screen.tsx` (`leftToDecide`), `src/MatchStep.screen.tsx` (`notImportedColumn`),
  `src/ReviewStep.screen.tsx` (`reviewStepWords` from the data file, `heldBackSentence` and `notImportedColumn` from the
  rules), `src/Activity/ImportDecisions.rules.ts` (`importWords`), `src/ItemsPage.screen.tsx` (`day`, `when` from
  `@inventory/ui/Dates.rules`), `src/ResultStep.screen.tsx` (`importWords`, `notImportedColumn`, the two cells as
  `<ResultTableText>` and `<ResultTableOutcome>`, `when` from `Dates.rules`, `saveCsv` from `SaveFile.browser`).
- Tests: `reviewHonesty.test.ts`, `Draft/TakenBackWords.test.ts` and `Review/ReplacedItems.test.ts` read
  `@inventory/catalog-web/Import/ImportWords.rules`.
- `docs/ui.md` and `docs/architecture.md` name `Import/ImportWords.data.ts` where they named `internal/format.tsx`.
- No `vi.mock`, `vi.doMock`, dynamic import, vite config, `.claude/agents` file or skill reference (`rg --hidden`) named
  the file or its key. `Words.test.ts:164` names `packages/x/web/src/internal/format.tsx`, a made-up path for the
  law's own test, and was left.

The key `./ImportWords` goes in the same commit. `beep.modules` gains `Import` and `Result`: each folder joins the list
in the commit that gives it its first file. `bun run beep laws encoded --write` was run.

The laws' own files:

- `Defaults.check.ts`: the `normalise` exception for format's trim ("a reviewed cell's whitespace made visible") names
  `Result/ResultTable.component.tsx`, where `ResultTableText`'s trim now is. Writing the file before the exception
  followed, the defaults hook refused it ("holds 1 normalise, and may hold 0"), which proves the exception is used.
- `Words.test.ts`, "passes the status words the documents name": it reads `Import/ImportWords.data.ts` and expects
  `importWords` not to be found there, since a words table in a data file passes.

### The ledger lines (D1)

| Ledger | Before | After |
| --- | --- | --- |
| `block-files` | 48 lines, 80 places | 47, 79 |
| `fast-refresh` | 5 lines, 16 places | 4, 8 |
| `pattern-keys` | 16 lines | 15 |
| `props-types` | 10 lines, 13 places | 9, 11 |
| `words` | 7 lines, 13 places | 6, 10 |

- Fell: `internal/format.tsx` (block-files 1, fast-refresh 8, pattern-keys 1, props-types 2, words 3). The three new
  files break none of these laws, nor component-names, module-folders or comment-paths. Nothing was carried.
- The defaults baseline names neither file: format's one trim was under the exception above, not the baseline.

### What was proven (D1)

New tests came first, written against `internal/format.tsx` through `./ImportWords` and passing there, then re-pointed
to the new files, where they passed unchanged: `test/Import/ImportWords.test.ts` (every status word, the review step's
two, `notImportedColumn` for 20, 1 and 0 rows) and `test/Result/ResultTable.test.ts` (a value as written, spaces kept;
"Not set" for empty and for spaces only; each outcome's pill in its word and tone, as `StatusPill` draws it).
`leftToDecide` and `heldBackSentence` were already pinned (`reviewHonesty.test.ts`, `TakenBackWords.test.ts`,
`ReplacedItems.test.ts`).

Each change below was made once on the moved code, run, seen to fail, and undone:

- `ResultTableText` without its trim: "is Not set where the file left it empty or wrote only spaces" failed.
- Already there's pill in the success tone: "is the outcome's word in the outcome's tone" failed.
- "Taken Back" for "Taken back": the words test and the pill test failed.
- `reviewStepWords.stored` as "Imported": "gives the review step the words it shares" failed.
- "rows have" for one row in `notImportedColumn`: its test failed.
- `leftToDecide` saying "Nothing left": `reviewHonesty.test.ts` failed.
- `importWords` built by a function in the data file: the tooling's words test failed.

`bun run check:changed` before the commit: catalog-web 644 tests in 76 files, the tooling 2308, every law but
`dual:check`, which fails on `packages/tooling/tool/cli/src/commands/Check/HostBudget.service.ts:68` alone. That file
is `main`'s, unchanged here (`git diff 3b04fdd46 -- <file>` is empty), and the orchestrator named it as `main`'s own
failure at this base. The format check first failed on six re-pointed files and passed after `bun run format`.

### The build after (D1)

Exit 0, 68 lines. The lazy chunks are all there (`Reader.main`, `Csv.rules`, `Xlsx.rules`, `MatchStep.screen`,
`ReviewStep.screen`, `ResultStep.screen`, `NotImported.rules`, `ReviewDraft.atoms`, the pages). What moved:

- `format` 2.50 kB is gone. In its place `ImportWords.rules` 3.57 kB (the sentences, with `SavedProgress.atoms`'s code,
  whose 2.18 kB chunk went: Rollup put the two in one chunk, as they have the same readers now), `ImportWords.data`
  0.20 kB and `StatusPill.component` 0.57 kB.
- The shared table chunk is named `use-data-table` 101.84 kB, and `NotSet.component` is a 0.15 kB chunk of its own (it
  was the 101.94 kB one's name).
- `ResultStep.screen` 9.66 to 10.09 kB (its two cells now sit in its own chunk), `MatchStep.screen` 3.36 to 3.42,
  `ImportPage.screen` 58.35 to 58.41, `ItemsPage.screen` 51.41 to 51.45, `ReviewStep.screen` 259.08 to 259.18,
  `Workspace.component` 18.60 to 18.69, `PastImports.atoms` 1.87 to 1.89; three chunks moved by 0.01 kB.
- `index` (the first download) 1,415.61 to 1,415.71 kB. It names the two `ImportWords` chunks only in its list of
  what the lazy chunks need, never as a static import.

### What was built (D2)

| Was | Is now | Git |
| --- | --- | --- |
| `src/internal/route.ts` | `src/Import/ImportAddress.rules.ts` (`stepInAddress`, `importInAddress`, `importAddress`) | rename (`git show -M 7a8dc85ad`: `{internal/route.ts => Import/ImportAddress.rules.ts}`, 14 lines changed) |
| | `src/Import/values/ImportStep.value.ts` (`ImportStep`, with its type and `Encoded`) | added |

The schema moved as it was written: no identifier (it had none), the same description, the same four literals in the
same order. The two files import nothing of catalog-web but the value, so the first download gains nothing.

Importers rewritten, each once, to its final path (13):

- Source, by relative path: `ImportPage.screen`, `UploadStep.screen`, `MatchStep.screen`, `ReviewStep.screen`,
  `ResultStep.screen`, `ReviewDraft.atoms`, `Upload.atoms`, `internal/SheetButton.tsx`,
  `Activity/PastImportsTable.component`, `Activity/ImportDecisionsTable.component` (10).
- The app: `Workspace.component.tsx` and `Preload.browser.ts` read `@inventory/catalog-web/Import/ImportAddress.rules`
  and `@inventory/catalog-web/Import/values/ImportStep.value`.
- Tests: `RemoveImportAddress.test.ts` (the rules' key) and the new `Import/ImportAddress.test.ts`.
- No `vi.mock`, `vi.doMock`, dynamic import, vite config, document or skill reference named the file or its key.
  `PatternKeys.test.ts:491` names `./src/internal/route.ts` as a made-up target of the law's advice, and was left.

The keys: `./Route` goes; `./*.value` opens, since the app reads `ImportStep`. With it open, the imports law refuses a
relative path to a value file from a test, so `bun run beep laws imports --write` rewrote 27 test files (Assistant 4, Draft 14 and
the draft world's three support files, Notices 1, Reading 3, `RemoveImport.test.ts`, `UploadOwner.test.ts`) to read
their value files through the key, and `bun run format` sorted them. None of them mocks a value file.
`bun run beep laws encoded --write` was run (1733 drift tests, as before).

### The ledger lines (D2)

| Ledger | Before | After |
| --- | --- | --- |
| `block-files` | 47 lines, 79 places | 46, 78 |
| `pattern-keys` | 15 lines | 14 |

- Fell: `internal/route.ts` (block-files 1, pattern-keys 1). The new files break no law. Nothing was carried; the
  defaults baseline names neither file.

### What was proven (D2)

`test/Import/ImportAddress.test.ts` came first, written against `internal/route.ts` through `./Route` and passing
there: the address of a step (`/?import=<id>&step=review`, the import first), the dual's step-first form, every step
written and read back, the four steps in the page's order, and a step in another case naming none. Each change below
was made once on the moved code, run, seen to fail, and undone:

- The address written step first: the two address tests failed.
- `importAddress` made `dual(1, …)`: both test files failed to load.
- `stepInAddress` reading `Step=`: the read-back test and `RemoveImportAddress.test.ts`'s step test failed.
- `ImportStep`'s literals in another order: "are the four the page shows, in its order" failed.
- `importInAddress` taking any text as an id: `RemoveImportAddress.test.ts`'s malformed-id test failed.

`bun run check:changed` before the commit: catalog-web 644 tests, the app 246 in its fast project, the tooling 2308,
every law but `dual:check`, again only at `HostBudget.service.ts:68`. `bunx fallow architecture --cycles` found no
cycle. `tsrs` passed for catalog-web (source and tests) and the app.

### The build after (D2)

Exit 0, the 68 lines of D1, the same names and sizes but `Workspace.component` 18.69 to 18.70 kB.

### Checked again before this section was committed

The session that built D1 and D2 was cut off before it committed this section. The next session read both commits
against the plan: the moved code is the old code to the character (the trim, the words, the address, the four
literals), the `Defaults.check.ts` exception and the words test follow the files, no reader names `internal/format`,
`internal/route`, `./ImportWords` or `./Route` any more (`rg --hidden`; only the laws' own made-up paths and older
goal documents name them), and `Import` and `Result` are in `beep.modules`. `bun run check:changed` on `7a8dc85ad`
with this section staged: 89 of 90 tasks passed (the app's 246 fast tests among them), and `dual:check` failed only at
`HostBudget.service.ts:68`, as before. Nothing was missing, so nothing was added.

### Not checked (D1 and D2)

- Not seen on screen: this session started no dev server.
- `bun run check` (the full check) was not run.
- `bun run format` reordered the address imports in eight source files (the value's line and the rules' line swapped
  places). Both files do no work at import beyond building `ImportStep`, so the order of import-time work is
  unchanged; no test reads that order.
- The plan's `test/Import/` and `test/Match/` moves of the existing tests (`ImportPage`, `RemoveImportAddress`,
  `RemoveImport`, `ImportViewAnswers`, `ModelColumnMatch`) are not made here: they read `./Imports` and `./ImportPage`,
  which D3 and D4 change. They are left with those parts.

### What differs from the plan (D1 and D2)

- `Import` joins `beep.modules` in D1, with `Result`, not at the end of the pull request: D1 gives the folder its first
  file, and the step's rule is that a folder joins in that commit.
- `./*.value` opening made 27 test files read value files through the key; the plan did not count them.
- The plan counted 10 importers of format; there are 9 (6 source files, 3 tests) beside the docs, and the two new
  tests.
- `internal/SheetButton.tsx` reads `importAddress` too: the plan's "10 src files" included it without naming it.

### What was built (D3)

`1a7384c9a`. The build before it is the one after D2 (69 lines of JavaScript at `5c9557d05`, rebuilt by this session
before any change: `ImportPage.screen` 58.41 kB, `Imports.atoms` 70.90 kB, `MatchStep.screen` 3.42 kB,
`ReviewStep.screen` 259.18 kB, `ResultStep.screen` 10.09 kB, `Workspace.component` 18.70 kB, `index` 1,415.71 kB).

| Was | Is now | Git |
| --- | --- | --- |
| `src/ImportPage.screen.tsx` | `src/Import/ImportPage.screen.tsx` (`ImportPage`; `steps`, `isGone` and the three lazy steps stay private) | rename (`git show -M 1a7384c9a`: `{ => Import}/ImportPage.screen.tsx`) |
| | `src/Import/ImportPage.atoms.ts` (`readAgainWhenBackOf`, was `readAgainWhenBack`; `readAgain`, `nothingToFollow`, `noImport`, now exported) | added |
| | `src/Import/NotReadAgain.component.tsx` (`NotReadAgain` and `NotReadAgainProps`) | added |
| `test/ImportPage.test.ts` | `test/Import/ImportPage.test.ts` | rename |

The three later steps were already drawn as `<LazyScreen key=… screen={…} />` (pull request A); each `import()` now
names `../<Step>.screen.tsx` and stays inside its module-level `loadChunk`. There is no default export to keep: the
plan's "the default export is kept" did not match the code.

Importers of the key, rewritten once to `@inventory/catalog-web/Import/ImportPage.screen` (5): the app's
`Workspace.component.tsx` (the lazy page) and `Preload.browser.ts` (the prefetch), `root.test.ts` (a dynamic import),
the `vi.mock` of `workspace.test.ts`, and the moved test (which reads `readAgainWhenBackOf` from the atoms file). The
moved test's own `vi.mock` strings follow it (`../../src/ReviewStep.screen.tsx`, `../../src/UploadStep.screen.tsx`).
Docs: `architecture.md` (2 lines), `kit.md`, `ui.md` and `.claude/agents/frontend.md`. The key `./ImportPage` goes.
`Boundaries.test.ts` and `ComponentNames.test.ts` name `ImportPage` in the laws' own made-up trees and were left.

### The ledger lines (D3)

| Ledger | Before | After |
| --- | --- | --- |
| `atom-builds` | 7 lines, 35 places | 6, 31 |
| `block-files` | 46, 78 | 45, 77 |
| `component-names` | 6, 37 | 5, 36 |
| `fast-refresh` | 4, 8 | 3, 7 |
| `module-folders` | 43 | 41 |
| `pattern-keys` | 14 | 13 |

Fell: `ImportPage.screen.tsx` (atom-builds 4, block-files 1, component-names 1, fast-refresh 1, module-folders 1,
pattern-keys 1) and `test/ImportPage.test.ts` (module-folders 1). Nothing was carried; the new files break no law.

### What was proven (D3)

A new test, "reads the import again when the person asks, and only what could not be read", pins `readAgain` (the
"Read it now" button): after a failed read it asks once, and once the view is read it asks nothing. Made to ask when
the view was read instead of when it failed, it failed, and was undone. The existing tests hold the rest:
`readAgainWhenBackOf` is mounted on every step and reads again on `online` and on a server answer. `bun run
check:changed`: catalog-web 646 tests, the app 246, the tooling 2308 (`Release.test.ts` timed out at 32 s under load
once and passed alone, 43 tests), every law but `dual:check`, which fails only at `HostBudget.service.ts:68`.

### What was built (D4)

`7ad690923`.

| Was | Is now | Git |
| --- | --- | --- |
| `src/Imports.atoms.ts` | `src/Import/Imports.atoms.ts` (`removeImportOf`, was `removeImport`, now through `perKey`; `openImports`, `pastImports`, `giveView`, `importMatching`, `importReviewOf`, `followMatchReviewOf`, `sendColumnMatchOf`, `reopenImport`, `takeBackImport`, `suggestFixes`) | rename (`{ => Import}/Imports.atoms.ts`, 154 lines changed) |
| | `src/Import/ImportView.atoms.ts` (`importViewOf`, `importViewShownOf`, `followRemovalOf`, `importTableOf`, `openWorkbookOf`) | added |
| | `src/Import/Imports.runtime.ts` (`changeView`, `putView`, `putConfirmed`) | added |
| | `src/Import/ImportView.rules.ts` (`viewWith`) | added |
| | `src/Import/Imports.data.ts` (`afterImportChange`) | added |
| | `src/Import/values/OpenWorkbook.value.ts` (`OpenWorkbook`) | added |
| `test/{RemoveImport,RemoveImportAddress,ImportViewAnswers}.test.ts` | `test/Import/` | rename |

The code is the old code with the six names changed. The runtime file imports the view atoms and the data file, and
the atoms file imports the runtime: one way each, and `bunx fallow architecture --cycles` found no cycle. The comment
of `putConfirmed` named a file; it now says "the review's draft sends it", by the comment-paths law, and
`PastImports.atoms.ts`'s comment names `pastImports` alone.

The page keeps one `removeImportOf` entry per distinct import whose card was drawn, for the page’s life.
Drawing the card asks for its write atom before anyone presses Remove. Drawing it again reuses that atom.
The retained size in bytes was not measured.

Every reader rewritten in the one commit (28 files with a static import, besides docs): 12 source files of the package (`ImportPage.screen`,
`ImportPage.atoms`, `ResultStep`, `ReviewStep`, `MatchStep` and `UploadStep` screens, `ReviewDraft.atoms`,
`LiveReview.atoms`, `Upload.atoms`, `ColumnMatch.hook`, `internal/SheetButton.tsx`, `Activity/PastImports.atoms`),
the app's `Workspace.component.tsx` and `ActivityPage.screen.tsx` and the `Preload.browser.ts` comment, its
`workspace.test.ts` (the type and the dynamic import now name `Import/Imports.atoms`), and 14 test files of the
package with `support/catalog.ts`'s comment. `TabRows.test.ts`'s dynamic import of the key became two, of
`Import/Imports.atoms` and `Import/ImportView.atoms`, each with its `notLoaded` string. `docs/architecture.md`'s
example of an exact key names `@inventory/catalog-web/Upload`. The key `./Imports` goes. Left: the laws' made-up
strings in `BlockFiles.test.ts:1664`, `ModuleFolders.test.ts:336`, `uiHoldsCode.ts:16` and `Findings.test.ts`, and
`docs/laws.md`'s example of the rename. No `mutants/` folder names any of these files.

### The ledger lines (D4)

| Ledger | Before | After |
| --- | --- | --- |
| `atom-builds` | 6 lines, 31 places | 5, 30 |
| `atom-names` | 4, 43 | 3, 37 |
| `block-files` | 45, 77 | 44, 76 |
| `module-folders` | 41 | 37 |
| `pattern-keys` | 13 | 12 |
| `test-asserts` | 32, 119 | 32, 119 (two lines re-keyed) |

- Fell: `Imports.atoms.ts` (atom-builds 1, the `Atom.family`; atom-names 6; block-files 1, `OpenWorkbook`;
  module-folders 1; pattern-keys 1) and the three tests' module-folders lines.
- Re-keyed with the test's move, at the same number: block-files `RemoveImport.test.ts` 1, test-asserts
  `RemoveImport.test.ts` 1 and `ImportViewAnswers.test.ts` 1.
- The defaults baseline's `[1, 0, 0, 0]` follows the rename to `src/Import/Imports.atoms.ts`: the fallback stayed in
  that piece, and `defaults:check` passes with it. Nothing was carried with `from`.

### What was proven (D4)

Two new tests, each broken once on the moved code: `test/Import/OpenWorkbook.test.ts` pins the shape's description,
its file's description and, after review, all three field names (changing the description to "that tab" failed), and
`test/Import/Imports.data.test.ts` pins `afterImportChange` as `imports-open`, `imports-past`, `activity` (activity
taken out: failed; no other test saw that). Each change below was made once, run, seen to fail, and undone:

- `putView` putting an earlier revision over a later: `ReviewDraft.test.ts`, "never replaces a later revision" failed.
- `removeImportOf` keeping the staged rows: `RemoveImport.test.ts`, "lets its staged rows go" failed.
- `followRemovalOf` naming a removal when the import is not gone: `TabRows.test.ts`, "names what the person's closed
  tabs kept for it" failed.
- `viewWith` dropping the parts: three `ReviewDraft.test.ts` tests failed.

`bun run check:changed`: catalog-web 647 tests in 78 files, the app 246, the tooling 2308, every law but `dual:check`,
again only at `HostBudget.service.ts:68`. `tsrs` passed for catalog-web, source and tests.

### The build after (D3 and D4)

Exit 0, 69 lines, built once after D4 (not between D3 and D4). The lazy chunks are all there and unchanged in kind:
`MatchStep.screen` 3.42 to 3.38 kB, `ReviewStep.screen` 259.18 (unchanged), `ResultStep.screen` 10.09 to 10.10,
`ReviewDraft.atoms` 48.50 to 48.54. What moved is the shared code Rollup groups:

- `Imports.atoms` 70.90 kB is gone; `ImportView.atoms` 42.59 kB is new; `ImportPage.screen` 58.41 to 83.32 kB.
- The shared table chunk is named `Optimistic.rules` 104.36 kB (was `use-data-table` 101.84 kB); `dropdown-menu`
  34.66 to 32.01; `StatusPill.component` 0.57 to 4.10.
- Those seven add up to 266.38 kB before and after. `index` (the first download) 1,415.71 to 1,415.72 kB.
- `Workspace.component` now reads `ImportView.atoms` (42.59 kB) where it read `Imports.atoms` (70.90 kB), and
  `ActivityPage.screen` reads neither `ImportPage.screen` nor `ImportView.atoms`.

### Not checked (D3 and D4)

- Not seen on screen: this session started no dev server.
- `bun run check` (the full check) was not run.
- The order of import-time work moved inside the import's chunk: `ImportPage.atoms` builds its four atoms before the
  screen module runs, and `ImportView.atoms` builds the view atoms before `Imports.atoms`. No atom reads another at
  build, and no test reads that order.
- `perKey` for `removeImportOf` changes memory, not behaviour; no test measures it.

### What differs from the plan (D3 and D4)

- The plan's "the default export is kept" for `ImportPage`: there is none, so nothing was kept.
- The plan counted 31 importers of `Imports.atoms`; 28 files read it at this base (the askBeforeLeaving hand-on had
  gone with pull request G), plus `TabRows.test.ts`'s dynamic import and the docs.
- Two pins were added that the plan did not list (`OpenWorkbook`, `afterImportChange`), since no test held them.
- `test/ModelColumnMatch.test.ts` was re-pointed to `Import/Imports.atoms` here but not moved: `test/Match/` needs the
  `Match` module, which D5 makes.

### D5. The Match screen, its words and the column picker

Paths in the table start in `packages/catalog/web`. Counts are distinct code readers in this checkout.

| Before | After | Readers |
| --- | --- | --- |
| `src/MatchStep.screen.tsx` | `src/Match/MatchStep.screen.tsx` | One production reader, the lazy import in `src/Import/ImportPage.screen.tsx`. The new render test also reads the screen. Its props now have the name `MatchStepProps`. |
| The three branches of `howWords` in that screen | `src/Match/MatchStep.data.ts` | One, the screen. After review, `ColumnMatch.match` selects the same three labels. The type requires a label for every case. |
| `src/ColumnMatch.hook.ts` | `src/Match/ColumnMatch.hook.ts` | Two, the Match and Review screens. Only the hook import moved in `src/ReviewStep.screen.tsx`. |
| `src/ColumnMatch.rules.ts` | `src/Match/ColumnMatch.rules.ts` | Three, the Match screen, the hook and the model test. The file is byte for byte the same. |
| `test/ModelColumnMatch.test.ts` | `test/Match/ModelColumnMatch.test.ts` | No importers. Its support imports are one level deeper. |
| New | `test/Match/MatchStep.test.ts` | No importers. It draws three rows through the actual screen and reads the visible labels in order. |

Git sees four renames. In `package.json`, `Match` joins `beep.modules` and the exact key `./MatchStep` goes.
A repository-wide hidden-file search found zero callers of the key and no other export target removed by D5.
The Match, Review and Result slots keep their own keys. The live file lists in `docs/architecture.md` and
`.claude/agents/frontend.md` now point to the screen. The lazy-loading example in
`.agents/skills/effect-first-development/references/observability-here.md` gives both imports from the import page's
folder. Earlier history and the tooling tests' self-contained examples keep their original spellings.

#### Ledger lines

| File | Line before | Line after |
| --- | --- | --- |
| `ledgers/module-folders.json` | `src/ColumnMatch.hook.ts`, `src/ColumnMatch.rules.ts`, `src/MatchStep.screen.tsx`, `test/ModelColumnMatch.test.ts`, each 1 | All four removed |
| `ledgers/pattern-keys.json` | `src/MatchStep.screen.tsx` 1 | Removed with the exact key |
| `ledgers/props-types.json` | `src/MatchStep.screen.tsx` 1 | Removed with the inline props type |
| `ledgers/words.json` | `src/MatchStep.screen.tsx` 1 | Removed with the function that returned the labels |
| Repository `defaults-baseline.json` | `src/MatchStep.screen.tsx` [1, 0, 0, 0] | `src/Match/MatchStep.screen.tsx` [1, 0, 0, 0] |
| Repository `defaults-baseline.json` | `test/ModelColumnMatch.test.ts` [1, 0, 0, 0] | `test/Match/ModelColumnMatch.test.ts` [1, 0, 0, 0] |

Both defaults follow the renames. The new files have no ledger line.

#### Tests and builds

All four Match tests passed, failed with the following deliberate edits, and passed again after restoration.

- Changing “By its heading” to “By its name” failed the rendered-label test. The two other labels still appeared.
- Drawing from an empty set of rows failed the model test that expects the examples “A-1” and “Chair”.
- Sending a matching revision one higher failed the no-op test with 4 instead of 3. It also failed the in-memory
  model test at its first send with `MatchedSince`.

`bun run beep laws encoded --write` generated 1,733 drift tests. Both runs of `bun run --cwd apps/inventory build`
passed their type check, Vite build and production identity check. Vite listed the same 57 client and 11 Worker
JavaScript files in the same order. Match went from 3.38 to 3.35 kB. Every other size agreed to Vite's two decimal
places. Both builds gave the existing warning about chunks larger than 500 kB.

The two lists below share a row for each file. Paths start at `dist/`. The hash is part of the file name.

| Before D5 | After D5 |
| --- | --- |
| `inventory/assets/kysely-adapter-BSKVzO7o.js` | `inventory/assets/kysely-adapter-BSKVzO7o.js` |
| `inventory/assets/compiled-query-DzDs87o3.js` | `inventory/assets/compiled-query-DzDs87o3.js` |
| `inventory/assets/sqlite-adapter-CEcQHYfO.js` | `inventory/assets/sqlite-adapter-CEcQHYfO.js` |
| `inventory/assets/node-sqlite-dialect-CiKW5kGp.js` | `inventory/assets/node-sqlite-dialect-CiKW5kGp.js` |
| `inventory/assets/bun-sqlite-dialect-C1xgdqho-qRWlwyoM.js` | `inventory/assets/bun-sqlite-dialect-C1xgdqho-qRWlwyoM.js` |
| `inventory/assets/d1-sqlite-dialect-CFQyWgtB-YKgYcCfP.js` | `inventory/assets/d1-sqlite-dialect-CFQyWgtB-YKgYcCfP.js` |
| `inventory/assets/dist-ClgusCZB.js` | `inventory/assets/dist-ClgusCZB.js` |
| `inventory/assets/dist-DUu6ulqF.js` | `inventory/assets/dist-DUu6ulqF.js` |
| `inventory/assets/sqlite-introspector-DeY-XxNH-CSCV4RaC.js` | `inventory/assets/sqlite-introspector-DeY-XxNH-CSCV4RaC.js` |
| `inventory/assets/factory-DZhPgtO7.js` | `inventory/assets/factory-DZhPgtO7.js` |
| `inventory/index.js` | `inventory/index.js` |
| `client/assets/SheetLayout.rules-ii3tmgPa.js` | `client/assets/SheetLayout.rules-ii3tmgPa.js` |
| `client/assets/Csv.rules-C8Dfo03J.js` | `client/assets/Csv.rules-C8Dfo03J.js` |
| `client/assets/Xlsx.rules-BEQVmJF9.js` | `client/assets/Xlsx.rules-BEQVmJF9.js` |
| `client/assets/Reader.main-BHJUQJnv.js` | `client/assets/Reader.main-BHJUQJnv.js` |
| `client/assets/SessionDecode.rules-C45MV4zm.js` | `client/assets/SessionDecode.rules-B919Y2dO.js` |
| `client/assets/NotSet.component-BiPLpFgF.js` | `client/assets/NotSet.component-ClBrJYgn.js` |
| `client/assets/HeldCsv.rules-Choozss3.js` | `client/assets/HeldCsv.rules-CiRlo9s_.js` |
| `client/assets/ImportWords.data-CWUHW9Oa.js` | `client/assets/ImportWords.data-CWUHW9Oa.js` |
| `client/assets/rotate-ccw-clock-7NhxDbVs.js` | `client/assets/rotate-ccw-clock-CitLDO4P.js` |
| `client/assets/Drawn.rules-BeWmkhvd.js` | `client/assets/Drawn.rules-AwmkPRVu.js` |
| `client/assets/Views.component-mKL9bNn3.js` | `client/assets/Views.component-_FiNm0lY.js` |
| `client/assets/NotImported.rules-D2UZb9au.js` | `client/assets/NotImported.rules-AkK0OVvI.js` |
| `client/assets/sparkles-2KuchNuU.js` | `client/assets/sparkles-DQGc_44S.js` |
| `client/assets/TablePageSkeleton.component-Bj7EERFR.js` | `client/assets/TablePageSkeleton.component-Cz-KL8gG.js` |
| `client/assets/PageHeader.component-3GY_aqcP.js` | `client/assets/PageHeader.component-DdISyXBb.js` |
| `client/assets/itemText-Dl8suHGo.js` | `client/assets/itemText-ClLiwg-7.js` |
| `client/assets/badge-bdxq9PNN.js` | `client/assets/badge-1WWmQCLE.js` |
| `client/assets/ColumnMatch.hook-CL2AwXhm.js` | `client/assets/ColumnMatch.hook-B-kd_vIC.js` |
| `client/assets/ReviewStepSkeleton.component-DMDQQlzp.js` | `client/assets/ReviewStepSkeleton.component-CpNo8BlT.js` |
| `client/assets/PastImports.atoms-BzPXf98a.js` | `client/assets/PastImports.atoms-B7neucNT.js` |
| `client/assets/data-table-records-H1_W0VP-.js` | `client/assets/data-table-records-DIOZhvW3.js` |
| `client/assets/progress-DFYu_c3t.js` | `client/assets/progress-CytEwV_j.js` |
| `client/assets/dialog-GfQRaAJx.js` | `client/assets/dialog-a6_tSMpM.js` |
| `client/assets/data-table-date-filter-DrtJb4gg.js` | `client/assets/data-table-date-filter-Bctt-K8y.js` |
| `client/assets/CatalogForms.runtime-_OLlSWtM.js` | `client/assets/CatalogForms.runtime-xFSd5A3a.js` |
| `client/assets/MatchStep.screen-CsolwM8J.js` | `client/assets/MatchStep.screen-CcTAwXk2.js` |
| `client/assets/ImportWords.rules-CGUGcQrc.js` | `client/assets/ImportWords.rules-Be_rdG0M.js` |
| `client/assets/StatusPill.component-D7lqsVaU.js` | `client/assets/StatusPill.component-DHaBVqXI.js` |
| `client/assets/ProposedValue.component-BlwKochq.js` | `client/assets/ProposedValue.component-C_050MEL.js` |
| `client/assets/alert-dialog-D-PeFyP4.js` | `client/assets/alert-dialog-DVWmelWV.js` |
| `client/assets/ListTable.component-Dhg-s8K3.js` | `client/assets/ListTable.component-BARNCwhi.js` |
| `client/assets/data-table-sort-menu-MjuvmVBx.js` | `client/assets/data-table-sort-menu-BoLeFHvt.js` |
| `client/assets/ActivityPage.screen-CgCvy_yb.js` | `client/assets/ActivityPage.screen-BrjoCOQp.js` |
| `client/assets/TableSkeleton.component-DhN4zc6E.js` | `client/assets/TableSkeleton.component-Cm23c8D8.js` |
| `client/assets/PeoplePage.screen-CfdcT3qF.js` | `client/assets/PeoplePage.screen-DMtjadhJ.js` |
| `client/assets/data-table-toolbar-4il4bw6h.js` | `client/assets/data-table-toolbar-0zVIAgkI.js` |
| `client/assets/ResultStep.screen-DXmVqwoF.js` | `client/assets/ResultStep.screen-CCvbCUMP.js` |
| `client/assets/Catalog.data-BrD1b0ke.js` | `client/assets/Catalog.data-CYIPSQ6S.js` |
| `client/assets/data-table-filter-menu-HX4EZ6nz.js` | `client/assets/data-table-filter-menu-B0jFGiDJ.js` |
| `client/assets/data-table-slider-filter-tg-nhxrt.js` | `client/assets/data-table-slider-filter-0FI_au2W.js` |
| `client/assets/Otlp.layer-3gClT7fQ.js` | `client/assets/Otlp.layer-dKUsoWSz.js` |
| `client/assets/Workspace.component-antTVQEB.js` | `client/assets/Workspace.component-5855Kp03.js` |
| `client/assets/PhoneDrawer.component-BiL2UAnP.js` | `client/assets/PhoneDrawer.component-l6FH8aDc.js` |
| `client/assets/data-table-BrWtt1EV.js` | `client/assets/data-table-D11NwWji.js` |
| `client/assets/dropdown-menu-CuqDy6sw.js` | `client/assets/dropdown-menu-CSPdpvkW.js` |
| `client/assets/data-table-view-options-Crqr_A1N.js` | `client/assets/data-table-view-options-Cx2SmfjD.js` |
| `client/assets/Csv-EptVzXue.js` | `client/assets/Csv-M58_nOjY.js` |
| `client/assets/browserClient-Crm_o_Up.js` | `client/assets/browserClient-Crm_o_Up.js` |
| `client/assets/ImportView.atoms-DkIXd51T.js` | `client/assets/ImportView.atoms-DsZS59Vu.js` |
| `client/assets/ReviewDraft.atoms-DZ8sVyFq.js` | `client/assets/ReviewDraft.atoms-DLuJ1_H1.js` |
| `client/assets/ItemsPage.screen-DyxQ0fhJ.js` | `client/assets/ItemsPage.screen-DptaYISY.js` |
| `client/assets/sortable-BOMoedfG.js` | `client/assets/sortable-DYhxmtL8.js` |
| `client/assets/calendar-CczAmMC7.js` | `client/assets/calendar-evETkHt5.js` |
| `client/assets/ImportPage.screen-BleJ8VGX.js` | `client/assets/ImportPage.screen-CL3EqjtC.js` |
| `client/assets/Optimistic.rules-uLHMMKgl.js` | `client/assets/Optimistic.rules-CnTZwBB2.js` |
| `client/assets/ReviewStep.screen-Qp2ENYE0.js` | `client/assets/ReviewStep.screen-DmiLfwiJ.js` |
| `client/assets/index-DBOTdKMg.js` | `client/assets/index-TGpk1Bwz.js` |

The client chunks have the same static and dynamic dependencies after stripping hashes. The only incoming edge to
Match is the dynamic import from the import page. In the Match chunk the words rules and column hook exchange import
positions. The page already imports the words rules before it opens Match. In the Review chunk the import words table
now precedes the column hook. The former builds two constant objects and the latter defines functions. Neither reads
the other or starts a request. No browser trace of module execution was taken.

#### Differences and limits

The added render test covers the lookup that changed representation. Only the model column match test needed moving.
The similarly named notice tests cover notices after a match and the item column tests cover the Items table.
The screen was not seen on a running server. The full repository check, hosted CI and the browser walk for D1–D5
remain with the orchestrator.

Before the D5 commit, `bun run check:changed` passed 89 of 90 tasks. Its only failure was the base branch's
`dual:check` at `packages/tooling/tool/cli/src/commands/Check/HostBudget.service.ts:68`. That file has no diff
from the base. All 648 catalog-web tests, 246 app tests and 2,308 tooling tests passed.

### After review, pull request D

- Match indexed the labels by the tag, as the scratch plan proposed. The frontend guide requires the contract’s
  matcher. The screen now uses `ColumnMatch.match` and reads each label from `howWords`. The guide now identifies
  data tables as the home of shared labels. Giving a person’s choice the unmatched label failed the render test.
- The architecture guide counted six public kinds and described data as future work. It now lists all eight
  and names the readers of data and of the step value.
- The D4 account counted only removals. The page keeps one entry per distinct import whose card was drawn, for
  the page’s life. Reading the card and `perKey` confirmed this. The removal code needed no change.
- The UI guide now gives the created outcome’s label as “Imported” and drops the old words-ledger claim.
- The component guide named a context the import page no longer uses. It now names the `barSlot` atom.
- Both reviewers found that the workbook test checked only the first field. It now compares all three field names
  in sorted order and keeps both description checks. Dropping `chosen` failed the test. After both deliberate
  breaks were undone, all 40 Import, Match and Result tests passed.
- The introduction now records all five parts as built and leaves the fresh-database browser walk open.
- The comment on re-exports gave a retired package key as an example. It now describes how the law handles a key
  that omits the kind. Removing the example paths lowered the file’s comment-paths count from eight to six.

### The screen check of pull request D

Done by the orchestrating session after the review, with `main` merged in. Seen in the headless browser at 1440 px
on a dev server of this branch (port 5177, plain Vite, a fresh local database).

- The Match step: a copy of the clean sample with its first header changed from `sku` to `Warehouse token`, chosen
  through "Choose file". The address read `?import=<id>&step=match` and the page "Match columns | unmatched.csv · 14
  of 15 fields matched | Review 25 rows | Match SKU to a column to review: it is required. | "Warehouse token" is not
  imported (25 rows have a value)", SKU "Not matched" with "None" chosen. The Match screen's file was asked for from
  the `Match` folder on that first view.
- The steps: "Use items_messy.csv" reached Review (`step=review`; Needs a decision 24, Cannot import 21, Ready 155,
  All 200). The step control Match read "Match columns | items_messy.csv · 15 of 15 fields matched" at `step=match`;
  Review went back; a refresh kept `step=review` and the four counts.
- The result: "Import 155, skip 45", then "Import 155 items": `step=result`, "Imported items_messy.csv", Not imported
  45, Imported 155, Already there 0, All 200; the first row "Oak Cutting Oil | Not imported | SKU YDR-8742 is also on
  row 10 with different values. Keep one row, or leave one out." A refresh read the same totals.
- The first screen after it: "Imported before | items_messy.csv | Imported | 155".
- An import that is not there (`?import=00000000-0000-4000-8000-000000000999&step=review`): "This import is not here
  any more | Somebody removed it, or it belongs to another organization. ...". An address that names no import
  (`?import=abc&step=review`): "This import could not be opened | The address does not name an import. Check the
  link, or choose a file. | Choose a file".
- No page error. The console's errors were the failed WebSocket of the live read.

Seen, and the same on `main` (8b2dba5e6, same port, its own database, the same presses), on plain Vite, which has no
Worker for the live read: on the Match step the selects are disabled and "Review 25 rows" and "Review 200 rows" stay
disabled, even with 15 of 15 fields matched; and the first screen shows no card for the file left at the Match step,
so there was no "Continue" and no "Remove" to press.

Not seen on screen: a column chosen on the Match step and "By a person", "Continue" and "Remove" on an open import
(the dialog "Remove <file>?" and "Removed <file>"), "This import could not be read again", "Take back this import",
phone width, a build.

## Pull request E

### E1. Upload state, atoms and sheet selection

All seven moves below are Git renames in `packages/catalog/web`. The counts include test readers and count files, so the import and type re-export of the state from the atoms count once.

| Before | After | Readers |
| --- | --- | --- |
| `src/Upload.atoms.ts` | `src/Upload/Upload.atoms.ts` | 5. UploadStep, SheetButton, UploadOwner, UploadRetries and the app's session test |
| `src/Upload.state.ts` | `src/Upload/Upload.state.ts` | 5. UploadStep, Upload atoms, UploadMachine, UploadOwner and the session test |
| `src/internal/SheetButton.tsx` | `src/Upload/SheetButton.component.tsx` | 1. ImportPage |
| `src/internal/SheetChooser.tsx` | `src/Upload/SheetChooser.component.tsx` | 1 production reader, SheetButton, and a new sheet chooser test |
| `test/UploadMachine.test.ts` | `test/Upload/UploadMachine.test.ts` | Found by Vitest |
| `test/UploadOwner.test.ts` | `test/Upload/UploadOwner.test.ts` | Found by Vitest |
| `test/UploadRetries.test.ts` | `test/Upload/UploadRetries.test.ts` | Found by Vitest |

Each component declares its props. The app's session test imports the atoms and state through the existing pattern keys.
The two old exact keys are gone. The package already listed Upload. The screen still imports the atoms at load,
and Saving still prefetches the review screen. The state machine rewrite belongs to H2.

The architecture, building, kit, laws, patterns, errors and working guides and the frontend and domain agent notes
now give the current paths. The UI guide had no old path. The reader worker and the state-file law describe the
code they refer to by name. The law tests still use made-up trees, and earlier decisions and history record the paths
that existed when they were written. No mutant names a moved file.

| File | Ledger entries before → after |
| --- | --- |
| Upload atoms | module-folders 1 → 0, pattern-keys 1 → 0, comment-paths 1 → 0. block-files 3 → 3, unchecked 5 → 5, provenance 1 → 1 and defaults [1, 0, 0, 0] follow the rename. |
| Upload state | module-folders 1 → 0, pattern-keys 1 → 0, block-files 5 → 5 under the new path. |
| SheetButton | block-files 1 → 0, props-types 1 → 0. |
| SheetChooser | block-files 1 → 0, props-types 1 → 0. |
| UploadMachine test | module-folders 1 → 0, block-files 1 → 1 under the new path. |
| UploadOwner test | module-folders 1 → 0, block-files 1 → 1 and test-asserts 2 → 2 under the new path. |
| UploadRetries test | module-folders 1 → 0. |
| Tooling's patternKeysCode | comment-paths 9 → 6. Its examples use an example package in place of the retired upload paths. |
| Tooling's stateFilesCode | comment-paths 8 → 7 after removing the retired key from its explanation. |

There is no new split allowance. The earlier Reading move already took two defaults. Its historical source in
the baseline stays the old path. E1 moves the one default still in the upload atoms.

Changing both schema identifiers produced both wrong strings in the new UploadOwner assertion.
Allowing the chooser to appear for one readable sheet made the new sheet chooser test render a select where
the person should see nothing. Both tests passed with the original behavior restored.
Temporary checks in both Review mock factories confirmed the prefetch reached each factory after pending
dynamic imports settled. The three upload suites passed 33 tests. The controller tests use the same support
modules from one folder deeper. The app's workspace, session and upload-progress suites passed 44 tests.
The saved-progress tests still check the literal screen name and stored bytes. Encoded generation wrote
1,876 drift tests across 30 packages. Fallow found no import cycle. No browser walk or deployment was run.

### E1 production build

Both runs of `bun run --cwd apps/inventory build` passed, including the production identity check.
The lists below include all JavaScript chunks. Sizes are the kB Vite printed before compression.
The reader, import page and review remain separate chunks. E2 will measure the effect of moving the
short past-import list. Both builds reported the existing warning for chunks over 500 kB.

| Before E1 | kB | After E1 | kB |
| --- | ---: | --- | ---: |
| `inventory/assets/kysely-adapter-BSKVzO7o.js` | 0.08 | `inventory/assets/kysely-adapter-BSKVzO7o.js` | 0.08 |
| `inventory/assets/compiled-query-DzDs87o3.js` | 0.44 | `inventory/assets/compiled-query-DzDs87o3.js` | 0.44 |
| `inventory/assets/sqlite-adapter-CEcQHYfO.js` | 2.13 | `inventory/assets/sqlite-adapter-CEcQHYfO.js` | 2.13 |
| `inventory/assets/node-sqlite-dialect-CiKW5kGp.js` | 3.14 | `inventory/assets/node-sqlite-dialect-CiKW5kGp.js` | 3.14 |
| `inventory/assets/bun-sqlite-dialect-C1xgdqho-qRWlwyoM.js` | 3.15 | `inventory/assets/bun-sqlite-dialect-C1xgdqho-qRWlwyoM.js` | 3.15 |
| `inventory/assets/d1-sqlite-dialect-CFQyWgtB-YKgYcCfP.js` | 5.26 | `inventory/assets/d1-sqlite-dialect-CFQyWgtB-YKgYcCfP.js` | 5.26 |
| `inventory/assets/dist-ClgusCZB.js` | 15.65 | `inventory/assets/dist-ClgusCZB.js` | 15.65 |
| `inventory/assets/dist-DUu6ulqF.js` | 228.43 | `inventory/assets/dist-DUu6ulqF.js` | 228.43 |
| `inventory/assets/sqlite-introspector-DeY-XxNH-CSCV4RaC.js` | 281.43 | `inventory/assets/sqlite-introspector-DeY-XxNH-CSCV4RaC.js` | 281.43 |
| `inventory/assets/factory-DZhPgtO7.js` | 290.28 | `inventory/assets/factory-DZhPgtO7.js` | 290.28 |
| `inventory/index.js` | 6,322.46 | `inventory/index.js` | 6,322.46 |
| `client/assets/SheetLayout.rules-ii3tmgPa.js` | 13.60 | `client/assets/SheetLayout.rules-ii3tmgPa.js` | 13.60 |
| `client/assets/Csv.rules-C8Dfo03J.js` | 27.05 | `client/assets/Csv.rules-C8Dfo03J.js` | 27.05 |
| `client/assets/Xlsx.rules-BEQVmJF9.js` | 108.11 | `client/assets/Xlsx.rules-BEQVmJF9.js` | 108.11 |
| `client/assets/Reader.main-BHJUQJnv.js` | 245.99 | `client/assets/Reader.main-BHJUQJnv.js` | 245.99 |
| `client/assets/SessionDecode.rules-CBTev-O9.js` | 0.14 | `client/assets/SessionDecode.rules-BfQGtPdB.js` | 0.14 |
| `client/assets/NotSet.component-BoXSTXrW.js` | 0.15 | `client/assets/NotSet.component-C_MLXW-W.js` | 0.15 |
| `client/assets/HeldCsv.rules-CE5RLZ3r.js` | 0.17 | `client/assets/HeldCsv.rules-DCQEfI4B.js` | 0.17 |
| `client/assets/ImportWords.data-CWUHW9Oa.js` | 0.20 | `client/assets/ImportWords.data-CWUHW9Oa.js` | 0.20 |
| `client/assets/rotate-ccw-clock-D-S1JXT5.js` | 0.29 | `client/assets/rotate-ccw-clock-BIKDa8Fo.js` | 0.29 |
| `client/assets/Drawn.rules-1NjKCbNf.js` | 0.34 | `client/assets/Drawn.rules-BE9GA7sC.js` | 0.34 |
| `client/assets/Views.component-Bz4pO12D.js` | 0.41 | `client/assets/Views.component-zXavqEeX.js` | 0.41 |
| `client/assets/NotImported.rules-D-vTYdbx.js` | 0.46 | `client/assets/NotImported.rules-DC2A4sXZ.js` | 0.46 |
| `client/assets/sparkles-B1e0Zr-5.js` | 0.54 | `client/assets/sparkles-BiUenSOl.js` | 0.54 |
| `client/assets/TablePageSkeleton.component-CkqRoflA.js` | 0.55 | `client/assets/TablePageSkeleton.component-Da1d7qIS.js` | 0.55 |
| `client/assets/PageHeader.component-9ZtDEdJp.js` | 1.49 | `client/assets/PageHeader.component-wkxgz1zt.js` | 1.49 |
| `client/assets/itemText-Bp1rZ5zm.js` | 1.52 | `client/assets/itemText-CQ7MkhC9.js` | 1.52 |
| `client/assets/badge-CXNIiYOj.js` | 1.61 | `client/assets/badge-CV2c497m.js` | 1.61 |
| `client/assets/ColumnMatch.hook-Cn5RRvnL.js` | 1.61 | `client/assets/ColumnMatch.hook-KM_-WgaD.js` | 1.61 |
| `client/assets/ReviewStepSkeleton.component-C6juqO0h.js` | 1.83 | `client/assets/ReviewStepSkeleton.component-BexrwgIc.js` | 1.83 |
| `client/assets/PastImports.atoms-Dc-vgDog.js` | 1.84 | `client/assets/PastImports.atoms-D9zJ1qB_.js` | 1.84 |
| `client/assets/data-table-records-bFHDYikD.js` | 2.13 | `client/assets/data-table-records-CuLfmvxX.js` | 2.13 |
| `client/assets/progress-Bi3GtgJt.js` | 2.19 | `client/assets/progress-C2e80Gh_.js` | 2.19 |
| `client/assets/dialog-C0ZLMJ1r.js` | 2.49 | `client/assets/dialog-DGtUr3G4.js` | 2.49 |
| `client/assets/data-table-date-filter-Cq6S1656.js` | 2.88 | `client/assets/data-table-date-filter-BShk78KU.js` | 2.88 |
| `client/assets/CatalogForms.runtime-DfbAaLzv.js` | 3.09 | `client/assets/CatalogForms.runtime-B3k3Lxox.js` | 3.09 |
| `client/assets/MatchStep.screen-CVndInrl.js` | 3.43 | `client/assets/MatchStep.screen-U90tqsmZ.js` | 3.43 |
| `client/assets/ImportWords.rules-B6RYndy2.js` | 3.57 | `client/assets/ImportWords.rules-BicxUJop.js` | 3.57 |
| `client/assets/StatusPill.component-CyUNUmP6.js` | 4.10 | `client/assets/StatusPill.component-G_0pFSJ3.js` | 4.10 |
| `client/assets/ProposedValue.component-COQjLxzK.js` | 4.24 | `client/assets/ProposedValue.component-CQj3i0jS.js` | 4.24 |
| `client/assets/alert-dialog-UeuWx-fw.js` | 4.56 | `client/assets/alert-dialog-DItpZmlf.js` | 4.56 |
| `client/assets/ListTable.component-CETH8e1I.js` | 5.26 | `client/assets/ListTable.component-C1aN0BUL.js` | 5.26 |
| `client/assets/data-table-sort-menu-B8kSVkia.js` | 5.98 | `client/assets/data-table-sort-menu-BS7U7jQH.js` | 5.98 |
| `client/assets/ActivityPage.screen-uUOGfTKd.js` | 7.05 | `client/assets/ActivityPage.screen-DybCMgtU.js` | 7.05 |
| `client/assets/TableSkeleton.component-CqoVtTTu.js` | 7.40 | `client/assets/TableSkeleton.component-C_4GeICo.js` | 7.40 |
| `client/assets/PeoplePage.screen-DtqsyW4-.js` | 8.62 | `client/assets/PeoplePage.screen-Bv3G8KHy.js` | 8.62 |
| `client/assets/data-table-toolbar-4rkiX0au.js` | 9.87 | `client/assets/data-table-toolbar-oJifXCAB.js` | 9.87 |
| `client/assets/ResultStep.screen-BUZ8MUtq.js` | 10.10 | `client/assets/ResultStep.screen-B8RgKIG5.js` | 10.10 |
| `client/assets/Catalog.data-DTEW10Zq.js` | 11.12 | `client/assets/Catalog.data-CXZXZnoT.js` | 11.12 |
| `client/assets/data-table-filter-menu-Bj5xkdri.js` | 13.67 | `client/assets/data-table-filter-menu-RuaFWrem.js` | 13.67 |
| `client/assets/data-table-slider-filter-BpAkiFkB.js` | 15.76 | `client/assets/data-table-slider-filter-B6sPdU11.js` | 15.76 |
| `client/assets/Otlp.layer-DC_nOkr3.js` | 15.91 | `client/assets/Otlp.layer-ZRlATCWN.js` | 15.91 |
| `client/assets/Workspace.component-CNenlejF.js` | 18.70 | `client/assets/Workspace.component-D0HZomRn.js` | 18.70 |
| `client/assets/PhoneDrawer.component-CauZd9q3.js` | 31.51 | `client/assets/PhoneDrawer.component-DSQRCWHX.js` | 31.51 |
| `client/assets/data-table-DcTOrn92.js` | 31.97 | `client/assets/data-table-D7QGFLCm.js` | 31.97 |
| `client/assets/dropdown-menu-CbwNnTxL.js` | 32.01 | `client/assets/dropdown-menu-nocG8NTH.js` | 32.01 |
| `client/assets/data-table-view-options-DTLzaoU4.js` | 33.08 | `client/assets/data-table-view-options-gGdLdylH.js` | 33.08 |
| `client/assets/Csv-B1Gq1fOW.js` | 38.69 | `client/assets/Csv-Ds4tZ7dc.js` | 38.69 |
| `client/assets/browserClient-Crm_o_Up.js` | 40.66 | `client/assets/browserClient-Crm_o_Up.js` | 40.66 |
| `client/assets/ImportView.atoms-CM2w0plx.js` | 42.59 | `client/assets/ImportView.atoms-Dxm02Ck7.js` | 42.59 |
| `client/assets/ReviewDraft.atoms-CQFMvNd2.js` | 48.54 | `client/assets/ReviewDraft.atoms-DzH-Rp7h.js` | 48.54 |
| `client/assets/ItemsPage.screen-D4X-YR0W.js` | 51.45 | `client/assets/ItemsPage.screen-Dk0J_yjA.js` | 51.45 |
| `client/assets/sortable-B-aEK3UH.js` | 56.50 | `client/assets/sortable-DRJJ68WH.js` | 56.50 |
| `client/assets/calendar-CiDoN1zK.js` | 71.96 | `client/assets/calendar-CYSUGqCd.js` | 71.96 |
| `client/assets/ImportPage.screen-DrxQRQ2s.js` | 83.32 | `client/assets/ImportPage.screen-D8mAwOmB.js` | 83.31 |
| `client/assets/Optimistic.rules-CfZ_JngH.js` | 104.36 | `client/assets/Optimistic.rules-Brt6GpRr.js` | 104.36 |
| `client/assets/ReviewStep.screen-DzWvUoWx.js` | 259.18 | `client/assets/ReviewStep.screen-DgrFFZCq.js` | 259.18 |
| `client/assets/index-svAHhVLZ.js` | 1,415.72 | `client/assets/index-DT_ixDm4.js` | 1,415.72 |

### E2. Upload screen, progress and past imports

Four files read the old screen. ImportPage imports the moved screen directly and its test mocks the same path.
The app's saved-progress test imports the screen through the existing screen pattern. The session test now reads
both the problem and upload state from its existing atoms import. Preload had no reference. The exact UploadStep
key is gone. Upload still loads with ImportPage. Its saved screen name, picker extensions and sample definitions
stay private. The atoms still prefetch Review on Saving.

| Source | Destination and readers |
| --- | --- |
| Upload step and its props | `Upload/UploadStep.screen.tsx`, read by ImportPage, the ImportPage test mock and the app's saved-progress test |
| Upload progress and its props | `Upload/UploadProgress.component.tsx`, read by the step |
| File keeping message | `Upload/FileNotKeptLine.component.tsx`, read by UploadProgress |
| Open import card and its props | `Upload/OpenImport.component.tsx`, read by the step |
| Whole numbers, noun counts and status lines | `Upload/UploadProgress.rules.ts`, read by the step, the progress view, the open import card, the short past-import list and its rules test |
| File drag listeners and member's upload problem | `Upload/Upload.atoms.ts`, read by the step. The app's session test reads the problem and the file-drop test mounts the drag atom. The three DOM helpers stay private. |
| Short past-import list | `Activity/PastImports.component.tsx` exports `PastImportsShort`, read by the step and the Activity tests. The full list keeps its own columns. |

The old screen lost these ledger entries. No extracted file has a ledger entry.

| Ledger | Before | After |
| --- | ---: | ---: |
| atom-builds | 1 | 0 |
| component-names | 4 | 0 |
| fast-refresh | 1 | 0 |
| props-types | 1 | 0 |
| pattern-keys | 1 | 0 |
| module-folders | 1 | 0 |
| block-files | 2 | 0 |

Git detects the screen rename. Its defaults line held two fallbacks. One follows the screen and one follows the
short list into the existing Activity component through the baseline's split rule. Both lines hold [1, 0, 0, 0].
The original path in the Activity line records the source on main. E1's block-files, provenance, unchecked and
test-asserts entries followed Git renames at their old counts or fell. Tooling's two comment-paths entries fell.
The E1 table above records the counts. No E1 correction was needed.

The rules tests caught disabled number grouping, a plural for one row and the wrong cancellation text.
The drag tests caught losing the nested drag depth and handing a file to the picker twice after a drop in the box.
They also cover the viewer, a text drag and disposal of the window listeners. Replacing the Upload step at the
empty import address made the ImportPage test miss its mocked screen. Giving the short table Activity's full
columns made the Activity test fail. All passed after restoring the code. The app's stored-byte and session
tests cover the two new public import paths. The app, catalog-web and tooling fast tests run in the changed gate.
No mutant names the files moved. No browser walk, slow suite, deployment or hosted check was run in this lane.

Both production builds emitted 57 browser and 11 Worker JavaScript chunks. The import page went from 83.31 to
79.05 kB and Activity from 7.05 to 6.62 kB. The 1.84 kB PastImports atoms chunk gave way to a 6.90 kB shared
PastImports component chunk. Both emitted page files import it. The two tables' code is therefore reachable on
Import through the shared chunk. Review stayed separate at 259.18 kB and the reader worker at 245.99 kB.
Vite reported the existing warning for chunks above 500 kB. The production identity check passed both times.

| Before E2 | kB | After E2 | kB |
| --- | ---: | --- | ---: |
| `inventory/assets/kysely-adapter-BSKVzO7o.js` | 0.08 | `inventory/assets/kysely-adapter-BSKVzO7o.js` | 0.08 |
| `inventory/assets/compiled-query-DzDs87o3.js` | 0.44 | `inventory/assets/compiled-query-DzDs87o3.js` | 0.44 |
| `inventory/assets/sqlite-adapter-CEcQHYfO.js` | 2.13 | `inventory/assets/sqlite-adapter-CEcQHYfO.js` | 2.13 |
| `inventory/assets/node-sqlite-dialect-CiKW5kGp.js` | 3.14 | `inventory/assets/node-sqlite-dialect-CiKW5kGp.js` | 3.14 |
| `inventory/assets/bun-sqlite-dialect-C1xgdqho-qRWlwyoM.js` | 3.15 | `inventory/assets/bun-sqlite-dialect-C1xgdqho-qRWlwyoM.js` | 3.15 |
| `inventory/assets/d1-sqlite-dialect-CFQyWgtB-YKgYcCfP.js` | 5.26 | `inventory/assets/d1-sqlite-dialect-CFQyWgtB-YKgYcCfP.js` | 5.26 |
| `inventory/assets/dist-ClgusCZB.js` | 15.65 | `inventory/assets/dist-ClgusCZB.js` | 15.65 |
| `inventory/assets/dist-DUu6ulqF.js` | 228.43 | `inventory/assets/dist-DUu6ulqF.js` | 228.43 |
| `inventory/assets/sqlite-introspector-DeY-XxNH-CSCV4RaC.js` | 281.43 | `inventory/assets/sqlite-introspector-DeY-XxNH-CSCV4RaC.js` | 281.43 |
| `inventory/assets/factory-DZhPgtO7.js` | 290.28 | `inventory/assets/factory-DZhPgtO7.js` | 290.28 |
| `inventory/index.js` | 6,322.46 | `inventory/index.js` | 6,322.46 |
| `client/assets/SheetLayout.rules-ii3tmgPa.js` | 13.60 | `client/assets/SheetLayout.rules-ii3tmgPa.js` | 13.60 |
| `client/assets/Csv.rules-C8Dfo03J.js` | 27.05 | `client/assets/Csv.rules-C8Dfo03J.js` | 27.05 |
| `client/assets/Xlsx.rules-BEQVmJF9.js` | 108.11 | `client/assets/Xlsx.rules-BEQVmJF9.js` | 108.11 |
| `client/assets/Reader.main-BHJUQJnv.js` | 245.99 | `client/assets/Reader.main-BHJUQJnv.js` | 245.99 |
| `client/assets/SessionDecode.rules-BfQGtPdB.js` | 0.14 | `client/assets/SessionDecode.rules-D2zzXXjm.js` | 0.14 |
| `client/assets/NotSet.component-C_MLXW-W.js` | 0.15 | `client/assets/NotSet.component-kxgjPKhr.js` | 0.15 |
| `client/assets/HeldCsv.rules-DCQEfI4B.js` | 0.17 | `client/assets/HeldCsv.rules-DQ1QQweZ.js` | 0.17 |
| `client/assets/ImportWords.data-CWUHW9Oa.js` | 0.20 | `client/assets/ImportWords.data-CWUHW9Oa.js` | 0.20 |
| `client/assets/rotate-ccw-clock-BIKDa8Fo.js` | 0.29 | `client/assets/rotate-ccw-clock-Crja5SOt.js` | 0.29 |
| `client/assets/Drawn.rules-BE9GA7sC.js` | 0.34 | `client/assets/Drawn.rules-C3h5uPp6.js` | 0.34 |
| `client/assets/Views.component-zXavqEeX.js` | 0.41 | `client/assets/Views.component-Xzssm4jJ.js` | 0.41 |
| `client/assets/NotImported.rules-DC2A4sXZ.js` | 0.46 | `client/assets/NotImported.rules-BIHx8BUT.js` | 0.46 |
| `client/assets/sparkles-BiUenSOl.js` | 0.54 | `client/assets/sparkles-CkQwfdfg.js` | 0.54 |
| `client/assets/TablePageSkeleton.component-Da1d7qIS.js` | 0.55 | `client/assets/TablePageSkeleton.component-DTk-9iaS.js` | 0.55 |
| `client/assets/PageHeader.component-wkxgz1zt.js` | 1.49 | `client/assets/PageHeader.component-DSf0JJmi.js` | 1.49 |
| `client/assets/itemText-CQ7MkhC9.js` | 1.52 | `client/assets/itemText-BCu6X3C-.js` | 1.52 |
| `client/assets/badge-CV2c497m.js` | 1.61 | `client/assets/badge-DsOKfMDn.js` | 1.61 |
| `client/assets/ColumnMatch.hook-KM_-WgaD.js` | 1.61 | `client/assets/ColumnMatch.hook-CIh_B_nx.js` | 1.61 |
| `client/assets/ReviewStepSkeleton.component-BexrwgIc.js` | 1.83 | `client/assets/ReviewStepSkeleton.component-e4PR35bb.js` | 1.83 |
| `client/assets/PastImports.atoms-D9zJ1qB_.js` | 1.84 | — | — |
| `client/assets/data-table-records-CuLfmvxX.js` | 2.13 | `client/assets/data-table-records-CX2oeq6p.js` | 2.13 |
| `client/assets/progress-C2e80Gh_.js` | 2.19 | `client/assets/progress-Dk0CW6EJ.js` | 2.19 |
| `client/assets/dialog-DGtUr3G4.js` | 2.49 | `client/assets/dialog-Cpwuye59.js` | 2.49 |
| `client/assets/data-table-date-filter-BShk78KU.js` | 2.88 | `client/assets/data-table-date-filter-Dx0_UKP1.js` | 2.88 |
| `client/assets/CatalogForms.runtime-B3k3Lxox.js` | 3.09 | `client/assets/CatalogForms.runtime-y8h7tj9z.js` | 3.09 |
| `client/assets/MatchStep.screen-U90tqsmZ.js` | 3.43 | `client/assets/MatchStep.screen-DTogRSYJ.js` | 3.43 |
| `client/assets/ImportWords.rules-BicxUJop.js` | 3.57 | `client/assets/ImportWords.rules-BwmnQuEj.js` | 3.57 |
| `client/assets/StatusPill.component-G_0pFSJ3.js` | 4.10 | `client/assets/StatusPill.component-B3o7IghX.js` | 4.10 |
| `client/assets/ProposedValue.component-CQj3i0jS.js` | 4.24 | `client/assets/ProposedValue.component-DKDVD7zH.js` | 4.24 |
| `client/assets/alert-dialog-DItpZmlf.js` | 4.56 | `client/assets/alert-dialog-C-AFCItn.js` | 4.56 |
| `client/assets/ListTable.component-C1aN0BUL.js` | 5.26 | `client/assets/ListTable.component-D8bQgn_o.js` | 5.26 |
| `client/assets/data-table-sort-menu-BS7U7jQH.js` | 5.98 | `client/assets/data-table-sort-menu-BtftopKD.js` | 5.98 |
| `client/assets/ActivityPage.screen-DybCMgtU.js` | 7.05 | `client/assets/ActivityPage.screen-B7OK847a.js` | 6.62 |
| `client/assets/TableSkeleton.component-C_4GeICo.js` | 7.40 | `client/assets/TableSkeleton.component-Bn_tH8zt.js` | 7.40 |
| `client/assets/PeoplePage.screen-Bv3G8KHy.js` | 8.62 | `client/assets/PeoplePage.screen-Bw0xQyJv.js` | 8.62 |
| `client/assets/data-table-toolbar-oJifXCAB.js` | 9.87 | `client/assets/data-table-toolbar-Ceccv8uE.js` | 9.87 |
| `client/assets/ResultStep.screen-B8RgKIG5.js` | 10.10 | `client/assets/ResultStep.screen-a31DvMy1.js` | 10.10 |
| `client/assets/Catalog.data-CXZXZnoT.js` | 11.12 | `client/assets/Catalog.data-01ivqq-g.js` | 11.12 |
| `client/assets/data-table-filter-menu-RuaFWrem.js` | 13.67 | `client/assets/data-table-filter-menu-Bcxqtu00.js` | 13.67 |
| `client/assets/data-table-slider-filter-B6sPdU11.js` | 15.76 | `client/assets/data-table-slider-filter-D-zrJm1l.js` | 15.76 |
| `client/assets/Otlp.layer-ZRlATCWN.js` | 15.91 | `client/assets/Otlp.layer-2L18zmWN.js` | 15.91 |
| `client/assets/Workspace.component-D0HZomRn.js` | 18.70 | `client/assets/Workspace.component-B7RZgiHn.js` | 18.71 |
| `client/assets/PhoneDrawer.component-DSQRCWHX.js` | 31.51 | `client/assets/PhoneDrawer.component-BgzySfk5.js` | 31.51 |
| `client/assets/data-table-D7QGFLCm.js` | 31.97 | `client/assets/data-table-DaJO_ACP.js` | 31.97 |
| `client/assets/dropdown-menu-nocG8NTH.js` | 32.01 | `client/assets/dropdown-menu-aLtpYp1B.js` | 32.01 |
| `client/assets/data-table-view-options-gGdLdylH.js` | 33.08 | `client/assets/data-table-view-options-ZQojO_BS.js` | 33.08 |
| `client/assets/Csv-Ds4tZ7dc.js` | 38.69 | `client/assets/Csv-CcL8aofY.js` | 38.69 |
| `client/assets/browserClient-Crm_o_Up.js` | 40.66 | `client/assets/browserClient-Crm_o_Up.js` | 40.66 |
| `client/assets/ImportView.atoms-Dxm02Ck7.js` | 42.59 | `client/assets/ImportView.atoms-Bjbx3IfS.js` | 42.59 |
| `client/assets/ReviewDraft.atoms-DzH-Rp7h.js` | 48.54 | `client/assets/ReviewDraft.atoms-Dsro1Q2U.js` | 48.54 |
| `client/assets/ItemsPage.screen-Dk0J_yjA.js` | 51.45 | `client/assets/ItemsPage.screen-DQ2lxvl-.js` | 51.45 |
| `client/assets/sortable-DRJJ68WH.js` | 56.50 | `client/assets/sortable-CXEq3Ehy.js` | 56.50 |
| `client/assets/calendar-CYSUGqCd.js` | 71.96 | `client/assets/calendar-CvwQ7oAa.js` | 71.96 |
| `client/assets/ImportPage.screen-D8mAwOmB.js` | 83.31 | `client/assets/ImportPage.screen-BLbAPlxT.js` | 79.05 |
| `client/assets/Optimistic.rules-Brt6GpRr.js` | 104.36 | `client/assets/Optimistic.rules-CsbILCCh.js` | 104.36 |
| `client/assets/ReviewStep.screen-DgrFFZCq.js` | 259.18 | `client/assets/ReviewStep.screen-Y71mtbas.js` | 259.18 |
| `client/assets/index-DT_ixDm4.js` | 1,415.72 | `client/assets/index-BqtLeaHn.js` | 1,415.73 |
| — | — | `client/assets/PastImports.component-BHEWYPLO.js` | 6.90 |

### E after review

The short past-import list, Upload step and progress rules now use the formatter that already formats
counts in the import words. Those are its three new source readers. The upload atoms still load with the
Import page, in their original order. No schema, atom initializer or ledger changed.

The new Activity test caught the previous dependency by observing the upload state module load when
the past-import tables loaded. It passes after the move. In the production build, the Activity page's
22 statically imported chunks (including the page) contain no `UploadFailureStep`. The Import page's
24 include it in the page chunk. Both routes still share the past-import table.

At `be4a590fd` the Upload step used `new Intl.NumberFormat()`. Both original progress tests failed under
German. Their expected counts now use an independent default-locale formatter. Forcing US formatting
in production made both tests fail under German. Restoring the formatter passed both tests under German
and the workstation locale, including the exact counted and estimated reading sentences.

Both drag tests now dispatch a cancelable file drop after disposal. Removing only the drop cleanup made
both fail. Giving the editor a different three-byte file made the identity assertion fail. The editor
test checks one file, the same object and exactly one change after the first drop, after an already-handled
drop and after disposal. The two drag tests and six past-import tests passed with the restored code.

The kit and patterns guides show the file, sheet choice and callback the upload request takes. The building
guide describes that request. Patterns and errors give the empty-file heading “This file has no items”.
The kit names both sample buttons and the links an editor and a viewer see.

Both production builds passed the identity check and emitted 57 client and 11 Worker JavaScript files.
The table lists Vite's uncompressed kB. PastImports fell from 6.90 to 3.58 and ImportPage grew from
79.05 to 82.06. ActivityPage stayed at 6.62 and the reader worker stayed at 245.99. Review still loads
separately. The bundler also changed how it groups the import words and saved progress. Both builds
reported the size warning for chunks above 500 kB. Fallow found no cycles. The live desktop and phone
walk, browser timing, slow suites and deployment were outside this lane.

| Before review | kB | After fixes | kB |
| --- | ---: | --- | ---: |
| inventory/assets/kysely-adapter-BSKVzO7o.js | 0.08 | inventory/assets/kysely-adapter-BSKVzO7o.js | 0.08 |
| inventory/assets/compiled-query-DzDs87o3.js | 0.44 | inventory/assets/compiled-query-DzDs87o3.js | 0.44 |
| inventory/assets/sqlite-adapter-CEcQHYfO.js | 2.13 | inventory/assets/sqlite-adapter-CEcQHYfO.js | 2.13 |
| inventory/assets/node-sqlite-dialect-CiKW5kGp.js | 3.14 | inventory/assets/node-sqlite-dialect-CiKW5kGp.js | 3.14 |
| inventory/assets/bun-sqlite-dialect-C1xgdqho-qRWlwyoM.js | 3.15 | inventory/assets/bun-sqlite-dialect-C1xgdqho-qRWlwyoM.js | 3.15 |
| inventory/assets/d1-sqlite-dialect-CFQyWgtB-YKgYcCfP.js | 5.26 | inventory/assets/d1-sqlite-dialect-CFQyWgtB-YKgYcCfP.js | 5.26 |
| inventory/assets/dist-ClgusCZB.js | 15.65 | inventory/assets/dist-ClgusCZB.js | 15.65 |
| inventory/assets/dist-DUu6ulqF.js | 228.43 | inventory/assets/dist-DUu6ulqF.js | 228.43 |
| inventory/assets/sqlite-introspector-DeY-XxNH-CSCV4RaC.js | 281.43 | inventory/assets/sqlite-introspector-DeY-XxNH-CSCV4RaC.js | 281.43 |
| inventory/assets/factory-DZhPgtO7.js | 290.28 | inventory/assets/factory-DZhPgtO7.js | 290.28 |
| inventory/index.js | 6,322.46 | inventory/index.js | 6,322.46 |
| client/assets/SheetLayout.rules-ii3tmgPa.js | 13.60 | client/assets/SheetLayout.rules-ii3tmgPa.js | 13.60 |
| client/assets/Csv.rules-C8Dfo03J.js | 27.05 | client/assets/Csv.rules-C8Dfo03J.js | 27.05 |
| client/assets/Xlsx.rules-BEQVmJF9.js | 108.11 | client/assets/Xlsx.rules-BEQVmJF9.js | 108.11 |
| client/assets/Reader.main-BHJUQJnv.js | 245.99 | client/assets/Reader.main-BHJUQJnv.js | 245.99 |
| client/assets/SessionDecode.rules-D2zzXXjm.js | 0.14 | client/assets/SessionDecode.rules-BerAktKQ.js | 0.14 |
| client/assets/NotSet.component-kxgjPKhr.js | 0.15 | client/assets/NotSet.component-o5P0XQeA.js | 0.15 |
| client/assets/HeldCsv.rules-DQ1QQweZ.js | 0.17 | client/assets/HeldCsv.rules-CKLa2PSm.js | 0.17 |
| client/assets/ImportWords.data-CWUHW9Oa.js | 0.20 | client/assets/ImportWords.data-CWUHW9Oa.js | 0.20 |
| client/assets/rotate-ccw-clock-Crja5SOt.js | 0.29 | client/assets/rotate-ccw-clock-BJsVXJhK.js | 0.29 |
| client/assets/Drawn.rules-C3h5uPp6.js | 0.34 | client/assets/Drawn.rules-CnGHZJ6_.js | 0.34 |
| client/assets/Views.component-Xzssm4jJ.js | 0.41 | client/assets/Views.component-BcSgchPh.js | 0.41 |
| client/assets/NotImported.rules-BIHx8BUT.js | 0.46 | client/assets/NotImported.rules-DVqG9zjs.js | 0.46 |
| client/assets/sparkles-CkQwfdfg.js | 0.54 | client/assets/sparkles-DcV9LxC7.js | 0.54 |
| client/assets/TablePageSkeleton.component-DTk-9iaS.js | 0.55 | client/assets/TablePageSkeleton.component-DVeZl0vg.js | 0.55 |
| client/assets/PageHeader.component-DSf0JJmi.js | 1.49 | client/assets/PageHeader.component-BKyirIsK.js | 1.49 |
| client/assets/itemText-BCu6X3C-.js | 1.52 | client/assets/itemText-BSQpHCdv.js | 1.52 |
| client/assets/badge-DsOKfMDn.js | 1.61 | client/assets/badge-D5HOpodx.js | 1.61 |
| client/assets/ColumnMatch.hook-CIh_B_nx.js | 1.61 | client/assets/ColumnMatch.hook-Dg7gh3_P.js | 1.61 |
| client/assets/ReviewStepSkeleton.component-e4PR35bb.js | 1.83 | client/assets/ReviewStepSkeleton.component-CIrqlsaE.js | 1.83 |
| client/assets/data-table-records-CX2oeq6p.js | 2.13 | client/assets/data-table-records-SoRdtbLO.js | 2.13 |
| client/assets/progress-Dk0CW6EJ.js | 2.19 | client/assets/progress-DVljJrP1.js | 2.19 |
| client/assets/dialog-Cpwuye59.js | 2.49 | client/assets/dialog-D0QIlzhS.js | 2.49 |
| client/assets/data-table-date-filter-Dx0_UKP1.js | 2.88 | client/assets/data-table-date-filter-B26Ujngv.js | 2.88 |
| client/assets/CatalogForms.runtime-y8h7tj9z.js | 3.09 | client/assets/CatalogForms.runtime-CzWIj0nR.js | 3.09 |
| client/assets/MatchStep.screen-DTogRSYJ.js | 3.43 | client/assets/MatchStep.screen-D8cln7HX.js | 3.38 |
| client/assets/ImportWords.rules-BwmnQuEj.js | 3.57 | — | — |
| client/assets/StatusPill.component-B3o7IghX.js | 4.10 | client/assets/StatusPill.component-l-g_Lqo3.js | 5.51 |
| client/assets/ProposedValue.component-DKDVD7zH.js | 4.24 | client/assets/ProposedValue.component-nEuty4jg.js | 4.24 |
| client/assets/alert-dialog-C-AFCItn.js | 4.56 | client/assets/alert-dialog-D6LtBlOY.js | 4.56 |
| client/assets/ListTable.component-D8bQgn_o.js | 5.26 | client/assets/ListTable.component-Gs4q0j5-.js | 5.26 |
| client/assets/data-table-sort-menu-BtftopKD.js | 5.98 | client/assets/data-table-sort-menu-C5t1G7Gs.js | 5.98 |
| client/assets/ActivityPage.screen-B7OK847a.js | 6.62 | client/assets/ActivityPage.screen-BD-78ZDc.js | 6.62 |
| client/assets/PastImports.component-BHEWYPLO.js | 6.90 | client/assets/PastImports.component-CYxq9EZo.js | 3.58 |
| client/assets/TableSkeleton.component-Bn_tH8zt.js | 7.40 | client/assets/TableSkeleton.component-DPVq40VV.js | 7.40 |
| client/assets/PeoplePage.screen-Bw0xQyJv.js | 8.62 | client/assets/PeoplePage.screen-BKzd80js.js | 8.62 |
| client/assets/data-table-toolbar-Ceccv8uE.js | 9.87 | client/assets/data-table-toolbar-BIgS7F4o.js | 9.87 |
| client/assets/ResultStep.screen-a31DvMy1.js | 10.10 | client/assets/ResultStep.screen-C0nI9dJz.js | 10.05 |
| client/assets/Catalog.data-01ivqq-g.js | 11.12 | client/assets/Catalog.data-BsvIbNvb.js | 11.12 |
| client/assets/data-table-filter-menu-Bcxqtu00.js | 13.67 | client/assets/data-table-filter-menu-D5mT0_Qu.js | 13.67 |
| client/assets/data-table-slider-filter-D-zrJm1l.js | 15.76 | client/assets/data-table-slider-filter-DUyUohRt.js | 15.76 |
| client/assets/Otlp.layer-2L18zmWN.js | 15.91 | client/assets/Otlp.layer-Ci1M0r16.js | 15.91 |
| client/assets/Workspace.component-B7RZgiHn.js | 18.71 | client/assets/Workspace.component-e2h4zeda.js | 18.71 |
| client/assets/PhoneDrawer.component-BgzySfk5.js | 31.51 | client/assets/PhoneDrawer.component-CCJAztuk.js | 31.51 |
| client/assets/data-table-DaJO_ACP.js | 31.97 | client/assets/data-table-CA4b_vod.js | 31.97 |
| client/assets/dropdown-menu-aLtpYp1B.js | 32.01 | client/assets/dropdown-menu-BRg5rN9t.js | 32.01 |
| client/assets/data-table-view-options-ZQojO_BS.js | 33.08 | client/assets/data-table-view-options-xZXmLIP9.js | 33.08 |
| client/assets/Csv-CcL8aofY.js | 38.69 | client/assets/Csv-nKa_UIB_.js | 38.69 |
| client/assets/browserClient-Crm_o_Up.js | 40.66 | client/assets/browserClient-Crm_o_Up.js | 40.66 |
| client/assets/ImportView.atoms-Bjbx3IfS.js | 42.59 | client/assets/ImportView.atoms-C2tsu0ai.js | 42.59 |
| client/assets/ReviewDraft.atoms-Dsro1Q2U.js | 48.54 | client/assets/ReviewDraft.atoms-DvqrbdY2.js | 48.54 |
| client/assets/ItemsPage.screen-DQ2lxvl-.js | 51.45 | client/assets/ItemsPage.screen-B1rgAgpx.js | 51.45 |
| client/assets/sortable-CXEq3Ehy.js | 56.50 | client/assets/sortable-C5fScg1t.js | 56.50 |
| client/assets/calendar-CvwQ7oAa.js | 71.96 | client/assets/calendar-pyfwXnDd.js | 71.96 |
| client/assets/ImportPage.screen-BLbAPlxT.js | 79.05 | client/assets/ImportPage.screen-DMuDJFwA.js | 82.06 |
| client/assets/Optimistic.rules-CsbILCCh.js | 104.36 | client/assets/Optimistic.rules-CylGWd-z.js | 104.36 |
| client/assets/ReviewStep.screen-Y71mtbas.js | 259.18 | client/assets/ReviewStep.screen-By7NUoUO.js | 259.13 |
| client/assets/index-BqtLeaHn.js | 1,415.73 | client/assets/index-DIpKnKqv.js | 1,415.73 |
| — | — | client/assets/SavedProgress.atoms-Bl9R1tP9.js | 2.18 |

### The screen check of pull request E

Looked at in the headless browser on a plain Vite dev server (port 5177, a fresh local database, signed in as Dana
Whitfield), on the branch with main merged in, at 1440 px and at 390 px.

- **The first screen.** It reads "Import items", ".csv or .xlsx", "Drop a file here, or anywhere on this page",
  "Choose file", "Sample files", "Use items_messy.csv" and "Use items_clean.csv", each with a "Download" link.
- **The sample.** Pressed "Use items_messy.csv": the progress read "Reading", then "Reading 202 of 202 rows", with
  "Cancel", then "Preparing the review"; the page went to Review, which read "200 rows read", Needs a decision 24,
  Cannot import 21, Ready 155 and "Import 155, skip 45".
- **The open import.** Back on Upload the card read "items_messy.csv", "24 of 200 rows need a decision, 21 cannot be
  imported" and "Dana Whitfield · Dec 3, 11:15 AM", with "Remove" and "Continue". "Remove" opened "Remove
  items_messy.csv?" with "This deletes the 200 rows it loaded from this file and any decisions made on them. Nothing
  from it was imported, and the file itself is untouched."; "Keep" closed it and the card stayed. "Continue" went to
  Review.
- **A file over the page.** A file dragged over the page showed "Drop the file to load it"; it went when the drag
  left.
- **A dropped file.** A 30,000-row CSV dropped on the page showed its name once, "Cancel" and a bar named "Progress
  of big.csv", then "Reading N of N rows" and "Saving 22,000 of 30,000 rows".
- **Imported before.** After "Import 155, skip 45" and "Import 155 items" in its dialog, Upload showed "Imported
  before" with File, Status, Items and When: items_messy.csv, Imported, 155. The table is named "Files imported
  before" and its search "Search past imports". The file name opened the import's Result.
- **Activity.** Imports 1 showed the full table (File, Status, Items, Not imported, Rows, Confirmed by, When):
  items_messy.csv, Imported, 155, 45, 200, Dana Whitfield. Its search is named "Search imports".
- **Phone width.** At 390 px the drop sentence is hidden, "Choose file" shows and the page does not scroll sideways.

Not seen on screen: "Preparing" with an estimate ("of about"), Cancel pressed mid-upload (the press was made but its
result was not read), the file-not-kept line and "Stopped before it was saved", the sheet chooser of an .xlsx with
several sheets, the "This file has no items" refusal, a German browser locale, and a build (the step's close looks at
an upload in a build).

## Pull request F

### F1. Review rules, cell forms and match notices

Paths in the next table are inside `packages/catalog/web`. A reader is a distinct source or test file with an import from the old file or its package key, counted on the base commit.

| Before | After | Readers before |
| --- | --- | ---: |
| `src/internal/cellDrafts.ts` | `src/Review/CellDrafts.rules.ts`, `src/Review/values/DimensionsDraft.value.ts`, `src/Review/values/VendorDraft.value.ts` | 7 |
| `src/Dimensions.form.ts` | `src/Review/Dimensions.form.ts` | 3 |
| `src/ImportReview.rules.ts` | `src/Review/ImportReview.rules.ts`, `src/Review/ImportReview.data.ts`, `src/Review/values/StoredAnswer.value.ts` | 9 |
| `src/MatchNotices.atoms.ts` | `src/Review/MatchNotices.atoms.ts` | 2 |
| `src/TakeBack.rules.ts` | `src/Review/TakeBack.rules.ts` | 3 |
| `src/Vendors.form.ts` | `src/Review/Vendors.form.ts`, `src/Review/Vendors.rules.ts` | 3 |
| `src/internal/CellForms.tsx` | `src/Review/VendorsForm.component.tsx`, `src/Review/DimensionsForm.component.tsx`, `src/Review/CellFormActions.component.tsx`, `src/Review/CellForms.rules.ts` | 1 |
| `src/internal/WhyFlagged.tsx` | `src/Review/WhyFlagged.component.tsx`, `src/Review/WhyFlagged.rules.ts` | 1 |
| `test/CellFormsFocus.test.ts` | `test/Review/CellFormsFocus.test.ts` | 0 |
| `test/Dimensions.form.test.ts` | `test/Review/Dimensions.form.test.ts` | 0 |
| `test/ItemImport.test.ts` | `test/Review/ItemImport.test.ts` | 0 |
| `test/ReviewRules.test.ts` | `test/Review/ReviewRules.test.ts` | 0 |
| `test/Vendors.form.test.ts` | `test/Review/Vendors.form.test.ts` | 0 |
| `test/reviewHonesty.test.ts` | `test/Review/reviewHonesty.test.ts` | 0 |
| `test/reviewParity.test.ts` | `test/Review/reviewParity.test.ts` | 0 |

The two exact package keys, `./CellDrafts` and `./ImportReview`, closed. All readers use existing patterns or relative imports. The two form definitions remain private. The two new tests in `test/Review/` cover draft defaults, popover actions, field errors and proposal wording. The fold tests already live under Review. The test of the review draft stays with its atoms for F4.

The vendor rules also provide the count check used by the form. Each preceding vendor is a valid placeholder, so the import reader names the same line and box as before. Building those lines from the known index keeps the form’s three-line limit in one place and avoids importing the form from its own rules.

### F1 ledgers

Paths below start in `packages/catalog/web/`. A missing line counts as zero. The WhyFlagged display trims stay with the component. Its one fallback picks a label for a proposal and follows that function into the rules under the defaults split rule. The cell draft trims follow their rules. The old combined component had no trim, so its exact exemption was removed.

| Law | Old file | New file with a line | Before | After |
| --- | --- | --- | ---: | ---: |
| block-files | `src/ImportReview.rules.ts` | — | 1 | 0 |
| block-files | `src/internal/CellForms.tsx` | — | 1 | 0 |
| block-files | `src/internal/WhyFlagged.tsx` | — | 1 | 0 |
| block-files | `src/internal/cellDrafts.ts` | — | 1 | 0 |
| comment-paths | `test/Dimensions.form.test.ts` | — | 1 | 0 |
| comment-paths | `test/Vendors.form.test.ts` | — | 1 | 0 |
| comment-paths | `test/reviewHonesty.test.ts` | — | 1 | 0 |
| comment-paths | `test/reviewParity.test.ts` | — | 2 | 0 |
| module-folders | `src/Dimensions.form.ts` | — | 1 | 0 |
| module-folders | `src/ImportReview.rules.ts` | — | 1 | 0 |
| module-folders | `src/MatchNotices.atoms.ts` | — | 1 | 0 |
| module-folders | `src/TakeBack.rules.ts` | — | 1 | 0 |
| module-folders | `src/Vendors.form.ts` | — | 1 | 0 |
| module-folders | `test/CellFormsFocus.test.ts` | — | 1 | 0 |
| module-folders | `test/Dimensions.form.test.ts` | — | 1 | 0 |
| module-folders | `test/ItemImport.test.ts` | — | 1 | 0 |
| module-folders | `test/ReviewRules.test.ts` | — | 1 | 0 |
| module-folders | `test/Vendors.form.test.ts` | — | 1 | 0 |
| module-folders | `test/reviewHonesty.test.ts` | — | 1 | 0 |
| module-folders | `test/reviewParity.test.ts` | — | 1 | 0 |
| pattern-keys | `src/ImportReview.rules.ts` | — | 1 | 0 |
| pattern-keys | `src/internal/cellDrafts.ts` | — | 1 | 0 |
| props-types | `src/internal/CellForms.tsx` | — | 2 | 0 |
| props-types | `src/internal/WhyFlagged.tsx` | — | 1 | 0 |
| provenance | `src/ImportReview.rules.ts` | `src/Review/ImportReview.rules.ts` | 3 | 3 |
| provenance | `test/CellFormsFocus.test.ts` | `test/Review/CellFormsFocus.test.ts` | 1 | 1 |
| provenance | `test/Dimensions.form.test.ts` | — | 1 | 0 |
| provenance | `test/Vendors.form.test.ts` | — | 1 | 0 |
| test-asserts | `test/ItemImport.test.ts` | `test/Review/ItemImport.test.ts` | 15 | 15 |
| test-asserts | `test/ReviewRules.test.ts` | `test/Review/ReviewRules.test.ts` | 7 | 7 |
| test-asserts | `test/Vendors.form.test.ts` | `test/Review/Vendors.form.test.ts` | 1 | 1 |
| test-asserts | `test/reviewHonesty.test.ts` | `test/Review/reviewHonesty.test.ts` | 4 | 4 |
| test-asserts | `test/reviewParity.test.ts` | `test/Review/reviewParity.test.ts` | 1 | 1 |
| unchecked | `src/internal/cellDrafts.ts` | `src/Review/CellDrafts.rules.ts` | 1 | 1 |
| words | `src/ImportReview.rules.ts` | — | 1 | 0 |
| words | `src/Vendors.form.ts` | — | 3 | 0 |
| words | `src/internal/CellForms.tsx` | — | 1 | 0 |
| words | `src/internal/WhyFlagged.tsx` | — | 1 | 0 |
| defaults-baseline | `src/ImportReview.rules.ts` | `src/Review/ImportReview.rules.ts` | [2, 0, 0, 0] | [2, 0, 0, 0] |
| defaults-baseline | `src/MatchNotices.atoms.ts` | `src/Review/MatchNotices.atoms.ts` | [1, 0, 0, 0] | [1, 0, 0, 0] |
| defaults-baseline | `src/internal/WhyFlagged.tsx` | `src/Review/WhyFlagged.rules.ts` | [1, 0, 0, 0] | [1, 0, 0, 0] |

### F1 checks

Changing the default unit from cm to in failed the draft defaults test. Replacing the Keep label failed all three keep-or-replace button tests. Changing the shared Save label, ignoring a field error’s message and replacing the word “empty” each failed its own popover test. Changing the match notice key, writing width in the length field, withholding a vendor name and reducing the number of named take-back rows each failed a test. The focused tests passed after restoring these changes.

Fallow found no import cycles. The production identity check passed before and after. This part had no browser walk, deployment or live import. The existing fold files, lazy imports, screen prefetch and two import-time atom modules stay in place. F2 owns the Review screen split, F3 the Result screen and F4 the draft and live-review atoms.

### F1 production chunks

Both builds emitted 57 browser and 11 Worker JavaScript files. All sizes below are kB before gzip as Vite reported them. The four lazy modules still have separate browser chunks.

| Environment | Chunk | Before | After |
| --- | --- | ---: | ---: |
| Browser | `ActivityPage.screen` | 6.62 | 6.62 |
| Browser | `Catalog.data` | 11.12 | 11.12 |
| Browser | `CatalogForms.runtime` | 3.09 | 3.09 |
| Browser | `ColumnMatch.hook` | 1.61 | 1.61 |
| Browser | `Csv` | 38.69 | 38.69 |
| Browser | `Csv.rules` | 27.05 | 27.05 |
| Browser | `Drawn.rules` | 0.34 | 0.34 |
| Browser | `HeldCsv.rules` | 0.17 | 0.17 |
| Browser | `ImportPage.screen` | 82.06 | 82.06 |
| Browser | `ImportView.atoms` | 42.59 | 42.58 |
| Browser | `ImportWords.data` | 0.20 | 0.20 |
| Browser | `ItemsPage.screen` | 51.45 | 51.44 |
| Browser | `ListTable.component` | 5.26 | 5.26 |
| Browser | `MatchStep.screen` | 3.38 | 3.38 |
| Browser | `NotImported.rules` | 0.46 | 0.46 |
| Browser | `NotSet.component` | 0.15 | 0.15 |
| Browser | `Optimistic.rules` | 104.36 | 104.37 |
| Browser | `Otlp.layer` | 15.91 | 15.91 |
| Browser | `PageHeader.component` | 1.49 | 1.49 |
| Browser | `PastImports.component` | 3.58 | 3.58 |
| Browser | `PeoplePage.screen` | 8.62 | 8.62 |
| Browser | `PhoneDrawer.component` | 31.51 | 31.51 |
| Browser | `ProposedValue.component` | 4.24 | 4.24 |
| Browser | `Reader.main` | 245.99 | 245.99 |
| Browser | `ResultStep.screen` | 10.05 | 10.05 |
| Browser | `ReviewDraft.atoms` | 48.54 | 48.53 |
| Browser | `ReviewStep.screen` | 259.13 | 259.11 |
| Browser | `ReviewStepSkeleton.component` | 1.83 | 1.83 |
| Browser | `SavedProgress.atoms` | 2.18 | 2.18 |
| Browser | `SessionDecode.rules` | 0.14 | 0.14 |
| Browser | `SheetLayout.rules` | 13.60 | 13.60 |
| Browser | `StatusPill.component` | 5.51 | 5.51 |
| Browser | `TablePageSkeleton.component` | 0.55 | 0.55 |
| Browser | `TableSkeleton.component` | 7.40 | 7.40 |
| Browser | `Views.component` | 0.41 | 0.41 |
| Browser | `Workspace.component` | 18.71 | 18.71 |
| Browser | `Xlsx.rules` | 108.11 | 108.11 |
| Browser | `alert-dialog` | 4.56 | 4.56 |
| Browser | `badge` | 1.61 | 1.61 |
| Browser | `browserClient` | 40.66 | 40.66 |
| Browser | `calendar` | 71.96 | 71.96 |
| Browser | `data-table` | 31.97 | 31.97 |
| Browser | `data-table-date-filter` | 2.88 | 2.88 |
| Browser | `data-table-filter-menu` | 13.67 | 13.67 |
| Browser | `data-table-records` | 2.13 | 2.13 |
| Browser | `data-table-slider-filter` | 15.76 | 15.77 |
| Browser | `data-table-sort-menu` | 5.98 | 5.98 |
| Browser | `data-table-toolbar` | 9.87 | 9.87 |
| Browser | `data-table-view-options` | 33.08 | 33.09 |
| Browser | `dialog` | 2.49 | 2.49 |
| Browser | `dropdown-menu` | 32.01 | 32.01 |
| Browser | `index` | 1,415.73 | 1,415.69 |
| Browser | `itemText` | 1.52 | 1.52 |
| Browser | `progress` | 2.19 | 2.19 |
| Browser | `rotate-ccw-clock` | 0.29 | 0.29 |
| Browser | `sortable` | 56.50 | 56.50 |
| Browser | `sparkles` | 0.54 | 0.54 |
| Worker | `bun-sqlite-dialect-C1xgdqho` | 3.15 | 3.15 |
| Worker | `compiled-query` | 0.44 | 0.44 |
| Worker | `d1-sqlite-dialect-CFQyWgtB` | 5.26 | 5.26 |
| Worker | `dist` | 15.65 | 15.65 |
| Worker | `dist (second)` | 228.43 | 228.43 |
| Worker | `factory` | 290.28 | 290.28 |
| Worker | `index` | 6,322.46 | 6,322.46 |
| Worker | `kysely-adapter` | 0.08 | 0.08 |
| Worker | `node-sqlite-dialect` | 3.14 | 3.14 |
| Worker | `sqlite-adapter` | 2.13 | 2.13 |
| Worker | `sqlite-introspector-DeY-XxNH` | 281.43 | 281.43 |

### F2. The Review step

The old `packages/catalog/web/src/ReviewStep.screen.tsx` had six direct readers. Three loaded the screen (the app's address preload, ImportPage and Upload), and three replaced it in tests (ImportPage, UploadOwner and UploadRetries). All six now name the screen in `Review/`. The app uses the existing screen pattern. The exact `./ReviewStep` key closed. The frontend guide, architecture, kit, review-table guide, prefetch example and atom-builds example now point to the code they describe.

The following files are all under `packages/catalog/web/src/Review/`. The code in each came from that one screen.

| File | What moved |
| --- | --- |
| `ReviewStep.screen.tsx` | The deferred first paint and its skeleton |
| `ReviewBody.component.tsx` | The region, its two draft sources, editors, number format and line focus callback |
| `AboveReview.component.tsx` | The scrolling notices above the region |
| `NotSavedYet.component.tsx` | The unsaved row count and Save again |
| `ReviewRefusals.component.tsx` | A refused action and its dismissal |
| `ReviewLines.component.tsx` | LinesAsking became ReviewLines and LinesOf became ReviewLinesGroup. The first stopped row receives the body's focus callback. |
| `MatchTakeBacks.component.tsx` | The decisions a column match took back |
| `NotImportedYet.component.tsx` | A refused confirmation and the changes it would make |
| `ReaderWarnings.component.tsx` | The reader's warnings in file order |
| `ReviewStep.atoms.ts` | The local and live review, rows, columns, read-only state, recheck, draft epoch and line count. The keyed atoms use perKey and names ending in Of. |

Only ReviewBody and ReviewLines import the new atoms file. The Refusals component added since the earlier research moved with its own props. The waiting-line count now uses the required perKey in place of Atom.family. Its string key and initial count are the same. `linesShownOf` keeps each group key it encounters for the life of the page. The focus callback travels through both line components because the group assigns the ref. F1 already moved ItemImport and the other Review tests. The fold tests and their support from #735 are still in place. F4 owns the ReviewDraft test.

| Ledger for the old screen | Before | After |
| --- | ---: | ---: |
| atom-builds | 15 | 0 |
| component-names | 9 | 0 |
| fast-refresh | 0 | 0 |
| props-types | 2 | 0 |
| pattern-keys | 1 | 0 |
| module-folders | 1 | 0 |
| block-files | 1 | 0 |

The branch had one named import from Draft.state. ReviewBody now reads the module as DraftState. The plan counted two block-files places. The old screen had no fast-refresh line. No line carried to any new file.

The new ReviewBody test draws the region with the import and its table in a test registry. Suppressing the reader's notes failed its check of the warning, title and row count. Starting the list at nine rows failed the ReviewLines test, which checks the tenth row, the count still hidden, the save notice and the region below. Returning an empty component from ImportPage's Review loader failed its page test. Prefetching the skeleton in Upload failed both upload tests at their checks of the screen mock. Omitting the Review preload from the app's review address failed the workspace test. Restoring all five changes passed all 39 tests across the six files.

No import cycle was found. The production app's first JavaScript file has no static route to ReviewStep, ReviewDraft, ResultStep or NotImported. The compiled Review and Result screens both import ReviewDraft. TabRows uses a dynamic import in a test. The production identity check passed. Browser interaction, a live import and hosted checks remain with the orchestrator.

### F2 production chunks

The production build emitted the same 57 browser and 11 Worker JavaScript chunks. Sizes are kB before gzip. The browser's file reader worker is listed with the browser files.

| Environment | Chunk | Before | After |
| --- | --- | ---: | ---: |
| Browser | `ActivityPage.screen` | 6.62 | 6.62 |
| Browser | `Catalog.data` | 11.12 | 11.12 |
| Browser | `CatalogForms.runtime` | 3.09 | 3.09 |
| Browser | `ColumnMatch.hook` | 1.61 | 1.61 |
| Browser | `Csv` | 38.69 | 38.69 |
| Browser | `Csv.rules` | 27.05 | 27.05 |
| Browser | `Drawn.rules` | 0.34 | 0.34 |
| Browser | `HeldCsv.rules` | 0.17 | 0.17 |
| Browser | `ImportPage.screen` | 82.06 | 82.06 |
| Browser | `ImportView.atoms` | 42.58 | 42.58 |
| Browser | `ImportWords.data` | 0.20 | 0.20 |
| Browser | `ItemsPage.screen` | 51.44 | 51.44 |
| Browser | `ListTable.component` | 5.26 | 5.26 |
| Browser | `MatchStep.screen` | 3.38 | 3.38 |
| Browser | `NotImported.rules` | 0.46 | 0.46 |
| Browser | `NotSet.component` | 0.15 | 0.15 |
| Browser | `Optimistic.rules` | 104.37 | 104.37 |
| Browser | `Otlp.layer` | 15.91 | 15.91 |
| Browser | `PageHeader.component` | 1.49 | 1.49 |
| Browser | `PastImports.component` | 3.58 | 3.58 |
| Browser | `PeoplePage.screen` | 8.62 | 8.62 |
| Browser | `PhoneDrawer.component` | 31.51 | 31.51 |
| Browser | `ProposedValue.component` | 4.24 | 4.24 |
| Browser | `Reader.main` | 245.99 | 245.99 |
| Browser | `ResultStep.screen` | 10.05 | 10.05 |
| Browser | `ReviewDraft.atoms` | 48.53 | 48.53 |
| Browser | `ReviewStep.screen` | 259.11 | 259.13 |
| Browser | `ReviewStepSkeleton.component` | 1.83 | 1.83 |
| Browser | `SavedProgress.atoms` | 2.18 | 2.18 |
| Browser | `SessionDecode.rules` | 0.14 | 0.14 |
| Browser | `SheetLayout.rules` | 13.60 | 13.60 |
| Browser | `StatusPill.component` | 5.51 | 5.51 |
| Browser | `TablePageSkeleton.component` | 0.55 | 0.55 |
| Browser | `TableSkeleton.component` | 7.40 | 7.40 |
| Browser | `Views.component` | 0.41 | 0.41 |
| Browser | `Workspace.component` | 18.71 | 18.71 |
| Browser | `Xlsx.rules` | 108.11 | 108.11 |
| Browser | `alert-dialog` | 4.56 | 4.56 |
| Browser | `badge` | 1.61 | 1.61 |
| Browser | `browserClient` | 40.66 | 40.66 |
| Browser | `calendar` | 71.96 | 71.96 |
| Browser | `data-table` | 31.97 | 31.97 |
| Browser | `data-table-date-filter` | 2.88 | 2.88 |
| Browser | `data-table-filter-menu` | 13.67 | 13.67 |
| Browser | `data-table-records` | 2.13 | 2.13 |
| Browser | `data-table-slider-filter` | 15.77 | 15.77 |
| Browser | `data-table-sort-menu` | 5.98 | 5.98 |
| Browser | `data-table-toolbar` | 9.87 | 9.87 |
| Browser | `data-table-view-options` | 33.09 | 33.09 |
| Browser | `dialog` | 2.49 | 2.49 |
| Browser | `dropdown-menu` | 32.01 | 32.01 |
| Browser | `index` | 1,415.69 | 1,415.69 |
| Browser | `itemText` | 1.52 | 1.52 |
| Browser | `progress` | 2.19 | 2.19 |
| Browser | `rotate-ccw-clock` | 0.29 | 0.29 |
| Browser | `sortable` | 56.50 | 56.50 |
| Browser | `sparkles` | 0.54 | 0.54 |
| Worker | `bun-sqlite-dialect-C1xgdqho` | 3.15 | 3.15 |
| Worker | `compiled-query` | 0.44 | 0.44 |
| Worker | `d1-sqlite-dialect-CFQyWgtB` | 5.26 | 5.26 |
| Worker | `dist` | 15.65 | 15.65 |
| Worker | `dist (second)` | 228.43 | 228.43 |
| Worker | `factory` | 290.28 | 290.28 |
| Worker | `index` | 6,322.46 | 6,322.46 |
| Worker | `kysely-adapter` | 0.08 | 0.08 |
| Worker | `node-sqlite-dialect` | 3.14 | 3.14 |
| Worker | `sqlite-adapter` | 2.13 | 2.13 |
| Worker | `sqlite-introspector-DeY-XxNH` | 281.43 | 281.43 |

### F3. The Result step

The old Result screen had three direct readers. The import page loads the screen from
`Result/ResultStep.screen.tsx` on demand and the app preloads it at a Result address through the existing
screen pattern. The row test now reads the atoms directly, so it no longer needs a window or toast stand-in.
The exact `./ResultStep` package key closed. The architecture and patterns guides and the frontend agent's
screen list name the moved screen.

| Former part of the screen | Where it lives under `src/Result/` |
| --- | --- |
| The Result step with its actions and table | `ResultStep.screen.tsx`, with `ResultStepProps` |
| The changed items and their “and … more” line | `ChangedList.component.tsx`, with `ChangedListItem` |
| The name, status and SKU cells | `ResultTable.component.tsx`, beside the text and outcome components |
| The five columns, widths, sort keys, reasons and row numbers | `ResultTable.data.ts` |
| The chosen filter, stored answer, filtered rows and CSV download | `ResultStep.atoms.ts`, with `chosenFilterOf`, `viewAnswerOf`, `shownRowsOf` and `saveNotImported` |
| Choosing the opening view, filtering rows, item counts and history lines | `ResultStep.rules.ts` |
| The six filter names | `values/ResultFilter.value.ts`; the literals, order and description follow the original schema |

The source lost its atom-builds line (3), component-names line (2), and one place each in block-files,
fast-refresh, module-folders, pattern-keys and props-types. Moving `ResultRows.test.ts` into `test/Result/`
removed a second module-folders line. With no defaults allowance on either destination, the defaults law found
one fallback in `ResultStep.rules.ts` (the person's filter) and two in `ResultTable.data.ts` (a reason and the
name of the person who decided). These three places carry their original line in the defaults baseline.
No other line carries.

Changing the original filter's “all” literal failed its new pin before the move. Ignoring a person's choice
failed the moved row test. Drawing the SKU in the Name column failed the table test, which reads all five
cells. Saying “plus” for the extra changed items failed the changed-list test. Returning no screen from the
Result loader failed the import-page test. Omitting Result from the preload failed the app's workspace test.
Fallow found no import cycles. The code and tests still import the CSV rules and the review draft at the
points that loaded them before.

### F3 production chunks

Both production builds passed the identity check. Each emitted the full F2 list above, 57 browser JavaScript
files and 11 Worker JavaScript files, with the following differences in Vite's reported sizes (kB before gzip).
Every unlisted name and size in the F2 “After” column matches both F3 builds.

| Browser chunk before | Browser chunk after | Before | After |
| --- | --- | ---: | ---: |
| `ResultStep.screen` | `ResultStep.screen` | 10.05 | 10.13 |
| `ImportPage.screen` | `ImportPage.screen` | 82.06 | 82.05 |
| `ReviewDraft.atoms` | `SaveFile.browser` | 48.53 | 48.53 |

The Result and Review screen chunks both import the renamed shared file. It contains the draft's refusal
“Nothing was confirmed. Your decisions are kept in this browser; confirm again once you are signed in as
yourself.” The entry chunk has no static import of either screen, the shared draft code or the CSV writer.
The compiled Result chunk still imports `NotImported.rules` dynamically. The existing large-chunk warning
appeared in both builds. No browser session, live import or hosted check was run for this part.

### F4. The draft and the live review

`src/ReviewDraft.atoms.ts` moved to `src/Review/ReviewDraft.atoms.ts`. Its 20 exported keyed
atoms gained `Of` names, including `regionStateOf` for the old `reviewStateAt` and `reviewUntickedOf`
for `reviewUntickedAt`. Its 14 source and test readers include the Result screen and the tab-reload test,
whose dynamic import and failure message now name the same new path. Readers of `draftOf` import it
from `Draft/Draft.atoms.ts`. The screen and the draft share the same `ReviewLocal` codec in
`Review/values/ReviewLocal.value.ts`, including its state object's identity and its constructor defaults.
`Review/ReviewDraft.rules.ts` holds `acceptsSentence` and its private row and field sentence builders.

`src/LiveReview.atoms.ts` moved to `src/Review/LiveReview.atoms.ts`. Its 11 exported keyed atoms gained
`Of` names, including the write atoms. The model's state is exported directly as `liveReviewStateOf`.
The seven source and test readers now get the review read from `Import/Imports.atoms.ts` as `importReviewOf`
where they used the old hand-on. The queue request schemas stay private. `test/ReviewDraft.test.ts`
moved to `test/Review/ReviewDraft.test.ts`. The earlier F parts placed the item import test and closed all four exact keys.
G4 removed the LiveReview block-files entry in `887b09061`.

| Ledger | Change in F4 |
| --- | --- |
| atom-names | Removed 20 on ReviewDraft and 11 on LiveReview |
| block-files | Removed 3 on ReviewDraft and 2 on its test. Both now read the draft state module whole |
| module-folders | Removed one each for both atoms files and the test |
| words | Removed all 3 on ReviewDraft. The package ledger is empty |
| defaults | LiveReview keeps 4 fallback places. ReviewDraft keeps 3 and carries the fourth to its rules file for the field label |
| provenance, unchecked, test-asserts | Both atoms files keep 1 provenance place each. ReviewDraft keeps its 5 unchecked places and its test keeps 7 test-asserts places at the new paths |

Before the move, copying a region state instead of preserving its reference failed the region's write test.
Changing the saved-progress screen name failed the stored-key and reload test. Skipping the field label
lookup failed the tests for a save answer and a refused confirm. Changing the local codec's suggestions
property failed the new encoded-shape test, which pins the empty decisions, undo and redo arrays as well
as the absent suggestions. The tab-reload and model-queue tests ran with their new imports.

The builds before and after F4 both passed build identity. The 57 browser and 11 Worker JavaScript chunks
kept every name and reported size from the F3 list, apart from content hashes. The two lazy screen chunks
still import the 48.53 kB shared draft code in `SaveFile.browser`. The 10.13 kB Result chunk still loads
`NotImported.rules` (0.46 kB) on demand. The 259.13 kB Review chunk and the draft code remain outside
the initial entry's static imports. Fallow found no import cycles. F4 had no browser walk or hosted run.

### Independent reviews of F

The move review compared F1 through F4 with E, inspected import chunks, compared the screen words and ran 142 focused tests.
Two changes to the loaders escaped the existing tests. Removing the Saving guard fetched Review while the file was still being read.
Adding Review to the Result preload fetched both screens on a direct visit to Result. The upload test now checks before the first
header arrives. The workspace test gives Review a fresh module factory for the Result visit. Each deliberate change failed its
new assertion. With both loaders restored, all 23 upload-owner tests and all four workspace tests passed.

The laws review traced the defaults and ledger entries to their sources and checked that the moved tests still run in their
original projects. Its two documentation corrections point to the atom that calls the domain review and credit G4 for the
earlier LiveReview allowance removal.

### F after the locale laws landed

The four list indents now use logical start padding. The direction ledger drops the four old occurrences.
The Review body and flagged-row counts use the existing `countText` grouping for stock quantities and row counts.
The stock-value property test still computes cents with BigDecimal and formats the whole-dollar digits with `countText`.
The locale-format ledger drops the old Review screen, WhyFlagged, and review-honesty entries (two places each).

The eleven Result plural expressions moved as ten on the screen and one in its rules. The two Review screen expressions
moved one each to MatchTakeBacks and ReaderWarnings. The four on ReviewDraft, one on WhyFlagged and one in reviewParity
followed their renamed files. These source and destination totals match.

### The screen check of pull request F

Dana Whitfield opened items_messy.csv on a fresh local database. Review read 200 rows and offered to import 155 and skip 45. Why flagged? showed two SKU clashes, including row 148 against row 43. On row 91, Dana typed 10, 20 and 30 in the dimensions dialog and kept cm. The Ready count rose to 156. Expanding Zinc-Plated Spring showed the original dimensions without a height, the new 10 × 20 × 30 cm and Dana's name.

In the vendors dialog for row 80, adding an empty second vendor and pressing Save reported the first vendor's missing unit cost and the second vendor's missing name. After Dana typed 12.50 for the first cost, only the message under the second name remained. Escape closed the dialog. Separately, uploading a three-row Windows-1252 CSV showed the reader warning above Review. It named the encoding, identified row 2 and suggested saving as CSV UTF-8. Row 2 displayed Café bolt with its accent.

The confirmation counted 156 to import and 44 to skip. The first confirmation received HTTP 401 and showed “We could not tell who you are.” Reload preserved the edit. Confirming again opened Result. Dana selected all four filters and read their counts: 44 not imported, 156 imported, zero already there and 200 in all. The downloaded CSV contained a header with the reason column and 44 data rows. On a fresh Result load, the browser fetched the not-imported writer after Dana pressed Download.

From View items, Dana changed AAT-7076 to Brass Washer M6 checked. Back on Result, taking back the import removed 155 items and kept the edited washer. The history named Dana. Uploading the same sample again showed one stored difference. Its two choices displayed the stored and incoming names. Keeping the stored washer put one row under Already there. Undo brought the difference back and offered Redo.

The save-again message appeared briefly after the choice. That choice did not show competing decisions requiring a choice between two screens. The HTTP 401 above occurred on import confirmation. The first attempt to undo the dimensions edit had no visible effect. Undo of the stored-item decision was observed separately.

Dana also opened the same three-row Review in two tabs. After the second tab imported the rows, the first tab still offered Leave out. Pressing it for Café bolt briefly showed Save again and two to import. The tab then opened Result with all three rows imported, including Café bolt. Both tabs agreed on the result.

In a separate browser run, Dana took the browser offline and pressed Leave out on Café bolt. The model requests failed with the browser's disconnected error. Pressing Save again while offline left “1 decision is not saved yet” visible alongside the connection warning. After reconnecting and retrying, the notice cleared. Reload still showed one row left out, Dana's name and the Put back button. This was a transport failure. A server refusal while connected was not seen on this walk.

Two independent browser sessions then opened the same row with a missing height. One entered 10 × 20 × 30 cm while offline. The other saved 11 × 20 × 30 cm while connected. On reconnecting, the first browser showed “1 row waits for you.” The line for row 2 displayed both sets of dimensions and offered Use mine and Keep theirs. Pressing Import left the competing row on Review. Pressing Keep theirs cleared the line. After reload, all three rows were ready and row 2 was marked Edited by Dana.

## Pull request I

### I1. The Items table configuration and its display rules

The two remaining catalog display helpers moved from `internal/` to `Items/ItemText.rules.ts` and `Items/DataTable.rules.ts`. Their bodies are unchanged. Review, the Items page, the item editor and the review-honesty test now use the Items rules. The review-honesty test was the last user of the exact `./ItemText` package key. Both defaults exceptions now point to the rules that contain the expressions.

The Items page query and its optimistic result moved to `Items/Items.atoms.ts`. The item editor and three tests follow the moved atoms. The Items page uses the query atoms and imports the table configuration from `Items/ItemsTable.data.ts`. That file constructs both configurations once. The ordinary table sorts by SKU and the searched table keeps the server's relevance order.

The two internal-helper entries left the block-files ledger. The item-text entry left pattern-keys. The old Items atoms entry left module-folders and comment-paths. Its three unchecked constructors followed the renamed file. All six affected laws passed. The catalog web source and test type checks passed. Six focused test files passed all 59 tests. Changing the default page size from 20 to 10 made the pending-filter pagination test write an unexpected `perPage=20` into the address.

Before this move the four Items test files passed all 34 tests, Fallow reported no import cycles, and the production build passed its Worker identity check. The Items page chunk was 51.45 kB, the sort menu 5.98 kB and the filter menu 13.67 kB.

### I2. The Items page and its columns

The Items screen now draws the toolbar, table and cards from the Items folder. The toolbar component still loads Sort and Filter separately. The cell components keep the same references across facet reads. The column rules build the definitions and apply new facet values to column metadata. The column data builds the editor and viewer lists once. A separate layout data file holds widths, labels and construction options so the rules and the already-built lists can import in one direction. The column atoms still use the same request key and keep the facet query unwatched.

The app workspace, route preload and workspace test now use the screen pattern key. The column and address tests use the actual table configuration. The assistant test imports the kept columns from their atom module. The exact ItemsPage key and the itemsTableConfig alias have gone.

The old screen's ledger entries fell by five atom builds, five block-file occurrences, nineteen component names, five fast-refresh occurrences, one exact key and one file outside its module. The three right alignments now use logical end alignment. Quantity, reorder point and page totals use the same default-locale whole-number formatter already used by Upload. Its old formatter entry fell by one. The two plural expressions stayed on the screen. The one unchecked construction option went to the layout data. Four of the five fallback counts went to the column rules and one stayed on the screen. The ledger records name the old file as the source.

Against the same repository base, the production Items page went from 51.46 to 51.26 kB. The sort menu stayed at 5.98 kB and the filter menu at 13.67 kB. The build passed production identity and Fallow found no import cycle. The catalog web source and test type checks and 25 column, address and assistant tests passed. Replacing a cell function while applying new facet values failed the column identity test. Substituting a different screen in the lazy Items route failed two workspace tests. After restoring the code, both column tests and all four workspace tests passed.

### I3. The item editor and its keyed atoms

The editor, edit form, four tests and their imports moved into Items. The edit and conflict helpers now live in the editor rules. EditorState and ItemSave each have a value file. The six per-key editor atom maps retain the item IDs encountered during the page lifetime. The member-scoped saved items and drafts keep their scope. The editor still writes through the existing atoms. The editor machine is scheduled for H3.

The ItemSave regression checks the schema identifier and encoded base, edit, opened and typed fields. Changing its identifier made the test fail. The restored Items suite passed all 37 tests. Fallow found no import cycle. The production identity check passed. The Items chunk was 51.24 kB, Sort 5.98 kB and Filter 13.67 kB. The independent laws review found a retired package key in the architecture guide. The guide now lists the two remaining fixture exports.

### The screen check of pull request I

As Dana, I imported 155 ready items from the messy sample and skipped 45. Items opened on page 1 of 8 at 20 per page. Next and Previous moved between pages 1 and 2. Typing washer found seven matches, with Brass Washer M6 first. Selecting packaging found 28 items. The KG quick filter found 20 of 155, with Oak Rod 1/2in first. A bookmarked 201-character search read “A search can be at most 200 characters; this one has 201.” Clear the search returned to Items.

In View I turned on the remaining columns. Brass Washer M6 showed $26.99, 2,455 BX, rohs and 69 × 27.3 × 45.4 cm. Oak Sanding Disc showed domestic, two vendors including Acme Industrial as preferred, a reorder point of 312 EA and a first-received date of 2024-09-11. After the table assistant hid SKU, a reload kept it hidden. Manual View toggles returned to the fitted layout on reload. Sort opened on SKU ascending and Filter offered Add filter. On a fresh visit to the dev server, Network showed the sort module already requested on the landing page, followed by the Items and filter modules on navigation to Items. Both menus had separate production chunks.

I changed Brass Washer M6 from components to supplies and pressed Save. That dialog closed. With its real update request held in the browser, I opened Oak Sanding Disc and typed “Oak Sanding Disc unsaved”. I released the request. After HTTP 200 and the saving indicator cleared, Brass Washer M6 showed supplies and the second dialog still held the typed name. At 390 pixels the first card showed AAT-7076, supplies, BX, $26.99, 2,455 BX and Edit. Screenshots record the open second editor and the phone cards.

### H1. The draft machine

The Review screen and its atoms read the draft machine as DraftState. Its update takes a state and a message and returns the new state and the intents to perform, in order. The interpreter still writes the new state and applies local intents in the same atom batch. It then keeps the waiting rows in the browser before performing the server intents.

State, Message, Intent and Stepped have their own value files. The transition rules read those values directly so update can call the rules without an import cycle. The decision helpers moved into the draft rules. The shared empty intent list lives in the draft data. None of the four original schemas had an explicit identifier annotation. The shape tests check those annotations, the existing descriptions and encoded draft fields, and the new state and intents fields of a transition reply. Adding an Ask intent to the default list made the new test fail.

The catalog block-files ledger fell from 52 places across 29 files to 10 places across four Upload files. The fallback in the rule that applies row changes moved with that function. Two constructors in startAgain now check their inputs when rebuilding a stray flight and the reopened draft. On a valid draft retaining 5,000 flight rows and their earlier decisions, the two warm benchmark runs measured median increases of 18.32 and 20.07 ms for startAgain. With 200 rows the increases were 2.82 and 0.83 ms. The encoded results matched at both sizes. The focused reopen and delayed-save regression tests passed. Fallow found no import cycle, the production build passed its Worker identity check, and all 100 app web tests passed.

### The screen check of pull request H1

Dana opened the messy sample with 24 rows needing a decision, 21 that could not import and 155 ready. Entering 10 × 20 × 30 cm on row 91 made 156 ready. The expanded row showed the new dimensions and who had changed them. Adding a vendor with no name showed the error under that vendor. Filling the other vendor's missing cost removed its own error. Result showed 156 imported, 44 skipped and zero already there. All four filters agreed with those counts. Download requested the writer and produced 44 CSV data rows. After Dana edited one washer, take-back removed 155 items and kept the edited one. On re-import, Undo restored its stored-item choice.

In a fresh database, pressing Leave out 2 changed the count from 155/45 to 157/43. After the pending save cleared, 157/43 survived reload. Undo and Redo restored the two counts. Undo in a second tab showed 155/45 there. The first tab still showed 157/43 after 20 seconds and showed 155/45 after reload. The same sequence ran on the merged PR I base and on H1.

A three-row Windows-1252 file showed the encoding warning and Café bolt. Offline, leaving that row out showed one unsaved decision and Save again. Attempting to reload raised the browser's leave warning. After reconnecting and retrying, Left out survived reload. Two sessions that entered different dimensions saw both values. Keep theirs cleared the conflict. A stale tab attempting a decision after another tab confirmed the import was told the import was no longer open. An ordinary uncontested online save refusal was not seen.

After the owning tab released its lock, a second tab took up its pending row. The browser queue key moved to the second tab's ID under the same organization, member and import. The returning original tab showed the saved count but no ownership notice during the 15-second observation. On the local Alchemy stack Dana accepted two SKU proposals, changed the SKU source to Internal Notes, and read that the match took back the proposals on rows 148 and 195. The notice remained after reload. The match was chosen by Dana.

### Pull request H2, the upload machine

The Upload atom sends eleven messages to `UploadState.update`. It writes the returned state before running the intents in order. Saving the first time and acknowledging each piece both prefetch Review. Preparing and Cancelling mark the running upload as final. The member-scoped registry still owns the worker, its requests and cancellation. The row estimate, failure step and completion outcome each have a value file. The bar and the filename read from the new rules file.

Each message has a test of its complete state and intent list. Breaking its branch in isolation failed that test and the other seventeen tests passed. The runner test observed 0, 1 and 2 acknowledged rows when it requested the Review code, even though the module loaded only once. On the main revision containing #982 the Upload and past-import suites passed 57 tests and the app session suite passed 41. The positive transient-error predicate still governs the three retries, and an HTTP 400 stops at its first response. The catalog block-files ledger went from ten places in four files to zero.

### The screen check of pull request H2

On a fresh local database Dana chose a 30,000-row CSV. She saw Reading change to Saving, a chunk arrive and the saved count advance. The browser requested the Review code during Saving. Cancel removed the partial upload, the server acknowledged the discard, and the file chooser returned. An empty workbook showed a refusal with guidance for choosing another file.

A clean CSV with 25 data rows reached Preparing the review. Dana switched organizations while the final request was held. The upload finished in its starting organization. The notice in the destination named the file, and switching back showed the file with its Continue action. These three cases ran before H2, on the H2 machine and again on the main revision containing #982.

For the manual retry check, the browser interrupted four chunk requests. The gaps between attempts were 407, 807 and 1,609 milliseconds. The page showed “The file was not saved”. Dana pressed Continue once on the retained file. The new begin, chunk and finish requests all returned 200 and the review opened with that file's name.

### Pull request H3, the item editor

The editor handles opening an item, reopening a refused save, keeping a draft, saving and closing. When saving an open editor, it uses the latest accepted base revision, the form values at opening and the values submitted. Its atom writes the closed state before dispatching the save. A submit or a draft arriving after the editor closes sends no request.

Six transition tests and ten integration tests passed. Eight deliberate changes to the transitions each failed the corresponding assertion. Restoring the implementation returned all sixteen tests to green.

### The screen check of pull request H3

After importing the 155 ready rows from the messy CSV, Dana changed Brass Washer M6 to supplies and saved. While that request was held, she opened Oak Sanding Disc and typed “Oak Sanding Disc H3 unsaved”. The washer request returned 200, its row showed supplies, and the second editor retained her draft. Back and Forward restored the typed name after the row unmounted. Explicitly closing the dialog discarded the draft.

A second session saved a quantity of 2,456 for the washer. The first session submitted its description on the older revision and received 409. “Changed by someone else” offered “Edit again”. The reopened editor held both the typed description and the quantity of 2,456. The next save returned 200 and both values survived reload. At 390 pixels wide, Dana opened the washer from its card and saved a new description. Reopening after reload showed the new description and the same quantity. The editor walk recorded one console error during the conflict and zero uncaught page exceptions.
