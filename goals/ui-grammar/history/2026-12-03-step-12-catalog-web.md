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
