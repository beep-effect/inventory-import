---
type: Research
title: "packages/catalog/web placed under the UI grammar"
description: "Every source file of packages/catalog/web/src given a place under the UI grammar decided on 2026-11-29: its module folder, stem and kind, the names it exports after, and the work (move, split, rewrite). Eleven module folders, the draft machine as a rename, the upload and the item editor as rewrites, the risks to a person's stored data, and thirteen ordered steps."
from: explorations/module-taxonomy
---

# packages/catalog/web placed under the UI grammar

> A dry run, made on 2026-11-29 by a reading agent at `a567efc6`, after the first twelve decisions on the UI packages
> and before the ten that answered what it found. Every placement below is a proposal from reading the files: no
> check, test or build was run and nothing was seen on screen. Where a decision of
> [the packet](../decisions/) or of [ideal-architecture](../../ideal-architecture/decisions/) made later that day
> says otherwise, the decision holds. "The earlier censuses" it names were working notes of the same day and are not
> in the repository. The goal it serves is [ui-grammar](../../../goals/ui-grammar/SPEC.md).

Read-only, in the worktree `.claude/worktrees/ui-grammar` at `a567efc6`. Every file below was opened (its doc
comment, every `export` line, and the bodies of the screens, the machines, the upload and the reader). Counts come
from `wc -l`, `rg` and `find`. The earlier censuses (02, 05) were taken a few commits back. The file list still
matches: 60 source files, 27 at the top and 33 under `internal/`, 4 of those in `internal/spreadsheet/`. The tests
are 44 `test/*.test.ts` files, plus 9 support files, 3 fixture helpers and the fixture tree. Tests appear only as
counts.

Words used below:
- **move**: the file goes into a module folder and may get a new name or ending. Its content does not change apart
  from import lines.
- **rename**: same as move, but the file stays at `src/`.
- **split into N**: the content leaves for N files.
- **rewrite**: tested logic changes; the row says what changes.
- **Of / no suffix**: the atom-naming decision. A keyed atom ends in `Of`, a scoped one in `Scope`, and no atom ends
  in `Atom`.

## 0. The module folders proposed

`src/` gets 11 module folders. A few package-wide files stay at the root, as the domain keeps `Catalog.api.ts` at its
root (see ruling R10).

| Folder | The one-sentence test | Holds |
| --- | --- | --- |
| `Import/` | The Import page the person opens from "Import a file": the four-step stepper, its address, and the words every step shares. | ImportPage screen, the imports' atoms, the address rules, import words, `OutcomePill` |
| `Upload/` | The Upload step: choose, drop or open the sample, watch it go up, cancel, and choose another sheet. | UploadStep screen and its pieces, the upload machine and atoms, the sheet button and chooser |
| `Reading/` | The spreadsheet reader and its worker, which a reader looks for by name. The CLI's parity command and the server test support use it without any screen. The domain calls this module `Reading`. | the reader's rules, the worker entry, the worker's messages as values, the worker spawn |
| `Match/` | The Match step: which file column fills each field. | MatchStep screen |
| `Review/` | The Review step: the rows that need a decision, the lines above them and the cell forms. | ReviewStep screen and its 8 pieces, its atoms, the review-region translation, WhyFlagged, the cell forms and drafts |
| `Draft/` | The person's unsaved decisions on one import, which a reader looks for by name. The domain calls this module `Draft`. | the draft machine (`Draft.state.ts`), its ten rule files, its atoms, the kept rows, the decisions in words |
| `Result/` | The Result step: what happened to each row, the download and the take-back. | ResultStep screen, its pieces, atoms, columns |
| `Items/` | The Items page: its table, the cells and the item editor dialog opened from a row. | ItemsPage screen, table and cell components, column rules and atoms, the editor |
| `Assistant/` | The table assistant popover on the Items table. The domain calls this module `Assistant`. | TableAssistant component, its atoms, the conversation, the view patches |
| `Notices/` | The notices above every page about kept decisions. | KeptNotices component, notice atoms, the stored notice value |
| `Activity/` | The catalog's two lists on the app's Activity page: Past imports, which the Upload step also shows in short, and Decisions. | PastImports and ImportDecisions components, their columns, captions and atoms |
| root | Package-wide: the API binding and the keys, plus the pieces that name no catalog concept. | `Catalog.data.ts`, `Catalog.runtime.ts`, `LazyScreen.*`, `NewerVersion.component.tsx`, `Drawn.rules.ts` |

**The ones that were hard to place**, with the alternatives:

- **Draft machine: `Draft/` or inside `Review/`.** The draft is "the review's draft for one import", and the person
  never sees a thing called the draft. Keeping it in `Review/` would make one folder of about 38 files. A separate
  `Draft/` passes only the second test (a reader looks for it by name). The domain has a `Draft/` too, so its name is
  reused. Two more things argue for `Draft/`: `Notices.atoms.ts` and `Imports.atoms.ts` (through `askBeforeLeaving`,
  used by the app's Workspace) read the draft without any Review screen, and the domain's own `Draft/` folder already
  writes `DraftAccess.rules.ts` and `DraftReview.rules.ts`, the prefix style used below. Recommended: `Draft/`.
- **Reader: `Reading/` or inside `Upload/`.** The protocol's own words are "what the upload screen and its reader
  worker say to each other". An `Upload/` holding the reader would have about 23 files. A separate `Reading/` has 13
  and matches the domain's name. Recommended: `Reading/`.
- **The item editor: `Items/` or its own `ItemEditor/`.** It is a dialog opened only from an Items row, and its save
  shows through the Items page's atom (`Items.atoms.ts` is imported by the editor). Recommended: `Items/`, which then
  has about 15 files.
- **The past-imports list: `Activity/`, `Upload/` or `Import/`.** The full list is a tab of the app's Activity page,
  and the short list is drawn on the Upload step. Recommended: `Activity/`, holding both as one flat compound
  (`PastImports`, `PastImportsShort`); the Upload step imports it.
- **`internal/format.tsx` (import words): `Import/` or `Result/`.** Seven files in four folders read it.
  Recommended: `Import/`, the page that owns all four steps.
- **`internal/leftOver.ts`: `Draft/` or `Review/`.** Read by `Notices` and `Result` as well as by Review.
  Recommended: `Draft/`, since it is the draft's decisions in words.
- **`SheetButton` and `SheetChooser`: `Upload/`, `Import/` or `Reading/`.** They are drawn in the ImportPage's bar,
  and a new choice reads the workbook again through `startUpload` and `openWorkbook`. Recommended: `Upload/`.
- **`Imports.atoms.ts`: keep it whole in `Import/`, or split it by step.** Split by step would put `matchColumn` in
  Match, `suggestFixes` in Review, and `takeBackImport` and `putConfirmed` in Result. Recommended: keep it whole. It is
  one subject (the imports' reads and writes), and nine files read it.
- **`internal/itemText.ts`: `Items/`.** `Review/` reads it too (ReviewStep and ImportReview.rules). Recommended:
  `Items/`, since it is item words.

## 1. File by file

Paths after are relative to `src/`. Every file of the 60 has a row.

### Root

| Today | Lines | What it holds (read) | After | Names after | Work |
| --- | --- | --- | --- | --- | --- |
| `Catalog.data.ts` | 36 | `catalogKeys`, the reactivity keys of every catalog read | `Catalog.data.ts` | — | none (unchanged). Its key `./Keys` (no importer) becomes the `./*.data` pattern |
| `Catalog.runtime.ts` | 130 | `CatalogClient` (a Context.Service whose literal id is `"@inventory/catalog-web/Catalog.runtime/CatalogClient"`), `configureCatalog`, `call`/`callWrite`/`fork`/`runExit`/`catalogRuntime`/`apiPrefixOf`, `catalogApi = makeApiAtoms(...)`, the `CatalogUnbound` TaggedError, 4 types | `Catalog.runtime.ts` | — | none (unchanged; it stays put so its id string still names its file) |
| `LazyScreen.atoms.ts` | 47 | `lazyScreen(effect)`: builds one kept atom for the chunk and returns a `LazyScreen` component that draws it or `NewerVersion`. The app imports it (App, Workspace), and so do ImportPage and ItemsPage | see ruling R1; recommended `LazyScreen.component.tsx` (`LazyScreen`) + `LazyScreen.atoms.ts` (`screenOf`) | `lazyScreen` → `LazyScreen` component + `screenOf` | rewrite (R1): the 5 call sites here and 2 in the app change from a factory to a component with a `screen` prop |
| `NewerVersion.screen.tsx` | 26 | an `Alert` with Reload (the words `sayError` gives `ChunkNotLoaded`) | `NewerVersion.component.tsx` | — | rename (ending only; the decision names this file a component) |
| `internal/result.ts` | 66 | `resultOf`, `openedOf`: an `AsyncResult` as `Drawn`/`Opened` (data, failure, updating); uses the client's `failureOf` | `Drawn.rules.ts` (alternative: move to `@inventory/client`) | — | rename (not `Result.rules.ts`, which would read as the Result step) |
| `internal/browser.ts` | 38 | `query`, `inputInPicker`, `data`, `parameter`, `droppedFiles`, `refCallback`: nullable DOM reads as Options | the new foundation package, `Dom.browser.ts` (ruling R11) | — | move to another package; 6 files here import it |
| `internal/dom.adapter.ts` | 11 | `Dom.portalTarget`: an unmounted slot as `O.none()` | the same foundation `Dom.browser.ts` (the batch decision names it `Dom.browser.ts`) | — | move to another package (1 importer: ImportPage) |

### `Import/`

| Today | Lines | What it holds | After | Names after | Work |
| --- | --- | --- | --- | --- | --- |
| `ImportPage.screen.tsx` | 306 | the page with the stepper; 3 module-level `lazyScreen` steps (Match, Review, Result); 4 atoms (`nothingToFollow`, `readAgainWhenBack` keyed, `readAgain` write, `noImport`); local `NotReadAgain` | `Import/ImportPage.screen.tsx` (ImportPage only), `Import/ImportPage.atoms.ts` (the 4 atoms), `Import/NotReadAgain.component.tsx` (`NotReadAgain`) | `readAgainWhenBack` → `readAgainWhenBackOf` | split into 3. The 3 lazy steps follow R1 |
| `Imports.atoms.ts` | 308 | 6 keyed atoms, 2 queries, 5 write atoms; `viewWith` (pure); `changeView`, `putView`, `putConfirmed` (plain functions that write the registry); types `OpenWorkbook`, `ColumnPick`; a re-export of `askBeforeLeaving` | `Import/Imports.atoms.ts`; `viewWith` → `Import/ImportView.rules.ts`; `ColumnPick` → `Match/values/ColumnPick.value.ts`; `OpenWorkbook` → R4 | `importView`, `importViewShown`, `followRemoval`, `importTable`, `openWorkbook`, `removeImport` → `…Of`; `changeView`, `putView`, `putConfirmed` become write atoms | rewrite: three registry functions become write atoms, and every caller changes from `f({registry,…})` to `registry.set(f, …)` (ReviewDraft.atoms, ResultStep, Upload.atoms). The re-export is dropped; the Workspace imports `askBeforeLeaving` from `Draft/Draft.atoms` |
| `internal/route.ts` | 31 | `importInAddress`, `importAddress`: where an import's step sits in the address | `Import/ImportAddress.rules.ts` | — | move (10 src importers; the Workspace uses it through `./Route`) |
| `internal/format.tsx` | 128 | `Text`, `OutcomePill` (components); `importWords`, `reviewStepWords` (word tables); `leftToDecide`, `heldBackSentence`, `notImportedColumn` (sentence builders); re-exports of `day`, `when` and `download` from the kit | `Import/ImportWords.data.ts` (the two tables), `Import/ImportWords.rules.ts` (the three builders), `Import/OutcomePill.component.tsx` (`OutcomePill`); `Text` → `Result/ResultCell.component.tsx` (its only user is ResultStep's columns) | the 3 re-exports are dropped; callers import the kit's files directly | split into 3 (plus `Text` into a new Result file). `fast-refresh.json` entry 14 (count 8) goes |

### `Upload/`

| Today | Lines | What it holds | After | Names after | Work |
| --- | --- | --- | --- | --- | --- |
| `UploadStep.screen.tsx` | 681 | the step; local `UploadProgress`, `FileNotKeptLine`, `OpenImport`, `PastImports`; atoms `fileOverPage` and `uploadProblem` | `Upload/UploadStep.screen.tsx`, `Upload/UploadProgress.component.tsx`, `Upload/FileNotKeptLine.component.tsx`, `Upload/OpenImport.component.tsx`; the local `PastImports` → `Activity/PastImports.component.tsx` as `PastImportsShort`; the 2 atoms → `Upload/Upload.atoms.ts` | — (`uploadProblem` keeps its name; the app's `session.test.ts:490` reads it) | split into 4 new files, plus 2 existing ones |
| `Upload.atoms.ts` | 704 | `uploadState` (kept of member); the private `set`, which writes the state **and** marks the running upload last on Preparing/Cancelling and prefetches the Review chunk on Saving (lines 159-172); `start`, `cancel`, `program`, `arrive`, `discard`; the worker spawn `reader` (lines 247-275, `new Worker(new URL("./internal/reader.worker.ts", …))` at 253); 2 private TaggedErrors; `UploadEnd` (`Data.taggedEnum`); `UploadStart` (an interface with an `onEnd` callback); a re-export of `UploadState`; writes `startUpload`, `cancelUpload`, `dismissUpload` | `Upload/Upload.atoms.ts`; `reader` → `Reading/Reader.browser.ts`; `UploadEnd` → `Upload/values/UploadEnd.value.ts` (R5); `UploadStart` → R4 | the type re-export of `UploadState` is dropped | rewrite: every `set(registry, UploadState.cases.X.make(…))` (14 sites) becomes `update(state, Message.X(…))`, and `set`'s two side effects become Intents the atom runs. Tests: `UploadOwner.test.ts` (503 lines) and `UploadMachine.test.ts` |
| `Upload.state.ts` | 261 | `RowEstimateKind`, `RowsUnknown`, `RowsAbout`, `RowsCounted`, `RowEstimate`, `UploadState` (schemas); `rowsOf`, `progressOf`, `fileNameOf`, `isStoppable`, `isBusy` | `Upload/Upload.state.ts` exports `State` (the union), `Message` (new: read progress, saving started, piece saved, preparing, cancelling, refused, outdated, failed, dismissed, idle), `Intent` (new: `PrefetchReview`, `LastRequestOut`), `initial` (Idle) and `update`; `RowEstimate` with its members and `rowsOf` → `Upload/values/RowEstimate.value.ts`; the 4 functions stay or go to `Upload/Upload.rules.ts` (R6) | `UploadState` → `State` | rewrite (new `Message`, `Intent`, `update`; tested by `UploadMachine.test.ts`) |
| `internal/SheetButton.tsx` | 60 | the bar button that names the sheet and opens the chooser | `Upload/SheetButton.component.tsx` | — | move |
| `internal/SheetChooser.tsx` | 53 | the picker of sheets, and why one was chosen | `Upload/SheetChooser.component.tsx` | — | move |

### `Reading/`

| Today | Lines | What it holds | After | Names after | Work |
| --- | --- | --- | --- | --- | --- |
| `internal/reader.worker.ts` | 147 | the worker's entry: decodes a `ReadRequest`, runs `readSpreadsheet`, posts `ReadMessage`s | `Reading/Reader.main.ts` | — | move. Three references move with it: `Upload.atoms.ts:253` (now in `Reader.browser.ts`, same folder), `apps/inventory/vite.config.ts:190` and `test/ReaderWorker.test.ts:74` |
| `internal/protocol.ts` | 143 | `ReadRequest`, `WorkbookDetails`, `ReaderWorkbook` (Option of it), `ReaderProgress`, `ReaderCause` (schemas); `PlainHead` (an alias of `StagedHead.Encoded`); `ReadMessage` (a `Data.taggedEnum`, not a schema) | `Reading/values/ReadRequest.value.ts`, `WorkbookDetails.value.ts` (with `ReaderWorkbook`, worked out of it), `ReaderProgress.value.ts`, `ReaderCause.value.ts`, `ReadMessage.value.ts` (R5) | `PlainHead` is dropped (2 uses here, 2 in `UploadOwner.test.ts`, written as `StagedHead.Encoded`) | split into 5 |
| `internal/spreadsheet/index.ts` | 33 | the one door: `readSpreadsheet`, which loads `read.ts` as its own chunk | `Reading/Spreadsheet.rules.ts` | — | move (no `src` importer; 6 tests and `apps/inventory/test/server/support/files.ts` use it) |
| `internal/spreadsheet/read.ts` | 292 | `sniff`, `readSpreadsheet` (an `Effect.fn` that needs nothing provided), `ReadProgress`, `ReadSpreadsheetInput` | `Reading/SpreadsheetReader.rules.ts` | — | move (its lazy `import("./xlsx.ts")` and `import("./csv.ts")` at 243, 276 and 290 are rewritten to the new names) |
| `internal/spreadsheet/csv.ts` | 133 | `readCsv`, `pieceChars` | `Reading/Csv.rules.ts` | — | move |
| `internal/spreadsheet/xlsx.ts` | 254 | `readXlsx`, `containerOf` | `Reading/Xlsx.rules.ts` | — | move |

New in `Reading/`: `Reader.browser.ts`, the worker as a stream of its messages, moved out of `Upload.atoms.ts`.

### `Match/`

| Today | Lines | What it holds | After | Names after | Work |
| --- | --- | --- | --- | --- | --- |
| `MatchStep.screen.tsx` | 169 | the step: field to column, with examples; one component, no atoms | `Match/MatchStep.screen.tsx` | — | move (its lazy import in ImportPage moves with it) |

### `Review/`

| Today | Lines | What it holds | After | Names after | Work |
| --- | --- | --- | --- | --- | --- |
| `ReviewStep.screen.tsx` | 652 | `ReviewStep`, the exported `AboveReview`, local `ReviewBody`, `NotSavedYet`, `LinesAsking`, `LinesOf`, `MatchTakeBacks`, `NotImportedYet`, `ReaderWarnings`; 10 atoms (`currentReview`, `kindsAtom`, `wordsAtom`, `ruleFixesAtom`, `lookingOnly`, `rowsOf`, `columnsOf`, `recheckOf`, `regionGiven`, `linesShownOf`) | `Review/ReviewStep.screen.tsx`, `Review/ReviewBody.component.tsx`, `Review/AboveReview.component.tsx`, `Review/ReviewLines.component.tsx` (`ReviewLines` ← `LinesAsking`, `ReviewLinesGroup` ← `LinesOf`), `Review/NotSavedYet.component.tsx`, `Review/MatchTakeBacks.component.tsx`, `Review/NotImportedYet.component.tsx`, `Review/ReaderWarnings.component.tsx`, `Review/ReviewStep.atoms.ts` | atoms: `currentReview` → `currentReviewOf`, `regionGiven` → `regionGivenOf`, `kindsAtom`/`wordsAtom`/`ruleFixesAtom` → `kinds`/`words`/`ruleFixes` | split into 9 |
| `ReviewDraft.atoms.ts` | 857 | 19 keyed atoms over the draft; `acceptsWords` (words); `whileCurrent` (a function that builds an atom); types `ReviewLocal` and `ReviewInput`; a re-export of `draftOf` | `Review/ReviewDraft.atoms.ts`; `acceptsWords` → `Draft/LeftOver.rules.ts`; `whileCurrent` → unexported, beside `regionGivenOf` (R3); types → R4 | all 19 → `…Of` (`reviewLocalOf` … `followDraftOf`). `reviewState` becomes `reviewStateOf`, which collides with today's `reviewStateAt`, so `reviewStateAt` → `regionStateOf` and `reviewUntickedAt` → `reviewUntickedOf`. The re-export is dropped | rewrite (renames, and moves of 2 functions). 8 tests import it |
| `ImportReview.rules.ts` | 404 | between the catalog's Review and the review region: `regionKinds`, `storedChoice`, `toRegionRows`, `toServerDecisions` … | `Review/ImportReview.rules.ts` | — | move |
| `internal/WhyFlagged.tsx` | 142 | "Why flagged?": every reason and proposal of the rows on screen | `Review/WhyFlagged.component.tsx` | — | move |
| `internal/CellForms.tsx` | 268 | `DimensionsForm`, `VendorsForm`; local `CellFormActions`, `DimensionsFields`, `VendorsFields`; 2 scoped atoms (`DimensionsScope`, `VendorsScope`, built by `makeFormScope` with `ScopedAtom.make`) | `Review/DimensionsForm.component.tsx` (`DimensionsForm`, `DimensionsFormFields`), `Review/VendorsForm.component.tsx` (`VendorsForm`, `VendorsFormFields`), `Review/CellFormActions.component.tsx`, `Review/CellForms.atoms.ts` (`DimensionsScope`, `VendorsScope`) | `DimensionsFields` → `DimensionsFormFields`, `VendorsFields` → `VendorsFormFields` (both private today) | split into 4 |
| `internal/cellDrafts.ts` | 202 | `DimensionsDraft`, `VendorDraft` (schemas); `numberOrText`, `dimensionsDraft`, `vendorsDraft`, `emptyVendor` | `Review/values/DimensionsDraft.value.ts`, `Review/values/VendorDraft.value.ts` (with `emptyVendor`), `Review/CellDrafts.rules.ts` (`numberOrText` and the two readers) | — | split into 3 |

### `Draft/`

`Draft.state.ts` after, read whole as `import * as Draft from "./Draft.state.ts"`:

```ts
export interface State { /* today's Draft, 28 fields */ }
export type Message = Data.TaggedEnum<{ Opened; Left; ViewArrived; Decided; Settled; ConfirmPressed; SaveRefused; … }> // today's DraftEvent
export const Message = Data.taggedEnum<Message>()
export type Intent = Data.TaggedEnum<{ Send; Ask; Say; Restart; … }>                                              // today's DraftEffect
export const Intent = Data.taggedEnum<Intent>()
export const initial: State = { held: O.none(), … }                                                                 // today's emptyDraft
export const update: { (message: Message): (state: State) => Stepped; (state: State, message: Message): Stepped }   // today's step, from Draft.rules.ts
// State's parts stay here (R6): Picture, Line, Lines, Sides, Waiting, Flight, Stray, LinePick, Keep, Said, TakenBackAt, Stepped …
```

Where the rest goes:
- The 3 schemas (`Side`, `Named`, `HeldBack`) go to `Draft/values/`.
- The 12 helpers (`only`, `thenStep`, `over`, `deltaOf`, `changesBetween`, `typedSkus`, `sameDecision`,
  `eachDecision`, `hasDecision`, `settled`, `notSaved`, `startAgain`) go to `Draft/Draft.rules.ts`. That file loses
  `step` and takes over the name.
- `update`'s body is today's `step`, together with `told`, `redrawn` and `changedElsewhere`. It calls
  `DraftTransition.rules.ts`.
- `Stepped`'s fields (`draft`, `effects`) are covered by ruling R7.

| Today | Lines | What it holds | After | Names after | Work |
| --- | --- | --- | --- | --- | --- |
| `Draft.state.ts` | 659 | the draft's types (16 interfaces and types), 3 schemas, 4 tagged enums (`Keep`, `DraftEvent`, `Said`, `DraftEffect`), `emptyDraft`, `none`, 12 helpers, a type re-export of `StaleAccept` | `Draft/Draft.state.ts` (as above), `Draft/values/Side.value.ts`, `Draft/values/Named.value.ts`, `Draft/values/HeldBack.value.ts`, helpers → `Draft/Draft.rules.ts` | `Draft` → `State`, `DraftEvent` → `Message`, `DraftEffect` → `Intent`, `emptyDraft` → `initial`, plus `update` (moved in) | rewrite (a rename across 18 src files and 17 tests, `Draft.state.test.ts` being 1,883 lines, plus `update` moving in). The decision calls it a rename, and that holds if R7 keeps `Stepped`'s fields |
| `Draft.rules.ts` | 101 | `step` (the one transition), with `told`, `redrawn`, `changedElsewhere` | `step` → `update` in `Draft/Draft.state.ts`; the file becomes `Draft/Draft.rules.ts` with the 12 helpers | `step` → `Draft.update` (5 tests import `step`) | rewrite (same code, new home) |
| `Draft.atoms.ts` | 658 | `draftOf`, `takeBackDismissals`, `askBeforeLeaving`. It also exports 13 plain functions. Over the registry it writes (`claimDraft`, `letAnothersDraftGo`, `takeUpGoneTabs`, `keepWaiting`, `forgetDraft`) and reads (`ownedByAnother`, `ownerOf`, `signedInAs`, `anotherThan`, `keptWaiting`, `unreadKept`). `removedHere` writes and answers a boolean, and `dismissalsKey` is pure. Plus the `Owner` type, and the storage keys at lines 164-188, 449 and 575-578 | `Draft/Draft.atoms.ts`; `dismissalsKey` → `Draft/Draft.rules.ts`; `Owner` → `Draft/values/Owner.value.ts`; reads → R3 | `takeBackDismissals` → `takeBackDismissalsOf`; the 5 writes become write atoms; `removedHere` splits (R3) | rewrite. The writes become atoms (callers: Imports, ReviewDraft, Notices, tests), and `KeptRows.test.ts` (1,362 lines) and `TabRows.test.ts` (1,013) exercise them |
| `internal/draftConfirm.ts` | 120 | `holdingBack`, `reached`, `confirming` | `Draft/DraftConfirm.rules.ts` | — | move |
| `internal/draftEvents.ts` | 223 | `transition`, the event table `step` reads | `Draft/DraftTransition.rules.ts` | — | move |
| `internal/draftHolds.ts` | 313 | 31 helpers over what a draft holds (`shown`, `linesShown`, `known` …), `Book`, `LineShown` | `Draft/DraftHolds.rules.ts` | — | move (11 src importers, 7 tests) |
| `internal/draftLines.ts` | 195 | `withSides`, `lined` | `Draft/DraftLines.rules.ts` | — | move |
| `internal/draftNaming.ts` | 116 | `naming`, `eachNamed`, `againstImport` … `OfRow` | `Draft/DraftNaming.rules.ts` | — | move |
| `internal/draftParts.ts` | 125 | `partsOf`, `withParts`, `dateOf` … | `Draft/DraftParts.rules.ts` | — | move |
| `internal/draftPictures.ts` | 220 | `letGo`, `closing`, `arriving` | `Draft/DraftPictures.rules.ts` | — | move |
| `internal/draftPresses.ts` | 234 | `deciding`, `picking`, `takingUpAll` | `Draft/DraftPresses.rules.ts` | — | move |
| `internal/draftSaves.ts` | 329 | `failing`, `withoutSentParts`, `answeringStray`, `answering` | `Draft/DraftSaves.rules.ts` | — | move |
| `internal/draftSends.ts` | 132 | `sending`, `landingUnknown`, `notLanded`, `outWith`, `withoutStray`, `waiting` | `Draft/DraftSends.rules.ts` | — | move |
| `internal/storedWaiting.ts` | 378 | 6 schemas making up the stored `Waiting` (`StoredSide`, `StoredLine`, `OlderClosed`, `OlderHeld`, `WaitingEntry`, `StoredWaiting`); `toWaiting`, `fileNameOf`, `toStored`, `waitingFromText`, `storedFromText`, `keptForm` | `Draft/values/StoredWaiting.value.ts` (one stored value with its member classes, as `ViewChange.value.ts` holds its members), `Draft/StoredWaiting.rules.ts` | — | split into 2 |
| `internal/leftOver.ts` | 473 | the person's decisions in words: `decisionWords`, `lineWords`, `lineGroups`, `takeBackWords`, `leftOverLines` …, `linesAtOnce`, 4 types | `Draft/LeftOver.rules.ts` (and it gains `acceptsWords`) | — | move |

### `Result/`

| Today | Lines | What it holds | After | Names after | Work |
| --- | --- | --- | --- | --- | --- |
| `ResultStep.screen.tsx` | 484 | the step; local `Changed`, `ChangedList`; the table's `columns` (a constant whose cells render JSX); 4 atoms (`chosenFilter`, `saveNotImported`, `viewAnswer`, `shownRows`) | `Result/ResultStep.screen.tsx`, `Result/ChangedList.component.tsx` (`ChangedList`, `ChangedListItem` ← `Changed`), `Result/ResultCell.component.tsx` (`ResultCellName`, `ResultCellStatus`, `ResultCellSku`, using `Text`), `Result/ResultColumns.data.ts` (R2), `Result/ResultStep.atoms.ts` | `shownRows` → `shownRowsOf` (`ResultRows.test.ts` imports it), `chosenFilter` → `chosenFilterOf`, `viewAnswer` → `viewAnswerOf` | split into 5 |

### `Items/`

`ItemsPage.screen.tsx` today: the page; 2 module-level `lazyScreen` menus; `TableMenus`, `QuickFilters`,
`SortHeader`, `SortHeaderEnd`, `EditHeader` and 14 cell components (`EditCell`, `NameCell`, `SkuCell`,
`UnitCostCell`, `QuantityCell`, `ReorderPointCell`, `ActiveCell`, `LotTrackedCell`, `TagsCell`, `FirstReceivedCell`,
`DiscontinuedCell`, `DimensionsCell`, `VendorsCell`, `AddedCell`); the column tables (`widths`, `labels`, `fitting`,
`catalogColumn`, `itemsCatalog`, `buildColumns`, `editorColumns`, `viewerColumns`, `withFilterValues`, `options`,
`flagOptions`, `range`, `skeletonColumns`); 7 atoms (`itemFacets`, `itemFacetValues`, `itemColumns`,
`quickFilterOptions`, `itemsCatalogAtom`, `firstFits`, `keptColumns`); and `itemsTableConfig`, an alias of
`itemsTable` kept for a test.

The `.component.tsx` files it becomes, with each one's exported names:

| File | Exports | From |
| --- | --- | --- |
| `Items/ItemsTable.component.tsx` | `ItemsTable` (the wide table or the phone cards, with paging; the branch at lines 797-822), `ItemsTableToolbar` (the `toolbar` block at 727-758, now a component), `ItemsTableFilters` (← `QuickFilters`), `ItemsTableMenus` (← `TableMenus`; the two lazy menus stay unexported module constants here, R1), `ItemsTableEmpty` (the "No items match" line at 717-726) | 1 + 2 lazy + 2 inline blocks |
| `Items/ItemCell.component.tsx` | `ItemCellName`, `ItemCellSku`, `ItemCellUnitCost`, `ItemCellQuantity`, `ItemCellReorderPoint`, `ItemCellActive`, `ItemCellLotTracked`, `ItemCellTags`, `ItemCellFirstReceived`, `ItemCellDiscontinued`, `ItemCellDimensions`, `ItemCellVendors`, `ItemCellAdded`, `ItemCellEdit`, `ItemCellHeader` (← `SortHeader`), `ItemCellHeaderEnd` (← `SortHeaderEnd`), `ItemCellEditHeader` (← `EditHeader`) | 17 |

The other files:
- `Items/ItemColumns.rules.ts` takes the column tables. `editorColumns` and `viewerColumns` stay module constants
  built at load (risk 5).
- `Items/ItemColumns.atoms.ts` takes the 7 atoms. It is a file of its own so that no import cycle forms (risk 6).
- `Items/ItemsPage.screen.tsx` keeps `ItemsPage` alone: it calls `useDataTable` and places `PageHeader`, the
  skeleton, the error and `ItemsTable`.

| Today | Lines | What it holds | After | Names after | Work |
| --- | --- | --- | --- | --- | --- |
| `ItemsPage.screen.tsx` | 825 | as above | the 5 files above | `itemColumns` → `itemColumnsOf`, `itemsCatalogAtom` → `columnCatalog`; `itemsTableConfig` is dropped (`ItemColumns.test.ts` reads `itemsTable` from its data file) | split into 5 |
| `Items.atoms.ts` | 136 | `itemsTable` (a `createDataTableConfig` constant, not an atom), `itemsQuestion`, `itemsPage` (query) | `Items/Items.atoms.ts` (`itemsQuestion`, `itemsPage`), `Items/ItemsTable.data.ts` (`itemsTable`, `tableOptions`, `searchedTable`) | — | split into 2 |
| `ItemEditor.screen.tsx` | 613 | a Dialog (`ItemEditor`); local `FromTheFile`; 6 atoms (`openEditors`, `savedItems` kept of member, `itemEditor`, `savesOut`, `saveOut`, `editItem` an optimistic write); `withEdit`, `putItem`, `changedMeanwhile`, `newerOf`, `editAgain`, `sendEdit`; type `ItemSave` | `Items/ItemEditor.component.tsx` (`ItemEditor`, `ItemEditorFromTheFile` ← `FromTheFile`), `Items/ItemEditor.atoms.ts` (the 6 atoms, with `editAgain`/`sendEdit` unexported), `Items/ItemEditor.rules.ts` (`withEdit`, `putItem`, `changedMeanwhile`, `newerOf`); `ItemSave` → R4 | `itemEditor` → `itemEditorOf`, `saveOut` → `saveOutOf`, `editItem` → `editItemOf` | split into 3 (the decision makes the dialog a component) |
| `ItemEditor.state.ts` | 120 | `EditorForm` (schema), `formOf`, `EditorState` (Closed/Open), `OpenEditor` | `Items/ItemEditor.state.ts` (`State` ← `EditorState`, new `Message` and `Intent`, `initial` = Closed, `update`, pulled out of `itemEditor`'s writable, `editAgain` and `editItem`'s optimistic write); `Items/values/EditorForm.value.ts` (with `formOf`, worked out) | `EditorState` → `State`; `OpenEditor` is dropped (`State.Open`) | rewrite (tested by `ItemEditor.test.ts`, 507 lines). Whether `EditorForm` becomes a `.form.ts` is the forms goal's, not this grammar's |
| `internal/itemText.ts` | 208 | `costText`, `costOf`, `countText`, `dimensionsText`, `vendorsText`, … | `Items/ItemText.rules.ts` | — | move |
| `internal/dataTable.adapter.ts` | 11 | `VendoredTable.pageCount` | `Items/DataTable.rules.ts` (the batch decision's name) | — | move |

### `Assistant/`

| Today | Lines | What it holds | After | Names after | Work |
| --- | --- | --- | --- | --- | --- |
| `TableAssistant.screen.tsx` | 709 | a Popover (`TableAssistant`), with no local components. It also has 12 atoms; `useTableView` (a plain dual function, not a React hook); `keptVisibility` (reads localStorage through `readConversation`); `askingFrom` and `stillAsked` (read the registry); `whoAnswered` and `suggestionsFor` (pure); `bringNewest` (a `querySelector` and `scrollIntoView`); types `AssistedTable`, `AssistantScreen`, `AskedFrom` | `Assistant/TableAssistant.component.tsx`, `Assistant/TableAssistant.atoms.ts` (12), `Assistant/TableView.rules.ts` (`tableView` ← `useTableView`), `Assistant/TableAssistant.rules.ts` (`whoAnswered`, `suggestionsFor`), `Assistant/TableAssistant.browser.ts` (`bringNewest`), `keptVisibility` → `Assistant/Conversation.browser.ts`; `askingFrom`/`stillAsked` → R3; types → R4 | `useTableView` → `tableView`; `assistantScreen` → `assistantScreenOf`, `assistantPresent` → `assistantPresentOf` (`assistantOf` keeps its name); private `assistantPending` → `assistantPendingOf`, `lastLine` → `lastLineOf` | split into 5 (and `Conversation.browser.ts` gains `keptVisibility`) |
| `Conversation.state.ts` | 193 | `Applied`, `Entry`, `Conversation` (schemas); `answererName`, `lastAnsweredByRules`, `conversationKey`, `emptyConversation`; `readConversation`, `writeConversation` (localStorage). Not a machine | `Assistant/values/Conversation.value.ts` (with its members `Applied` and `Entry`, and `emptyConversation`), `Assistant/Conversation.rules.ts`, `Assistant/Conversation.browser.ts` | — | split into 3. `readConversation`/`writeConversation` answer an Option or an Effect to fit the `browser` row. That is a small change, and the storage key (`assistant:${table}`, line 162) is kept |
| `internal/view.ts` | 375 | `Sort`, `ViewFilter`, `Patch` (schemas); `ViewState`, `Kept`; `describe`, `applyChange`, `revert`, `applyAll`, `revertAll`, `overtaken`, `takeBack` | `Assistant/values/Sort.value.ts`, `ViewFilter.value.ts`, `Patch.value.ts`, `Assistant/ViewPatch.rules.ts` | — | split into 4 |
| `internal/answeredBy.ts` | 32 | `answeredByLine` (no importer in code; `docs/kit.md:27,362` name it); re-exports `modelSentences`, `ModelTrouble` from the contract (the app's `web.main.tsx:14` reads `modelSentences`) | `Assistant/AnsweredBy.rules.ts` | the 2 re-exports are dropped; `web.main.tsx` imports `@inventory/catalog-contract/Answer/AiUnavailable.rejection` | move |

### `Notices/`

| Today | Lines | What it holds | After | Names after | Work |
| --- | --- | --- | --- | --- | --- |
| `KeptNotices.screen.tsx` | 55 | an Alert above every page | `Notices/KeptNotices.component.tsx` | — | move (the decision names it a component) |
| `Notices.atoms.ts` | 228 | `notices`, `dismissNotice` (writable); `leaveTakenUp`, `leaveRemoved` (functions that write the registry and storage); private `noticesAt` keyed; keys `notices:${tab}` (49, 110) | `Notices/Notices.atoms.ts` | `leaveTakenUp`/`leaveRemoved` become write atoms; `noticesAt` → `noticesOf` | rewrite (callers in `Draft.atoms.ts`; 3 tests) |
| `internal/notices.ts` | 120 | `Notice`, `NoticesKept` (schemas); `noticesText`, `noticesFromText`, `namedIn`, `noticeWords` | `Notices/values/Notice.value.ts` (with `NoticesKept`, worked out), `Notices/Notices.rules.ts` | — | split into 2, the decision's own example |

### `Activity/`

| Today | Lines | What it holds | After | Names after | Work |
| --- | --- | --- | --- | --- | --- |
| `ImportDecisions.screen.tsx` | 207 | `ImportDecisions` (a list); `importDecisionColumns` (columns with JSX cells), `importDecisionsCaption`; 4 atoms (`importDecisions` query, `importDecisionAnswer`, `importDecisionRows`, `importDecisionColumnsAtom`) | `Activity/ImportDecisions.component.tsx` (`ImportDecisions` + its cells as `ImportDecisionsCell…`), `Activity/ImportDecisions.data.ts` (columns, caption; R2), `Activity/ImportDecisions.atoms.ts` | `importDecisionColumnsAtom` → `decisionColumns` (the name without suffix is the data constant's) | split into 3 |
| `PastImports.screen.tsx` | 168 | `PastImportsList`; `pastImportColumns`, `pastImportColumnsShort`, `pastImportsCaption`; atoms `pastImportsAnswer`, `pastImportRows`, `pastImportColumnsAtom`, `pastImportColumnsShortAtom` | `Activity/PastImports.component.tsx` (`PastImports` ← `PastImportsList`, `PastImportsShort` ← UploadStep's local `PastImports`), `Activity/PastImports.data.ts`, `Activity/PastImports.atoms.ts` | `PastImportsList` → `PastImports`; `pastImportColumnsShortAtom` → `shortColumns`, `pastImportColumnsAtom` → `fullColumns` | split into 3 |

## 2. What the twelve decisions do not place (for Benjamin)

**R1. `lazyScreen` (`LazyScreen.atoms.ts`) and the five components it makes in screen files.**
- **The problem.** It is a function that builds a kept atom and returns a component, so no kind fits it. Its callers
  declare components at the top of a file that must declare only one: `ImportPage.screen.tsx:57-65` makes 3 and
  `ItemsPage.screen.tsx:68-77` makes 2. The app has 2 more callers.
- **(a) Recommended.** A `LazyScreen` component in `LazyScreen.component.tsx` takes `screen` and the screen's props.
  The fetch is a keyed atom `screenOf(effect)` in `LazyScreen.atoms.ts`, keyed by the module-level Effect. The 7 call
  sites change from `lazyScreen(e)` to `<LazyScreen screen={e} …/>`. Typing the passed props is the cost.
- **(b)** A component factory may be exported from a `.component.tsx`, and a component made by one counts as
  declared there.
- **(c)** `LazyScreen.runtime.ts`, the one other ending allowed to import `Atom`. This stretches "the atom runtime".

**R2. Column tables whose cells render JSX.**
- **The problem.** Several tables are constants that hold JSX cells: `ResultStep` `columns` (lines 59-100),
  `pastImportColumns`/`Short`, `importDecisionColumns`, and the Items `buildColumns` (whose cells are components
  already). The app reads two of them with their captions (`ActivityPage.screen.tsx:103-123`). A `.data.ts` cannot
  hold JSX, and a `.component.tsx` exports only components.
- **(a) Recommended.** Every cell becomes a named component in a `.component.tsx`. The table becomes a `.data.ts` that
  names those components and holds no JSX.
- **(b)** Allow `.data.tsx`.
- **(c)** Let a component file also export its columns.

**R3. Functions in an `.atoms.ts` that are neither an atom nor a write.**
- **The problem.** Several functions read the registry or build atoms, which the decisions leave unplaced:
  - Registry reads: `ownedByAnother`, `ownerOf`, `signedInAs`, `anotherThan`, `keptWaiting`, `unreadKept`
    (`Draft.atoms.ts`), and `askingFrom`, `stillAsked` (`TableAssistant.screen.tsx`).
  - `removedHere` (`Draft.atoms.ts:536`) writes and answers a boolean that its caller acts on.
  - Atom builders: `whileCurrent` (`ReviewDraft.atoms.ts:817`), `makeFormScope` (`CellForms.tsx:45`) and
    `lazyScreen`.
  - The naming decision turns registry *writes* into write atoms. It says nothing of these.
- **(a) Recommended.**
  - A read becomes a readable atom, keyed with `Of` where it takes an id (`ownedByAnotherOf(id)`), and callers use
    `registry.get(...)`.
  - `removedHere` splits into a read atom and a write atom.
  - An atom builder stays unexported in the `.atoms.ts` that uses it. This means `regionGivenOf` moves beside
    `whileCurrent`.
- **(b)** An `.atoms.ts` may also export functions that read the registry.
- **(c)** A read takes the values it needs instead of the registry and becomes `.rules.ts`. That is pure, and the
  caller reads first.

**R4. Types in an `.atoms.ts`.**
- **The problem.** Several exported types describe what an atom or a write takes or holds: `UploadStart`, whose
  `onEnd` is a callback, `UploadEnd`, `ColumnPick`, `OpenWorkbook` (holds a `File`), `ItemSave`, `ReviewLocal`,
  `ReviewInput`, `Owner`, `AssistedTable` (has setters), `AssistantScreen` and `AskedFrom`. "Atoms only" leaves no
  place for them.
- **(a) Recommended.** A type-only export is allowed, since it is erased, and a law can read value exports only. A
  shape that is stored or sent becomes a value (`ColumnPick`, `Owner`).
- **(b)** Every such type becomes a schema under `values/`. That cannot be done for the callbacks and setters.
- **(c)** Callers derive each type from the atom (`Parameters<…>`, `Atom.Type`).

**R5. Tagged enums that are not schemas: `ReadMessage` (`protocol.ts:116-143`) and `UploadEnd`
(`Upload.atoms.ts:175-186`).**
- **The problem.** These shapes would go to `values/`, but a value file is "one schema". `ReadMessage` crosses the
  worker by structured clone as plain fields (`ReaderWorker.test.ts`, `UploadOwner.test.ts`).
- **(a) Recommended.** Rewrite both as `S.TaggedUnion` in `values/`, `ReadMessage` in a step of its own with the
  worker tests.
- **(b)** A `values/` file may hold a `Data.taggedEnum`.
- **(c)** Keep each where its main user is. `ReadMessage` has two users: the worker and the upload.

**R6. What else a web `.state.ts` may export.**
- **The problem.** The decision names five exports: `State`, `Message`, `Intent`, `initial`, `update`. The other
  exports have no stated place:
  - `Draft.state.ts` has 16 part types, the `Keep` and `Said` enums, 3 schemas and 12 helpers.
  - `Upload.state.ts` has `progressOf`, `fileNameOf`, `isStoppable` and `isBusy`.
  - The domain's `.state.ts` files export cases, guards and helpers beside `State`.
- **(a) Recommended.** The five, plus State's own parts (types, enum constructors, `guards`/`cases`). Schemas go to
  `values/` and helpers to `<Stem>.rules.ts`.
- **(b)** The five plus any pure function over State, as the domain does.
- **(c)** The five only.

**R7. `update`'s answer.**
- **The problem.** Draft's `step` answers `Stepped` (`{ draft, effects }`). beep-effect's machine answers a tuple
  `readonly [State, ReadonlyArray<Intent>]` from `update`, and its `initial` is a function.
- **(a) Recommended.** Keep a record, renamed `{ state, intents }`. This stays a rename, as the decision told Benjamin.
- **(b)** The beep-effect tuple. Every transition file and the 1,883-line `Draft.state.test.ts` change shape.
- **(c)** Keep `{ draft, effects }`.

**R8. The keyed-atom mechanism.** The naming decision leaves this open for the goal to find out first. Counted here:
`perKey(` appears 50 times in this package (one is in a doc comment). `Atom.family` builds 8: `takeBackDismissals`,
`waitingAt`, `removeImport`, `itemEditor`, `saveOut`, `editItem`, `linesShownOf` and `noticesAt`. It is listed so the goal reads
`perKey`'s reason before the `Of` renames land.

**R9. The two test files the export map opens.**
- **The problem.** `./CsvCorpus` (`test/csvCorpus.ts`) and `./XlsxParityCases` (`test/xlsxParityCases.ts`) are read
  only by `apps/inventory/cli/src/commands/Parity/Record.command.ts:25-28`. That command finds the fixture folder
  beside the corpus file (`import.meta.resolve(...)` at line 39, `new URL("./fixtures/", corpus)` at 44). A pattern
  key per kind opens only `src/`.
- **(a) Recommended.** A `./test/*` key outside the kind patterns, as a named exception in `laws exports`.
- **(b)** Move both modules into `src/Reading/` as rules, and pass the fixture folder in.
- **(c)** Move the corpus to the CLI, which already reads the files.

**R10. Root files in a web package with module folders.**
- **The problem.** The decision says "every file falls into exactly one folder". `Catalog.data.ts` and
  `Catalog.runtime.ts` are package-wide, like the domain's root `Catalog.api.ts`. `LazyScreen`, `NewerVersion` and
  `Drawn.rules.ts` name no catalog concept.
- **(a) Recommended.** The root is allowed for package-wide files, as in the domain, and the package's list of module
  folders in `package.json` says so.
- **(b)** A folder for them (`Page/`).
- **(c)** Move `Drawn.rules.ts` to `@inventory/client`. `LazyScreen` and `NewerVersion` cannot move: the kit may not
  import the client's `ChunkNotLoaded` and `SayError`.

**R11. Two decisions name a home for `dom.adapter.ts` and `browser.ts`.**
- **The problem.** The batch decision renames `dom.adapter.ts` to `Dom.browser.ts`, in place. The foundation decision
  moves "the DOM helpers" to the new package. `query`, `data` and `refCallback` are doubled elsewhere, but `parameter`,
  `droppedFiles`, `inputInPicker` and `portalTarget` are used only here.
- **(a) Recommended.** All seven helpers go to the foundation package's `Dom.browser.ts`.
- **(b)** Only the doubled ones move, and the rest become catalog-web's root `Dom.browser.ts`.

**What I did not count as a problem**, because a decision covers it:
- `useTableView` is renamed `tableView` (rules), since it is not a hook.
- `Conversation.state.ts` becomes values, rules and browser.
- `ItemEditor.state.ts` and `Upload.state.ts` need their transitions pulled out. The machine decision says this is a
  change to tested code.
- The `Atom` suffixes are dropped.
- The dialog and popover become components.

## 3. Counts

| | Files |
| --- | --- |
| unchanged | 2 (`Catalog.data.ts`, `Catalog.runtime.ts`) |
| renamed only (stay at `src/`) | 2 (`NewerVersion`, `result` → `Drawn.rules`) |
| moved into a folder | 26 (the 10 draft rule files, 4 reader files, the worker, `route`, `SheetButton`, `SheetChooser`, `MatchStep`, `ImportReview.rules`, `WhyFlagged`, `leftOver`, `KeptNotices`, `itemText`, `dataTable.adapter`, `answeredBy`) |
| moved to another package (the foundation one) | 2 (`browser.ts`, `dom.adapter.ts`) |
| split | 18 (`ImportPage`, `format`, `UploadStep`, `protocol`, `ReviewStep`, `CellForms`, `cellDrafts`, `storedWaiting`, `notices`, `ResultStep`, `ItemsPage`, `Items.atoms`, `ItemEditor.screen`, `TableAssistant`, `Conversation.state`, `view`, `ImportDecisions`, `PastImports`) |
| rewritten | 9 (`Imports.atoms`, `Upload.atoms`, `Upload.state`, `ReviewDraft.atoms`, `Draft.state`, `Draft.rules`, `Draft.atoms`, `Notices.atoms`, `ItemEditor.state`), plus `LazyScreen.atoms` under R1 |
| deleted | 0 files. 7 re-exports and `itemsTableConfig` go |
| new files | about 61 (50 from the splits and 11 from the rewrites), so `src/` holds about 117 files after, in 11 folders plus the root |

The other counts:
- **Atoms that move out of non-atoms files: 55.** TableAssistant 12, ReviewStep 10, ItemsPage 7, ItemEditor 6,
  ImportPage 4, ImportDecisions 4, PastImports 4, ResultStep 4, UploadStep 2, CellForms 2 scoped atoms.
- **Local components that leave screens: 35.** ItemsPage 19, ReviewStep 8 (`AboveReview` included), UploadStep 4,
  ResultStep 2, ImportPage 1, ItemEditor 1. The 5 lazy components and 3 inline JSX blocks become components besides.
- **Exported names that change: about 53.**
  - 34 keyed atoms gain `Of`.
  - 5 machine names in Draft, 1 in Upload, 2 in ItemEditor.
  - `PastImportsList`, `useTableView`, `pastImportColumnsShortAtom` and `itemsTableConfig`.
  - 7 re-exports dropped.
  - 11 registry writes keep their names, but become write atoms, so their calls change.
- **Import lines in other packages that change: 34 specifiers on 32 lines, all in `apps/inventory`.**
  - `src/web`: 19. Workspace 7, Preload 6, ActivityPage 3, Api.runtime, App and web.main 1 each.
  - Tests: 10. `workspace.test` 4, `session.test` 4, `root.test` 1, `server/support/files` 1.
  - CLI `Parity/Record.command.ts`: 5.
- **Inside the package, 141 test import lines in 44 test files change.**

## 4. Risks to the person using the app

1. **The worker is loaded by URL.** `Upload.atoms.ts:253` has
   `new Worker(new URL("./internal/reader.worker.ts", import.meta.url), …)`. A path left behind breaks every upload in
   the build. `apps/inventory/vite.config.ts:190` names the same path for `optimizeDeps`. If that is missed, the first
   file on a cold dev server stops before it is saved, which is the bug that line's comment describes. Moving the spawn
   into `Reading/Reader.browser.ts`, beside `Reader.main.ts`, keeps the two together.
2. **Lazy chunks change names.** The sites are `ImportPage.screen.tsx:57-65`, `Upload.atoms.ts:171` (the Review
   prefetch), `spreadsheet/read.ts:243,276,290`, `spreadsheet/index.ts:31`, `Workspace.component.tsx:49-57` and
   `Preload.browser.ts:31-40`. The type-check catches a wrong path. After the deploy, a tab opened before it reads "A
   newer version is out" once, by design, as on any deploy.
3. **Storage keys are literal strings, not paths, and must be kept exactly when their builders move.** They are at
   `Draft.atoms.ts:164,173,187-188,449,575-578` (`import:${id}:waiting…`, `…:takenBack`, the escaping),
   `Notices.atoms.ts:49,110`, `Conversation.state.ts:162` (`assistant:${table}`), `ReviewDraft.atoms.ts:203` and
   `UploadStep.screen.tsx:360` (`upload`). A changed string loses people's kept decisions, notices and conversations
   on deploy.
4. **The identity string `Catalog.runtime.ts:54`** is `"@inventory/catalog-web/Catalog.runtime/CatalogClient"`. The
   file stays put, so nothing changes. If it ever takes an `$I` identity, the app's binding imports the tag, so only
   the string changes.
5. **Cell and column identity.** `ItemsPage.screen.tsx:311-313` and `:524-525`: the cells and the two column arrays
   are made once, at load. If a split builds them inside a component or an atom, they are new on every answer, and an
   open item editor closes when a save changes a category.
6. **Import cycles at load.** Cells → `ItemEditor` → `ItemEditor.atoms` → `Items.atoms`. If `itemColumnsOf` were put
   in `Items.atoms.ts`, a cell could be undefined when `editorColumns` is built, and the table would draw raw values;
   this is why `ItemColumns.atoms.ts` is its own file. The same care applies once `update` moves into `Draft.state.ts`
   and imports `DraftTransition.rules.ts`, which imports `Draft.state.ts`. That is safe while neither side uses the
   other at the top level.
7. **Atom options move with each atom.**
   - `assistantPresent`'s idle time of 0 (`TableAssistant.screen.tsx:199-214`). Without it, an answer lands on a
     screen that was left.
   - `keepAlive` on `drawings`, `assistantPending`, `assistantScreen` and `savesOut`.
   - `keptOfMember` on `openEditors` and `savedItems` (`ItemEditor.screen.tsx:150,160`).
   - `followRemoval`'s idle time (`Imports.atoms.ts:61-62`).
8. **The upload machine's side effects.** `Upload.atoms.ts:159-172` marks the running upload last on Preparing or
   Cancelling, and prefetches the Review chunk on Saving. As Intents, they must run in the same order. A missed one
   lets Cancel stop an import being prepared, or makes Review wait for its code.
9. **Writes that become atoms run synchronously, as before** (`Atom.fnSync`). The difference is `removedHere`'s
   boolean (`Draft.atoms.ts:536`): the caller acts on it, so the split under R3 has to keep that answer.
10. **Fast refresh gets better**: atoms leave the `.tsx` files. `ledgers/fast-refresh.json` lines 6-14 name 9 of
    these files by path.
11. **Law exceptions and ledgers that name moved paths.** These do not reach the person, but they block the check:
    - `Laws/Defaults.check.ts:123,214,219,224,229,234`
    - `Laws/Failures.check.ts:147`
    - `Laws/IdiomRules.check.ts:88`
    - `ledgers/promises.json:9-16`
    - `ledgers/waits.json:5-6`

    Each move must update them. A stale path fails a law or quietly drops an exception.
12. **The CLI parity command finds its fixtures beside `test/csvCorpus.ts`** (`Record.command.ts:39-44`). Moving that
    file breaks it (R9).

No route address is built from a file or module name (`ImportAddress` builds `?import=…&step=…` from literals). No
storage key is built from a path.

## 5. Order, one pull request a step, the app working after each

The registry's UI batch must land first: `web` holds `component`, `value`, `browser`, `hook` and `main` (decision 17,
one batch). Until then a file that leaves `internal/` fails `block-files`.

Through steps 1-12 every move re-points the hand-written export keys at the new paths, so the app's 34 import lines
change only once, in step 13. Each step updates the law exceptions and ledgers it moves.

1. **`Reading/`.**
   - The four reader files, `Reader.main.ts`, the protocol values and `Reader.browser.ts` (the spawn out of
     `Upload.atoms.ts`).
   - `vite.config.ts:190` and `ReaderWorker.test.ts:74` change with it.
   - Check: a CSV and an XLSX upload seen on screen, on a cold dev server and in a build.
   - `ReadMessage` follows R5, as part of this step or after it.
2. **`Draft/` moves.**
   - The ten rule files, `storedWaiting` (split), `leftOver`. No exported name changes.
3. **The draft machine's names.**
   - `State`, `Message`, `Intent`, `initial`, `update` (from `step`); the helpers to `Draft.rules.ts`; the 3 values.
   - Done by a rename across 18 src and 17 test files. `Stepped` follows R7.
   - The tests are the check.
4. **`Notices/`.**
   - The decision's own example. `leaveTakenUp`/`leaveRemoved` become write atoms.
   - Check: a notice seen after a tab takes up rows.
5. **`Import/` and `Activity/`.**
   - ImportPage split, route, the `format.tsx` split, the two lists with their columns (R2).
   - Check: the Activity page's two tabs and the Upload step's short list, seen on screen.
6. **`Upload/` moves.**
   - The UploadStep split, the sheet components, the atoms out of the screen.
7. **The upload machine.**
   - `Upload.state.ts` in the shape, transitions out of `Upload.atoms.ts`, `UploadEnd` as a value.
   - Tested code: `UploadMachine.test.ts`, `UploadOwner.test.ts`.
   - Check on screen: Cancel and Continue.
8. **`Review/`.**
   - The ReviewStep split (9 files), the `CellForms` split, the `cellDrafts` values, `WhyFlagged`, the `ReviewDraft`
     renames (`…Of`).
   - Check: a row decided, a line above the review, a cell form saved.
9. **`Result/`.**
   - The split and its columns.
   - Check: the download and the take-back.
10. **`Items/`.**
    - The ItemsPage split (5 files), the `Items.atoms` split, `itemText`, `DataTable.rules`.
    - Check: open the editor from a row, save a category change, see the dialog stay open; the phone cards.
11. **The item editor machine.**
    - `ItemEditor.state.ts` in the shape, the editor split, `EditorForm` as a value. Tested by `ItemEditor.test.ts`.
12. **`Assistant/` and the root.**
    - `TableAssistant` split, `Conversation` split, `view` split.
    - `LazyScreen` per R1, `NewerVersion`, `Drawn.rules`.
    - The remaining registry reads per R3, then the browser helpers to the foundation package once it exists (R11).
13. **The pattern keys.**
    - `package.json` opens one key per kind it opens to the app: `screen` (ImportPage, ItemsPage, ReviewStep and
      ResultStep for the prefetch, UploadStep for a test), `component` (KeptNotices, PastImports, ImportDecisions,
      LazyScreen), `atoms` (Imports, Draft, Upload, Activity, TableAssistant), `runtime` (Catalog), `rules`
      (ImportAddress, Spreadsheet, Csv, Xlsx), `data` (the Activity columns and captions) and `state` (Upload, for the
      app's `session.test.ts`). No `value`, `browser` or `main` file is read from outside.
    - The 34 app specifiers and the package's own test imports by key change in one command.
    - `./CsvCorpus` and `./XlsxParityCases` follow R9.

The `Of` renames of an atom file go in the step that moves that file, so no file is renamed twice.
