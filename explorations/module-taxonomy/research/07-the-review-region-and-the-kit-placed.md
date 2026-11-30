---
type: Research
title: "The review region and the kit placed under the UI grammar"
description: "Every source file of packages/review and every house file of the kit given a place under the UI grammar decided on 2026-11-29: seven module folders for the review region, what its two re-export files become, the kit's PageHeader and Skeletons, and the rulings and risks found."
from: explorations/module-taxonomy
---

# The review region and the kit placed under the UI grammar

> A dry run, made on 2026-11-29 by a reading agent at `a567efc6`, after the first twelve decisions on the UI packages
> and before the ten that answered what it found. Every placement below is a proposal from reading the files: no
> check, test or build was run and nothing was seen on screen. Where a decision of
> [the packet](../decisions/) or of [ideal-architecture](../../ideal-architecture/decisions/) made later that day
> says otherwise, the decision holds. "The earlier censuses" it names were working notes of the same day and are not
> in the repository. The goal it serves is [ui-grammar](../../../goals/ui-grammar/SPEC.md).

Read-only pass over the worktree `.claude/worktrees/ui-grammar` (branch `explore/ui-grammar`, head a567efc6 plus the
twelve untracked decisions). I opened every source file placed below. Some line counts and export lists come from `rg`
over the whole file, not from reading every line; that is said where it matters. Tests are only counted.

- `packages/review/src`: 45 source files, 12,505 lines (10 at the top, 35 under `internal/`). Tests: 13 test files
  and 3 fixtures under `test/` (plus one empty `.txt` fixture).
- `packages/foundation/ui-system/ui/src` house files: 20 `.ts/.tsx` at the root, 2 CSS files (`theme.css`,
  `utilities.css`) and 4 under `internal/`. Tests: 14 test files and 4 support files. The 113 vendored files under
  `src/components` and `src/hooks` are not placed (see section 2, R-3 and R-4).

Names used below. **Region** is the review region's module (one per package that gets module folders). The new
foundation package for shared browser code is written **`@inventory/browser`**, which was only the sketch's name.

---

## 0. Registry facts this placement rests on (read from `packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts`)

- `review` and `library` are in `outside`, so they already hold `schema`, `rules` and `errors`... except that `errors`
  is held by `["kernel","driver","tool","library"]` only: **review holds no `errors` kind** (R-9).
- `value` is "one value object, the file named for it, **with what is worked out of it**", folder `values`. So a
  value file may carry its helpers (as `packages/catalog/contract/src/Import/values/RowPlace.value.ts` does with
  `RowPlaceKind`, `placeOpen` and `isLeftOut`). The batch decision's summary, "one schema, exported under the file's
  stem", is stricter than the registry's sentence (R-6).
- `component` is held by review and library today; `hook` by review; `data` by review. After the batch, `value`,
  `browser`, `runtime` join review; `value`, `browser`, `hook`, `runtime`, `data` join library.
- `state` is held by `domain` and `web` only. The web-state decision covers "a web `.state.ts`" (R-10).
- `vocab` ("a vocabulary, as one registry value") is held by kernel and library, not by review (R-7).
- `patternKey(kind)` writes `./src/*.${kind}.ts`. A `.component.tsx` file needs a `.tsx` target, so the function
  needs a second form before a UI package can open `component`. This is a tooling detail, not a ruling.

---

## 1. File by file

Work words: **move** (path changes, nothing else); **rename** (exported names change too); **split into N**;
**rewrite** (tested logic changes, said what); **delete** (who imports it). "Atoms out" means atoms built in a
non-atoms file move to an `.atoms.ts`.

### 1a. `packages/review/src` (45 files)

| # | Path today | Lines | What it holds (read) | After (module / stem / kind) | Names after | Work |
|---|---|---|---|---|---|---|
| 1 | `Density.atoms.ts` | 37 | `Density` LiteralKit schema + `density` (`Atom.kvs`, key `"review-density"`) | `Grid/values/Density.value.ts`; `Grid/Density.atoms.ts` | unchanged | split into 2 |
| 2 | `Kept.atoms.ts` | 22 | `kept(options)`: a function that **builds** an `Atom.kvs` on `keptRuntime` (an atom constructor, not an atom) | `Kept/Kept.runtime.ts`, merged with #27 | `kept` unchanged | move (merge); R-2 |
| 3 | `ReviewDecision.schema.ts` | 418 | 8 schemas (`RowKey`, `ColumnKey`, `CellText`, `RowPlaceKind`, `RowPlace`, `ReviewDecision`, `DecisionFlags`, `ReviewDecisionFromFlags`) + 9 helpers (`open`, `kept`, `leftOut`, `putBack`, `isLeftOut`, `remembersKeep`, `isKept`, `toFlags`, `fromFlags`) | `Draft/values/RowKey.value.ts`, `ColumnKey.value.ts`, `CellText.value.ts`, `RowPlace.value.ts` (with `RowPlaceKind` and the 7 place helpers, as the contract's `RowPlace.value.ts`), `ReviewDecision.value.ts`, `DecisionFlags.value.ts` (with `toFlags`, `fromFlags`), `ReviewDecisionFromFlags.value.ts` | unchanged | split into 7 |
| 4 | `ReviewDraft.rules.ts` | 941 | **Re-export hub**: 41 names from `internal/draft/*` and `schema/totalCells`, plus its own rules: `count`, `appliedGroups`; the `RevertHow`/`ActionType`/`Action` schemas; `act`, `isGroupAct`, `partsOf`, `actsOf` with `Outcome`/`Written` types; `Primary` (`Data.taggedEnum`), `primary`, `heldLine`, `confirmLine`, `result`; `OtherAnswer` (`Data.taggedEnum`), `otherAnswers`; `rowName` | `Draft/Counts.rules.ts` (count, appliedGroups); `Draft/values/Action.value.ts` (Action, with ActionType and RevertHow); `Draft/Act.rules.ts` (act, isGroupAct, partsOf, actsOf, Outcome, Written); `Draft/Confirm.rules.ts` (Primary, primary, heldLine, confirmLine, result); `Draft/OtherAnswers.rules.ts`; `rowName` goes to `Draft/DraftWords.rules.ts`. The hub's 41 re-exports go. | unchanged | split into 5; the hub is deleted once its 13 outside and 16 in-package import lines are re-pointed |
| 5 | `ReviewRegion.atoms.ts` | 720 | `regionAtom(input)` (factory), `RegionScope`, `regionTableAtom(input)` (factory), `TableScope`; `preloadPhoneDrawer` (an `Effect.fn` that fetches a chunk) and its private error `PhoneDrawerChunkNotLoaded`; private schemas `RegionUi`, `FacetOption`, `Opened`; pure `facetsOf`, `defsOf`; the types `RegionInput`, `Recheck`, `RowActionFor`, `Facet`, `Nav`, `Region`, `RowActions`, `GroupActions`, `RegionTable`; re-exports `Wanted`, `Density`, `density` | `Region/ReviewRegion.atoms.ts` (region, RegionScope, plus the 7 default atoms from #6); `Region/RegionTable.atoms.ts` (regionTable, TableScope, with #13 merged in); `Region/ReviewRegion.rules.ts` (facetsOf, defsOf); `Region/values/RegionUi.value.ts`, `FacetOption.value.ts`, `Opened.value.ts`; `Region/PhoneDrawer.browser.ts` (preloadPhoneDrawer and its error) | `regionAtom` becomes `regionOf`, `regionTableAtom` becomes `regionTableOf` (R-2); the 3 re-exports go | split into 7 |
| 6 | `ReviewRegion.component.tsx` | 979 | `ReviewRegion` (exported) + 3 local components (`RegionWithTable`, `RegionWithGrid`, `RegionBody`); **7 atoms built at the top** (`noKeys`, `noRecheck`, `noRowAction`, `deciding`, `noActs`, `proposes`, `ownWords`); `onMac` read from `platform()` when the module loads | `Region/ReviewRegion.component.tsx`; the locals become `ReviewRegionWithTable`, `ReviewRegionWithGrid`, `ReviewRegionBody` (unexported, so no rule forces this, but it keeps dev-tools names under the stem) | `ReviewRegion` unchanged; takes the props type from #38 | move; 7 atoms out |
| 7 | `ReviewRegion.schema.ts` | 1597 | **Re-export hub** (28 names from `schema/vocabulary`, `activity`, `words`, `props`) + 33 exported schemas and 7 helpers (`appliedMark`, `fixSourceOrUnknown`, `proposedMark`, `firstCellName`, `completeCounts`, `notImported`, `ReviewColumn` object) and many private union members | **Region/values/**: `ProblemKind`, `ColumnCandidate`, `ColumnMatch`, `ReviewColumn` (R-8), `Why`, `Fix`, `Choice`, `Problem`, `ReviewRow`, `ImportChange`, `ReadyRow`, `HeldRow`, `ImportResult`. **Draft/values/**: `UndoStep`, `ReviewState`, `Step`, `Patch`, `ActPart`, `Act`, `GroupPatches`, `GroupRows`, `CellMark` (with appliedMark, fixSourceOrUnknown), `RowView` (with proposedMark, firstCellName), `Variant`, `FixGroup`, `Entry`, `QueueEntry`, `Counts` (with completeCounts, notImported), `SavedDecisions`, `DraftStep`, `ReviewDraft`. `RowDecision` (a type alias of `ReviewDecision`) is dropped. | unchanged except `RowDecision` | split into 31 value files; the hub is deleted once its 24 outside and 19 in-package import lines are re-pointed |
| 8 | `ReviewWords.data.ts` | 14 | `defaultReviewWords` (constant), `reviewWords(given)` (a function: `ReviewWords.make`) | `Region/ReviewWords.data.ts` (defaultReviewWords); `reviewWords` goes into `Region/values/ReviewWords.value.ts` as worked out of it | unchanged | move |
| 9 | `SavedProgress.hook.ts` | 227 | `useSavedProgress` (hook); `FileNotKept` (tagged error); `saveFile`, `loadFile`, `loadFileForResume`, `dropFile` (IndexedDB Effects); `progressOf` (keyed writable), `progressUnticked(scope)` (factory), private `progressAt` (family), `noProgress`, `fileNotKeptAt` (family); `progressWith` (pure) | `SavedProgress/SavedProgress.hook.ts` (useSavedProgress); `SavedProgress/SavedProgress.atoms.ts` (progressOf, untickedOf, private progressAt, noProgress, fileNotKeptOf); `SavedProgress/SavedFile.browser.ts` (the four IndexedDB calls and `FileNotKept`, R-9); `SavedProgress/SavedProgress.rules.ts` (progressWith) | `progressUnticked` becomes `untickedOf` | split into 4; 5 atoms out of a hook file |
| 10 | `SavedProgress.schema.ts` | 257 | `ProgressScope` (a plain **type**), `progressKey` (rule; makes `"progress:v1:..."`), 6 schemas (`StoredStep`, `StoredReview`, `StoredFile`, `ProgressStep`, `UntickedRows`, `SavedProgress`), `storedReview`, `restoredReview` | `SavedProgress/values/` ×7 (`ProgressScope` becomes an `S.Struct`, R-8); `SavedProgress/SavedProgress.rules.ts` (progressKey, storedReview, restoredReview, with progressWith from #9) | unchanged | split into 8 (`ProgressScope` written as a schema) |
| 11 | `internal/atomContext.adapter.ts` | 13 | `AtomContext.previous` (reads an atom's previous value); used by 3 atoms files in 2 modules | `Region/AtomContext.rules.ts` (hard to place, §2-H1) | unchanged | move |
| 12 | `internal/atoms/moves.ts` | 35 | `Stop`, `Wanted` (`Data.taggedEnum`), `isStopRow`; no atoms | `Region/Moves.rules.ts` (R-11) | unchanged | move |
| 13 | `internal/atoms/regionTable.ts` | 475 | `makeRegionTable`: builds about 10 atoms and the `RowActions`/`GroupActions` closures over the registry. A "pure-function" in the census, but it builds atoms. | merged into `Region/RegionTable.atoms.ts` as a private maker | `makeRegionTable` no longer exported | move (merge); about 10 atoms now sit in an atoms file; R-1 |
| 14 | `internal/browser.ts` | 89 | 12 calls: `fileDatabase`, `localStore`, `refusal`, `storedJson`, `query`, `viewport`, `closest`, `data`, `firstChild`, `platform`, `byId`, `refCallback`; private schema `StorageText` | **`@inventory/browser`**: `Dom.browser.ts` (query, closest, data, firstChild, byId, refCallback, viewport), `Storage.browser.ts` (localStore, storedJson, refusal, fileDatabase), `Platform.browser.ts` or into Dom (platform) | unchanged | delete; imported by 9 files in the package and 1 test |
| 15 | `internal/CountStart.schema.ts` | 43 | `CountStart`, `FacetStart` (2 schemas); identity `"internal/CountStart"` | `Draft/values/CountStart.value.ts`, `Draft/values/FacetStart.value.ts` | unchanged | split into 2 |
| 16 | `internal/draft/groups.ts` | 164 | rules: kindCount, visible, gathered, mixedOf, variantsOf, fixGroupOf, waitingGroups, variantsText, spellingOf; type `Gathered` | `Draft/Groups.rules.ts` | unchanged | move |
| 17 | `internal/draft/heldCsv.ts` | 34 | `heldCsv`: the CSV of left-out rows; **a lazily loaded chunk** (it carries `@beep/csv`) | `Draft/HeldCsv.rules.ts` | unchanged | move (risk §4-K2) |
| 18 | `internal/draft/lines.ts` | 232 | rules: entries, sections, queue, nextProblem, workList, nextKind, decisionsLeft, decided; private schema `WorkItem` (exported as a type) | `Draft/Lines.rules.ts`; `Draft/values/WorkItem.value.ts` | unchanged | split into 2 |
| 19 | `internal/draft/standing.ts` | 464 | rules: leaveOut, fixableBy, leftOutForKept, leftOutByPerson, viewRows; types Recheck, Fixable; private `Standing` LiteralKit | `Draft/Standing.rules.ts` (the private kit stays, R-6) | unchanged | move |
| 20 | `internal/draft/state.ts` | 58 | emptyState, proposing, saved, restored, toDraft, fromDraft | `Draft/DraftStart.rules.ts` (stem not `State`, so it does not read as the `.state` kind) | unchanged | move |
| 21 | `internal/draft/words.ts` | 263 | 16 sentence and word rules (importSummary, reasonOf, heldLines ...) | `Draft/DraftWords.rules.ts` (+ `rowName` from #4) | unchanged | move |
| 22 | `internal/facetColumn.ts` | 28 | `facetColumn` (pure; a column object for the faceted filter) | `Region/FacetColumn.rules.ts` | unchanged | move |
| 23 | `internal/GridBands.tsx` | 332 | 4 components: `DefaultValue`, `Detail`, `KindRow`, `GroupRow` | `Grid/GridBand.component.tsx` | `GridBandDefault`, `GridBandDetail`, `GridBandKind`, `GridBandGroup` | rename (4 names) |
| 24 | `internal/GridRow.tsx` | 806 | `Row` (memo) + local `Compare`; line 184 imports its own package by name (`import("@inventory/review/ReviewTypes").Choice`) | `Grid/GridRow.component.tsx`; local becomes `GridRowCompare` | `Row` becomes `GridRow` | rename (1 name); line 184 re-pointed |
| 25 | `internal/GridWidths.rules.ts` | 281 | width rules; imports `longValue` from `parts.tsx` (a rules file reading a component file) | `Grid/GridWidths.rules.ts`; `longValue` moves here from #28 | unchanged | move |
| 26 | `internal/identity.ts` | 11 | `$ReviewId`, imported by 22 files | stays `src/internal/identity.ts` until R-5 | unchanged | none (R-5) |
| 27 | `internal/keptStore.ts` | 66 | `keptRuntime = Atom.runtime(browserStore)`; `browserStore`, a `KeyValueStore` layer over `localStorage` | `Kept/Kept.runtime.ts` (with `kept`); the storage reads come from `@inventory/browser` | unchanged | move (merge) |
| 28 | `internal/parts.tsx` | 760 | 12 exported components (`Overlay`, `ColumnText`, `FixMark`, `ReasonTag`, `DecisionTag`, `CellValue`, `CutText`, `GroupChange`, `Reason`, `WhyBody`, `EditForm`, and the lazy `PhoneDrawer`); 3 locals (`OverlayBody`, `CutBody`, `EditBody`); the atom `regionLayout` and the `Layout` kit; 3 scoped atoms (`OverlayScope`, `CutScope`, `EditScope`); `codeFace` (pure), `longValue` (constant) | **Row/**: `Overlay.component.tsx` + `Overlay.atoms.ts`; `CellValue.component.tsx` + `CellValue.rules.ts` (codeFace); `CutText.component.tsx` + `CutText.atoms.ts`; `ColumnText.component.tsx`; `FixMark.component.tsx`; `ReasonTag.component.tsx`; `DecisionTag.component.tsx`; `GroupChange.component.tsx`; `Reason.component.tsx`; `Why.component.tsx` (WhyBody); `EditForm.component.tsx` + `EditForm.atoms.ts`. **Region/**: `RegionLayout.atoms.ts` (regionLayout), `values/Layout.value.ts`, and the lazy wrapper (R-12). `longValue` goes to #25. | names kept (each file is its own stem); a compound alternative is in §2-H3 | split into 16; 4 atoms out |
| 29 | `internal/PhoneDrawer.tsx` | 51 | `PhoneDrawer` + `export default` (the chunk `React.lazy` loads) | `Region/PhoneDrawer.component.tsx` | unchanged | move (risk §4-K1) |
| 30 | `internal/region/ActivityPanel.tsx` | 96 | `ActivityPanel` | `Region/ActivityPanel.component.tsx` | unchanged | move |
| 31 | `internal/region/ToolButton.tsx` | 50 | `ToolButton` | `Region/ToolButton.component.tsx` | unchanged | move |
| 32 | `internal/ReviewGrid.atoms.ts` | 568 | `gridAtom` (factory), `GridScope`, type `Grid` (atoms and 8 closures); `reasonColumn` (a constant `ReviewColumn`); `lineMatch` (pure); private schema | `Grid/ReviewGrid.atoms.ts` (gridOf, GridScope); `Grid/ReviewGrid.data.ts` (reasonColumn); `Grid/ReviewGrid.rules.ts` (lineMatch) | `gridAtom` becomes `gridOf` | split into 3 |
| 33 | `internal/ReviewGrid.tsx` | 346 | `ReviewGrid` + local `MatchSelect`; 6 re-exports | `Grid/ReviewGrid.component.tsx`; local becomes `ReviewGridMatchSelect`; the re-exports go | unchanged | move |
| 34 | `internal/ReviewQueue.tsx` | 831 | `ReviewQueue` + 6 locals (`WhySheet`, `Decision`, `GroupCard`, `RowCard`, `QueueBody` ...); `QueueScope` and `makeQueue` (builds about 6 atoms); private schemas `Place`, `Card` | `Queue/ReviewQueue.component.tsx` (locals renamed `ReviewQueue*`); `Queue/ReviewQueue.atoms.ts` (QueueScope); `Queue/values/Place.value.ts`, `Card.value.ts` | unchanged | split into 4; 1 scope and about 6 atoms out |
| 35 | `internal/ReviewText.rules.ts` | 41 | `ReviewText` (4 normalisers over private transformation schemas); identity `"internal/ReviewText"`; 10 importers across modules | `Draft/ReviewText.rules.ts` (§2-H2) | unchanged | move |
| 36 | `internal/schema/activity.ts` | 90 | 4 schemas: `ActivitySource`, `ActivityStep`, `Fact`, `Activity` | `Region/values/` ×4 | unchanged | split into 4 |
| 37 | `internal/schema/EditText.schema.ts` | 69 | `editText = { shape, decoded, codec }`: an object of three schemas | `Row/values/EditText.value.ts`, exporting `EditText` (the shape), with `decoded` and `codec` worked out of it | `editText` becomes `EditText` (+ statics) | rewrite (the export's form; 1 test file reads it) |
| 38 | `internal/schema/props.ts` | 173 | types only: `ReviewRegionProps` (holds atoms, functions, nodes), `CellEditor`, `RowAction`, `Total` | `ReviewRegionProps`, `CellEditor`, `RowAction` declared in `Region/ReviewRegion.component.tsx` (R-1); `Total` becomes `Region/values/Total.value.ts` (`{label, value}` is plain data) | unchanged | split into 2 |
| 39 | `internal/schema/totalCells.ts` | 88 | `TotalCells` (a declared schema with statics), `totalCells`, `originText` | `Draft/values/TotalCells.value.ts` | unchanged | move |
| 40 | `internal/schema/vocabulary.ts` | 267 | 20 LiteralKits (+ `ruleFixModes`) | each kit used by one shape goes into that shape's value file (13 of them: ProblemTone, ColumnMatchState, ColumnMatchSource, PatchKind, ActType, CellMarkState, EntryType, MarkAuthor, ChangeDecider, HeldBy, ChangeHow, ChangeSource, RowStatus); the shared ones get a file each in `Draft/values/` or `Region/values/` (ColumnSize, FixSource, MarkSource, Confidence, Decided, FilterId, RuleFixMode) | unchanged | split into 7 + 13 folded (R-7) |
| 41 | `internal/schema/words.ts` | 107 | `ReviewWords` (one schema) | `Region/values/ReviewWords.value.ts` | unchanged | move |
| 42 | `internal/sizing.ts` | 135 | planColumns, sameColumnPlan, priorityOf; type `SizedColumnInput`; 2 private schemas | `Grid/ColumnPlan.rules.ts`; `Grid/values/SizedColumn.value.ts` | unchanged | split into 2 |
| 43 | `internal/tanstackTable.adapter.ts` | 20 | `TanStackTable` (core, column: a shim over TanStack's table) | `Region/TanStackTable.rules.ts` (as the batch renames `dataTable.adapter.ts`) | unchanged | move |
| 44 | `internal/tanstackVirtual.adapter.ts` | 20 | `TanStackVirtual` (a shim over the virtualizer) | `Grid/TanStackVirtual.rules.ts` | unchanged | move |
| 45 | `internal/WorkList.tsx` | 189 | `WorkList` + locals `Strip`, `StripBody`; `StripScope` (scoped atom) | `Region/WorkList.component.tsx` (locals `WorkListStrip*`); `Region/WorkList.atoms.ts` | unchanged | split into 2; 1 scope out |

Tests: 13 test files and 3 fixtures. 14 import lines in them read `../src/...` paths (counted with the kit's) and 39
read the package's keys; all of them change.

### 1b. The kit's house files (`packages/foundation/ui-system/ui/src`, 24 source files + 2 CSS)

The kit stays flat (decision "review and the app get module folders; the client and the kit stay flat"). A value in a
flat package goes to `src/values/` (R-13).

| # | Path today | Lines | What it holds (read) | After | Names after | Work |
|---|---|---|---|---|---|---|
| K1 | `AgentRun.component.tsx` | 127 | `AgentRun`; interface `RunStep` (nobody imports it) | stays | unchanged | none (the type follows R-1) |
| K2 | `Code.component.tsx` | 16 | `Code` | stays | unchanged | none |
| K3 | `ContentWidth.atoms.ts` | 78 | 8 atoms (`windowWidth`, `sidebarExpanded`, `sidebarIsDrawer`, `sidebarTakes`, `contentWidth`, `contentBelow` family, `isNarrow`); constants `sidebarOpen`, `sidebarFolded`, `narrowBelow`; `sidebarWasOpen()` (reads `document.cookie`); a private cookie schema; 3 hooks `useContentBelow`, `useContentWidth`, `useIsNarrow`, **called by nothing** | `ContentWidth.atoms.ts` (the atoms); `ContentWidth.data.ts` (the widths); `SidebarCookie.browser.ts` (sidebarWasOpen and its schema) | `contentBelow` becomes `contentBelowOf` (keyed, 3 callers); 3 hooks deleted | split into 3; delete 3 hooks (0 callers) |
| K4 | `Dates.ts` | 53 | `when`, `whenShort`, `day` (formatting) | `Dates.rules.ts` (named by the batch decision) | unchanged | move |
| K5 | `Json.ts` | 28 | `stringify`, `stringifyResult`, `parse` | `Json.rules.ts` | unchanged | move (2 vendored files import it, R-3) |
| K6 | `ListTable.component.tsx` | 359 | `ListTable`, type `ListColumn`; `makeList` builds about 5 atoms; `ListScope` built in the component file | `ListTable.component.tsx`; `ListTable.atoms.ts` (ListScope, private maker) | unchanged | split into 2; 1 scope and about 5 atoms out |
| K7 | `NotSet.component.tsx` | 11 | `NotSet` | stays | unchanged | none |
| K8 | `PageHeader.component.tsx` | 54 | `LineSkeleton`, `PageHeader`, `Views` | `PageHeader.component.tsx`, which also takes `PageHeaderSkeleton` and `ViewsSkeleton` from K15 | `LineSkeleton` becomes `PageHeaderLineSkeleton`, `Views` becomes `PageHeaderViews`, `ViewsSkeleton` becomes `PageHeaderViewsSkeleton` | rename (3 names) |
| K9 | `PageRuntime.ts` | 26 | `installPageRuntime`, `pageRuntime` over a module-level `let page` | `@inventory/browser/Page.runtime.ts` (one copy, with the client's `PageRuntime.browser.ts`) | unchanged | delete; 2 lines outside, 1 vendored (`hooks/use-data-table.ts:37`), 1 in the kit (`SaveFile.ts`) |
| K10 | `ProposalSource.ts` | 118 | `ProposalSource` and `SourceWords` (schemas exported as types only), a private `Confidence` (it repeats review's `Confidence`), `ProposalAttribution` (class), table `known`, `unknownSource`; `sourceWordsFor`, `sourceAndConfidence`, `sourceLead` | `values/ProposalSource.value.ts`, `values/SourceWords.value.ts`, `values/ProposalAttribution.value.ts`; `ProposalSource.data.ts` (known, unknownSource); `ProposalSource.rules.ts` (the three functions) | unchanged | split into 5 |
| K11 | `ProposedValue.component.tsx` | 127 | `SourceMark`, `ProposedChip`, `ProposedValue`; re-exports the type `ProposalSource` | `ProposedValue.component.tsx` | `SourceMark` becomes `ProposedValueSource`, `ProposedChip` becomes `ProposedValueChip`; the type re-export goes | rename (2 names, 1 outside line) |
| K12 | `ReferenceLine.component.tsx` | 26 | `ReferenceLine` | stays | unchanged | none |
| K13 | `Route.atoms.ts` | 99 | atoms `address`, `location`; plain functions `navigate`, `leaveApp`, `linkTo` (history writes); constant `leavingApp`; module-level `followers` shared by the atom and `navigate`; `useLocation` hook, **called by nothing** | `Route.atoms.ts` (address, location); `Route.browser.ts` (navigate, leaveApp, linkTo, leavingApp, and the follower list the atom subscribes to) | unchanged; `useLocation` deleted | split into 2 (R-14); delete 1 hook (0 callers) |
| K14 | `SaveFile.ts` | 42 | `saveCsv` (a Blob link, run on the page runtime) | `SaveFile.browser.ts` (named by the batch) | unchanged | move |
| K15 | `Skeletons.component.tsx` | 351 | 7 exported skeletons (`PageHeaderSkeleton`, `TableSkeleton`, `TablePageSkeleton`, `ViewsSkeleton`, `ReviewSkeleton`, `UploadSkeleton`, `StepsSkeleton`) + locals `Bar`, `CardsSkeleton`, `GridSkeleton`; `someColumns` (function), type `SkeletonColumn`, private `Column` schema | `TableSkeleton.component.tsx` (`TableSkeleton`, `TableSkeletonPage`, `TableSkeletonGrid` exported for the review's skeleton); `TableSkeleton.rules.ts` (someColumns); `values/SkeletonColumn.value.ts`; the 2 header skeletons into K8; `ReviewSkeleton`, `UploadSkeleton`, `StepsSkeleton`: R-15 | `TablePageSkeleton` becomes `TableSkeletonPage`; the others per R-15 | split into 3 (+ R-15); delete the file; 6 import lines in 6 files |
| K16 | `ShellSlots.atoms.ts` | 14 | `barSlot` (atom) | stays | unchanged | none |
| K17 | `StatusPill.component.tsx` | 42 | `StatusPill`, type `Tone`, private `tones` table | stays | unchanged | none |
| K18 | `TableSearch.component.tsx` | 116 | `TableSearch`; `BoxScope` built in the component file | `TableSearch.component.tsx`; `BoxScope` goes to `TableSearch.atoms.ts` (K24) | unchanged | move the scope out (1) |
| K19 | `TextWidth.ts` | 89 | `textWidth` (a canvas context and `getComputedStyle`, cached) | `TextWidth.browser.ts` | unchanged | move |
| K20 | `Theme.tsx` | 107 | the `Theme` kit (exported as a type); atoms `theme`, `deviceDark`, `resolvedTheme`, `themeOnPage`; `localStorage` read and write under `"theme"`; `matchMedia`; `ThemeProvider`; `useTheme` (read by vendored `sonner.tsx:7`) | `values/Theme.value.ts`; `Theme.atoms.ts` (theme, resolvedTheme, themeOnPage, private deviceDark); `Theme.component.tsx` (ThemeProvider); `Theme.hook.ts` (useTheme); the storage reads through `@inventory/browser` | unchanged | split into 4; 4 atoms out (R-3 for sonner) |
| K21 | `internal/browser.ts` | 13 | `closest` (1 export; a copy of review's) | `@inventory/browser/Dom.browser.ts` | unchanged | delete; 1 importer (`internal/TableSearch.atoms.ts`) |
| K22 | `internal/FontFamily.codec.ts` | 21 | `fontFamilyWithDefault(fallback)`: a **function that returns a schema** | `values/FontFamily.value.ts` (named by the batch) | the export's name is open (§2-H5) | move |
| K23 | `internal/ListSearch.rules.ts` | 73 | `everyWord` | `ListSearch.rules.ts` | unchanged | move |
| K24 | `internal/TableSearch.atoms.ts` | 235 | `makeBox` (a function that builds about 6 atoms), type `Searched` | `TableSearch.atoms.ts` (exports `BoxScope` from K18; `makeBox` private) | `makeBox` no longer exported | move (merge) |
| CSS | `theme.css`, `utilities.css` | 305, 197 | tokens, utilities | stay, with their exact keys (CSS has no kind) | n/a | none |

Tests: 14 test files and 4 support files. `test/support/Storage.twin.ts` is published as `./StorageTwin` and read by
11 test files in 5 packages; it goes to `@inventory/browser` with the storage helpers.

### 1c. The house files inside the vendored folders (not placed)

Six files under `src/components` are wholly house-written, by their own headers: `sticky-table.tsx` ("Local addition,
built on `table.tsx`"), `data-table/data-table-records.tsx` (`RecordsTable`, moved to atoms),
`data-table/data-table-cards.tsx` ("Local addition"), `data-table/data-table-frame-skeleton.tsx` ("Local addition"),
`data-table/data-table-state.ts` (replaces nuqs: parsers and `localTableState`, an `Atom.family`), and
`data-grid/data-grid-state.ts` (`keepOne`, `afterEachCommit`, `drawnRefs` atoms). Another 54 vendored files carry a
"Local change" note. All are among the 113 the task leaves alone; R-4 asks whether the grammar should ever reach the
six.

---

## 2. Module folders, hard placements, and what goes to Benjamin

### 2a. Module folders for `packages/review` (listed in its `package.json`)

| Folder | Test sentence | Files (after) |
|---|---|---|
| `Region/` | one thing the person sees: the review region's frame, with its title bar, toolbar, work list, activity, confirm and phone drawer | ReviewRegion.component, ReviewRegion.atoms, RegionTable.atoms, RegionLayout.atoms, ReviewRegion.rules, PhoneDrawer.component, PhoneDrawer.browser, the lazy wrapper, ActivityPanel, ToolButton, WorkList (+atoms), FacetColumn.rules, TanStackTable.rules, AtomContext.rules, Moves.rules, ReviewWords.data, `values/` (about 23) |
| `Grid/` | one thing the person sees: the table of rows on a desk or a tablet | ReviewGrid (+atoms, rules, data), GridRow, GridBand, GridWidths.rules, ColumnPlan.rules, TanStackVirtual.rules, Density.atoms, `values/` (Density, SizedColumn) |
| `Queue/` | one thing the person sees: the phone's one-decision-at-a-time queue | ReviewQueue.component, ReviewQueue.atoms, `values/` (Place, Card) |
| `Row/` (new, not in the sketch) | one thing the person sees: one row's pieces (its value, its tags, its reason, its edit box), the same on the table and on the phone's card | Overlay, CellValue, CutText, ColumnText, FixMark, ReasonTag, DecisionTag, GroupChange, Reason, Why, EditForm (+3 atoms files), CellValue.rules, `values/EditText` |
| `Draft/` | one thing a reader looks for by name: the person's decisions and the rules over them (counts, acts, what the button says) | Counts, Act, Confirm, OtherAnswers, Groups, HeldCsv, Lines, Standing, DraftStart, DraftWords, ReviewText (all `.rules.ts`), `values/` (about 36) |
| `Kept/` | one thing a reader looks for by name: what this browser keeps for the review | Kept.runtime |
| `SavedProgress/` | one thing the person feels: a refresh loses nothing | SavedProgress.hook, .atoms, .rules, SavedFile.browser, `values/` (7) |

`Kept/` holds one file. Folding it into `SavedProgress/` (which already says "kept in this browser") makes six folders;
both are given in H4.

### 2b. Hard to place (alternatives; no ruling needed unless he wants one)

- **H1 `AtomContext.rules.ts`** (#11): a generic atom helper used by `Region` and `Grid`. Alternatives: `Region/`
  (chosen: 2 of its 3 users); `@inventory/browser` (it is shared UI code, but it is about atoms, not the browser).
- **H2 `ReviewText.rules.ts`** (#35): 10 importers in 4 modules. Alternatives: `Draft/` (chosen: the draft rules are
  its main reader); `Region/`.
- **H3 the 12 pieces of `parts.tsx`**: one file per piece keeps every name and makes 16 files. The other spelling is a
  flat compound in `Row/Cell.component.tsx` (`Cell`, `CellValue`, `CellCut`, `CellColumn`, `CellFixMark`) and
  `Row/RowTags.component.tsx` (`RowTags`, `RowTagsReason`, `RowTagsDecision`). That is about 8 files, but renames 6
  names across Grid and Queue. Chosen: one file per piece.
- **H4 `Row/` and `Kept/`**: `Row/` could be `Grid/` with `Queue` importing from it (Queue would then read the desk
  table's module for its cells). `Kept/` could fold into `SavedProgress/`.
- **H5 `FontFamily.value.ts`** (K22): its one export is a schema factory (`fontFamilyWithDefault(fallback)`), not a
  schema under the stem. Either name it `FontFamily` as a function, or make it a schema with the fallback as a
  default. A small rewrite, tested by `FontFamily.property.test.ts`.
- **H6 `WorkList`** (#45): it shows on a desk and a tablet beside the grid. `Region/` (chosen) or `Grid/`.
- **H7 the region's activity** (#30, #36): 5 files could be their own `Activity/` folder (the Activity drawer is one
  thing the person sees). Chosen: `Region/`, to keep to the sketch.

### 2c. Rulings for Benjamin (exact; each with options, recommendation first)

**R-1. Types that hold atoms, functions or React nodes have no kind.** `ReviewRegionProps`, `CellEditor` and
`RowAction` (#38); `RegionInput`, `Region`, `RegionTable`, `RowActions`, `GroupActions`, `Facet`, `Nav` (#5); `Grid`
(#32); `ListColumn` (K6), `RunStep` (K1), `Tone` (K17). None can be a schema. The atoms decision says an atoms file
exports "atoms and the writes to them, nothing else", and the compound decision says "components only".
(a) **Recommended:** type exports are allowed beside a kind's own exports (a law counts value exports only): a
component's props in its `.component.tsx`, a bundle's type in its `.atoms.ts`. This is what TypeScript erases, and
it moves nothing. (b) A new kind for types (`.types.ts`), which the batch decision avoided. (c) Wrap them as
`S.declare` values, which would be schemas in name only.

**R-2. Atom factories and bundles.** `regionAtom(input)`, `regionTableAtom(input)`, `gridAtom(input)`,
`progressUnticked(scope)`, `kept(options)` and `contentBelow(px)` build an atom from an argument. All but
`contentBelow` take no key and are not memoised. `Region`, `RegionTable`, `Grid`, the queue, the list and the search
box are each **one atom whose value is a struct of atoms plus closures over the registry** (`toggleGroupRow`,
`change`, `saveNotImported`, the `RowActions`). The naming decision says a write is always an atom and that the 13
functions taking a registry become write atoms; these closures are of the same family but sit inside a bundle.
(a) **Recommended:** a factory is a keyed atom and ends in `Of` (`regionOf`, `regionTableOf`, `gridOf`,
`untickedOf`, `contentBelowOf`); a bundle's closures stay as they are, counted with the 13 to convert "one at a time"
in a later step; `kept` lives in `Kept.runtime.ts` as the runtime's constructor. (b) Split every bundle into separate
exported atoms and write atoms now, which rewrites about 2,000 tested lines of `ReviewRegion.atoms.ts`,
`regionTable.ts` and `ReviewGrid.atoms.ts`. (c) Leave the factory names (`regionAtom`) with their suffix, against the
rule.

**R-3. Vendored files import house kit files by their hand-named keys.** `hooks/use-data-table.ts:36-38` reads
`@inventory/ui/Json`, `/PageRuntime` and `/Route`; `components/sonner.tsx:7` reads `/Theme` (`useTheme`);
`components/data-table/data-table-state.ts:28-29` reads `/Json` and `/Route`;
`components/data-table/data-table-records.tsx:20` reads `/ContentWidth`. Pattern keys, the Theme split and the move of
`PageRuntime` to `@inventory/browser` all change those paths, and the task says the vendored files are never touched.
(a) **Recommended:** the same command that rewrites every other import line also rewrites these 7 lines in 4 files,
each recorded as a "Local change" (54 vendored files already carry one; `data-table-state.ts` says "data-table-config.ts
and data-table-parsers.ts only change their import line"). (b) Keep 5 exact house keys (`./Json`, `./Route`,
`./Theme`, `./ContentWidth`, and `./PageRuntime` re-exporting `@inventory/browser`) beside the pattern keys, for the
vendored readers only. These are the hand-named keys the decision removes. (c) Leave `Json`, `Route`, `Theme`,
`ContentWidth` and `PageRuntime` unsplit and unmoved.

**R-4. Should the grammar reach the six wholly house-written files inside `src/components`** (§1c)? (a)
**Recommended:** no. They stay in the vendored folders under their kebab names and exact keys, as part of the 113;
`data-table-state.ts` and `data-grid-state.ts` build atoms outside an atoms file, so the atoms law exempts
`src/components` and `src/hooks` by path. (b) Move them out to the kit's flat root with kinds
(`RecordsTable.component.tsx`, `TableState.atoms.ts` ...): 6 files and their importers move, against "never touched".

**R-5. `internal/identity.ts`** (#26; the internal decision left it undecided). It is imported by 22 files; no kind
fits it. (a) **Recommended:** it stays `src/internal/identity.ts`, the one file `internal/` keeps in a UI package,
named in the law. (b) `src/Review.id.ts` under the `id` kind (`id` is "one branded id ... in values/" and is not
held by review). (c) `src/identity.ts` with no ending, named in the law.

**R-6. "One schema a file" against the registry's "with what is worked out of it".** `ReviewDecision.schema.ts` holds
8 schemas and 9 helpers; the contract's own `RowPlace.value.ts` keeps `RowPlaceKind` and the place helpers in one
file. Private helper schemas also sit inside rules, atoms and component files: `ReviewText.rules.ts` (4 transformation
schemas that *are* the rule), `standing.ts` (`Standing`), `sizing.ts` (2), `parts.tsx` (`Layout`), `ReviewQueue.tsx`
(`Place`, `Card`), `ReviewRegion.atoms.ts` (3), `browser.ts` (`StorageText`). (a) **Recommended:** an exported shape
gets its own `values/` file and carries the helpers and private parts worked out of it (as the domain does). An
unexported schema that is the mechanism of one rule (`ReviewText`'s decoders) stays in that rule's file; one that
models state (`RegionUi`, `Place`, `Card`) goes to `values/`. (b) Every schema, private ones too, gets a file: about 12
more files, and `ReviewText.rules.ts` is left with four one-line wrappers over imports.

**R-7. The review's 20 LiteralKits** (#40). One file each makes 21 files. (a) **Recommended:** a kit used by one
shape lives in that shape's value file (13 do: their only user today is `ReviewRegion.schema.ts`, and after the split
each lands with one shape); the 7 shared ones get a file each. (b) One value file per kit. (c) Keep them as one
`ReviewVocabulary.vocab.ts` under `vocab` (held by kernel and library, so review would join it).

**R-8. Types that should become schemas.** `ProgressScope` (#10) is a plain type that the storage key is built from;
`Total` (#38) is plain `{label, value}`; `ReviewColumn` (#7) is a schema of metadata intersected with a required
`display` function ("functions stay outside the schema"). (a) **Recommended:** `ProgressScope` and `Total` become
`S.Struct` values (no behaviour change; `progressKey`'s output is byte-for-byte the same and its property test stays).
`ReviewColumn` stays a value file whose schema is the metadata, with the `display` intersection as its type, by R-1.
(b) Leave all three as types, by R-1.

**R-9. Tagged errors in the review package.** `FileNotKept` (#9, exported, matched with `catchTag` by catalog-web's
`ReviewDraft.atoms.ts`) and `PhoneDrawerChunkNotLoaded` (#5, private). `errors` is not held by review. (a)
**Recommended:** an error lives in the file of the call that fails with it (`SavedFile.browser.ts`,
`PhoneDrawer.browser.ts`). The `browser` row says "calls that answer an Option or an Effect", and the error is part of
that Effect. (b) `errors` joins `review` (and `web`) in the batch: one `SavedProgress/SavedProgress.errors.ts`.

**R-10. Is the review draft a `.state.ts` machine?** `ReviewState` + `Action` + `act()` (and `emptyState`) are State,
Message, initial and update under other names, in `ReviewDraft.rules.ts`, used by catalog-web. The web-state decision
covers a web `.state.ts`; `state` is not held by review. (a) **Recommended:** not in this goal. They stay rules
(`Draft/Act.rules.ts`), noted for the machine goal, since renaming `act`/`Action` touches 13 outside import lines and
the parity tests. (b) `Draft/Draft.state.ts` with `State`, `Message`, `Intent`, `initial`, `update`, and `state`
joins `review`.

**R-11. `Data.taggedEnum` shapes.** `Stop`, `Wanted` (#12), `Primary`, `OtherAnswer` (#4) are tagged enums, not
schemas; schema-first asks every finite variant to be a tagged union. (a) **Recommended:** they stay in the rules file
that makes them (they are never decoded or stored) until each is touched; no value file. (b) Rewrite each as a schema
tagged union in `values/` now. The `Primary` and `Stop` matching is tested; it is a change to tested code.

**R-12. Where a lazy component's wrapper lives.** `parts.tsx:107` (`React.lazy(() => import("./PhoneDrawer.tsx"))`) is
read by `ReviewRegion.component.tsx`, `ActivityPanel.tsx` and `parts.tsx` itself; the chunk file must not export the
wrapper, or the chunk is no longer a chunk. Under "named `<Stem>` or starting with it", the wrapper's file needs its
own stem. (a) **Recommended:** `Region/PhoneDrawerLazy.component.tsx` exporting `PhoneDrawerLazy`, and
`PhoneDrawer.component.tsx` keeps its default export (the law accepts `default` beside the stem's name). (b)
`OverlayPhoneDrawer` exported from `Row/Overlay.component.tsx`, its main user. (c) A `lazy` kind.

**R-13. Values in a flat package.** The registry's `value` row has folder `values`; the kit is flat. (a)
**Recommended:** `src/values/<Name>.value.ts`, the one folder the kit gets, because the folder belongs to the kind
(4 files: Theme, SkeletonColumn, FontFamily, and ProposalSource's 3). (b) `src/<Name>.value.ts`, with the law's
`values/` clause waived for flat packages.

**R-14. `navigate`, `leaveApp`, `linkTo`** (K13) are writes that are not atoms; 15 call sites read `navigate`, among
them the vendored `data-table-state.ts`. The naming decision says a write is always an atom. (a) **Recommended:**
they are browser calls (history API), so `Route.browser.ts`, not writes to an atom; `Route.atoms.ts` subscribes to
the follower list the browser file keeps. (b) Make `navigate` a write atom (`navigateTo`) and call it through the
registry. 15 call sites change, and the vendored file cannot reach a registry.

**R-15. Where `ReviewSkeleton`, `UploadSkeleton` and `StepsSkeleton` go** (K15). Today they are statically imported by
the app's shell (`apps/inventory/src/web/Workspace.component.tsx:31`), by `ImportPage.screen.tsx:31` and by
`ReviewStep.screen.tsx:40`, as Suspense fallbacks while the screens' chunks load. The kit's file is "kept free of the
table and review code" for that reason. `UploadSkeleton` hard-codes "Import items" and ".csv or .xlsx".
(a) **Recommended:** each goes to its owner as a file of its own that imports only `@inventory/ui`:
`packages/review/src/Region/ReviewRegionSkeleton.component.tsx` (`ReviewRegionSkeleton`, built on the kit's newly
exported `TableSkeletonGrid`), and catalog-web's `Upload/UploadSkeleton.component.tsx` and
`Import/ImportStepsSkeleton.component.tsx`. A static import of one such file pulls that file alone, so the loading
page carries no review or upload code, but only while the file imports nothing from its own package. A law should
hold that (a `*Skeleton.component.tsx` imports only the kit). (b) They stay in the kit as
`ReviewSkeleton.component.tsx`, `UploadSkeleton.component.tsx` and `StepsSkeleton.component.tsx`. This has no risk to
the loading page, but slice words stay in the kit. (c) `ReviewSkeleton` goes into `ReviewRegion.component.tsx`
itself: refused, because the shell would then load the 979-line region and everything it imports before any screen.

**R-16. Two decisions name the page runtime differently.** The batch decision says the kit's `PageRuntime.ts` becomes
`Page.runtime.ts` in the kit; the shared-browser decision says the one page runtime lives in the new foundation
package. (a) **Recommended:** the foundation package holds `Page.runtime.ts` (the later and more specific decision),
and the kit keeps no copy. (b) The kit keeps `Page.runtime.ts` and re-exports it from the foundation package.

**R-17. The props `onState` and `onAct` of `ReviewRegion`** are `Atom.Writable`s that the caller builds and the region
writes, but they are named like callbacks. The atom-naming decision reads the exported names of an atoms file, not
props. (a) **Recommended:** keep the names. They are the component's API, and renaming touches catalog-web's
`ReviewStep` and the galleries. The region's own defaults (`noActs` ...) move to `Region/ReviewRegion.atoms.ts`. (b)
Rename them to `state` and `acts`, as atoms are named.

**R-18. Delete the 4 hooks nothing calls**: `useContentBelow`, `useContentWidth`, `useIsNarrow` (K3), `useLocation`
(K13). 0 callers in the repository; each says it is "for the screens that have not moved to reading the atom
themselves (goals/atoms)". (a) **Recommended:** delete them with the split. (b) Keep them as `ContentWidth.hook.ts` and
`Route.hook.ts`. `useTheme` stays (read by `sonner.tsx`).

---

## 3. Counts

Review (45 files): moved only 23 (two of them merge into another file: `Kept.atoms`, `keptStore`, `regionTable`
counted here); exported names renamed 2 (`GridRow.tsx`, `GridBands.tsx`); split 17; rewritten 1 (`EditText`,
the form of its export); deleted 1 (`internal/browser.ts`, 10 importers); unchanged 1 (`identity.ts`). The two hubs
(`ReviewRegion.schema.ts`, `ReviewDraft.rules.ts`) are counted as splits and end deleted.

Kit (24 source files): moved only 7 (K4, K5, K14, K19, K22, K23, K24); renamed 2 (K8, K11); split 7 (K3, K6, K10,
K13, K15, K20, and K18's scope out); deleted 2 (K9, K21 to `@inventory/browser`); unchanged 6 (K1, K2, K7, K12, K16,
K17).

New files: review goes from 45 to about 133 files (about 71 value files, of which about 13 fewer under R-7(a); about
62 others), so about 88 new. The kit goes from 24 to about 33, so about 9 new (and 3 to `@inventory/browser`, with the
storage twin).

Atoms that move out of non-atoms files: review 18 at the top level (7 in `ReviewRegion.component.tsx`, 4 in
`parts.tsx`, 1 each in `ReviewQueue.tsx` and `WorkList.tsx`, 5 in `SavedProgress.hook.ts`), plus about 20 built inside
factories in non-atoms files (`regionTable.ts` about 10, `ReviewQueue.tsx` about 6, `parts.tsx` scopes about 3). Kit:
6 at the top level (4 in `Theme.tsx`, `ListScope`, `BoxScope`), plus about 5 inside `makeList`.

Local components leaving screens: 0 (neither package has a screen). 12 exported components leave `parts.tsx` for their
own files; the locals of component files stay, renamed under their stem.

Exported names that change: review about 10 (`Row`, 4 `GridBands` names, `editText`, `regionAtom`,
`regionTableAtom`, `gridAtom`, `progressUnticked`; plus `RowDecision` and 9 re-exports dropped). Kit about 9
(`LineSkeleton`, `Views`, `ViewsSkeleton`, `TablePageSkeleton`, `ReviewSkeleton` under R-15, `SourceMark`,
`ProposedChip`, `contentBelow`, `makeBox` made private), plus 4 hooks deleted.

Import lines outside each package that change: review 61 (catalog-web 52, the app 9), of which the 37 lines from
`ReviewTypes` and `ReviewDraft` name about 100 distinct names and each splits into several lines, one per value or
rules file (estimate: 61 lines become about 150). The kit has 130 outside, 7 in vendored files (R-3) and 12 in its
own tests. There are 14 more `../src/...` lines in the two packages' own tests.

---

## 4. Risks to the person using the app

- **K1 The phone drawer's lazy chunk is named in two places.** `internal/parts.tsx:107`
  (`React.lazy(() => import("./PhoneDrawer.tsx"))`) and `ReviewRegion.atoms.ts:543`
  (`preloadPhoneDrawer(() => import("./internal/PhoneDrawer.tsx"))`). If they name different modules after the move,
  the phone fetches one chunk ahead and draws from another. The preload failure is only logged at Debug, so nobody
  would notice. The chunk file's `export default` (`PhoneDrawer.tsx:51`) must stay.
- **K2 The CSV writer is lazy on purpose.** `ReviewRegion.atoms.ts:621` imports `internal/draft/heldCsv.ts` when the
  person asks for the file; `ReviewDraft.rules.ts:67` re-exports it "for tests, and the bundler drops that". If any
  new file the page loads statically re-exports `HeldCsv.rules.ts`, the whole CSV reader joins the page's first load.
- **K3 Storage keys and names are literals and must be copied byte for byte:** `"review-density"`
  (`Density.atoms.ts:34`); `progressKey` building `"progress:v1:<org>:<member>:<screen>"`
  (`SavedProgress.schema.ts:44`); IndexedDB database `"saved-progress"` and store `"files"`
  (`SavedProgress.hook.ts:26-27`); `"theme"` (`Theme.tsx:35`, read before first paint by `public/theme-init.js`); the
  cookie `sidebar_state` (`ContentWidth.atoms.ts:28`); the event `"inventory:leaving-app"` (`Route.atoms.ts:69`). None
  is built from a path, so a move alone is safe; a "tidy" rename of any of them loses every person's kept progress,
  theme or sidebar.
- **K4 Identity strings that carry a path.** `$ReviewId.create("internal/CountStart")` (`CountStart.schema.ts:12`) and
  `create("internal/ReviewText")` (`ReviewText.rules.ts:14`) embed the old folder, and 13 files use
  `create("ReviewRegion")`/`"ReviewDraft"`. If the identifiers are rewritten to the new paths, schema identifiers change.
  Nothing stored or sent reads them (saved progress stores encoded data; `toJsonSchemaDocument` appears only in a
  test), but `test/ReviewDecision.property.test.ts:239` asserts `@beep/inventory/review/ReviewRegion/<Name>`.
  Recommendation: leave the strings as they are in the move steps.
- **K5 One page runtime.** `PageRuntime.ts:13` is a module-level `let page` set by `installPageRuntime` in
  `apps/inventory/src/web/web.main.tsx`. After the merge, every reader (`hooks/use-data-table.ts:37`, `SaveFile`,
  review's preload and CSV save) must resolve to the same module of `@inventory/browser`. A second copy (a stale
  re-export or a duplicated dependency) silently runs work on an empty runtime, without the page's loggers or defect
  reporter.
- **K6 The loading page.** The shell's static import of the skeletons (`Workspace.component.tsx:31`) is safe only while
  each skeleton's file imports nothing but the kit (R-15). One import of a sibling (`Upload.atoms.ts`, the region's
  atoms) pulls that code into the first load.
- **K7 Fast refresh.** Today `parts.tsx`, `Theme.tsx`, `ListTable.component.tsx` and `TableSearch.component.tsx` export
  or build non-components next to components, so an edit reloads the page. After the split each component file exports
  components (and types) only, which makes refresh work better. Atoms moved to `.atoms.ts` are module singletons as
  before. There is no behaviour change for the person.
- **K8 Tailwind's source walk.** `apps/inventory/src/build/ReachableSources.service.ts` follows imports through
  `exports`, pattern keys included, to choose which files' classes reach the stylesheet. The build stops on an
  unresolvable import (it does not drop styles silently), but the `.tsx` targets of `./*.component` need `patternKey`'s
  second form (§0).
- **K9 The theme on first paint.** If `Theme.atoms.ts` reads storage through `@inventory/browser`, it must keep writing
  the bare word (not JSON). `Theme.tsx:52` says why: `Atom.kvs` would write `"dark"` in quotes, the pre-paint script
  would not read it, and every stored choice would be lost.
- No worker and no route address is built from a file in either package.

---

## 5. Order (each step leaves the app working; one pull request each)

1. **`@inventory/browser`** (with the other lanes: the client and catalog-web hold copies too). Made with
   `bun run beep create-package`, holding `Dom.browser.ts`, `Storage.browser.ts`, `Page.runtime.ts` and the storage
   twin. The kit and review re-point their 2 `internal/browser.ts` copies and `PageRuntime.ts`; the app installs one
   runtime. Needs R-3 and R-16 first (the vendored `use-data-table.ts:37`).
2. **Kit, kinds only:** `Dates.rules`, `Json.rules`, `SaveFile.browser`, `TextWidth.browser`, `values/FontFamily`,
   `ListSearch.rules`, and `TableSearch.atoms` merged (BoxScope out of the component). `internal/` is gone. The exact
   keys still point at the new files, so no outside import line changes.
3. **Kit splits:** `Theme` into 4, `ContentWidth` into 3, `Route` into 2, `ListTable` atoms out, `ProposalSource` into 5;
   delete the 4 unused hooks (R-18). Look at the theme toggle, the sidebar fold and a phone width on screen.
4. **Kit components:** `PageHeader` and `ProposedValue` flat-compound renames; `Skeletons` split (R-15). Look at every
   loading state on screen (a slow network in the headless browser).
5. **Kit exports:** pattern keys; every import line rewritten by one command (130 outside, 7 vendored per R-3).
6. **Review `Kept/` and `SavedProgress/`:** `Kept.runtime`, the SavedProgress hook, atoms, browser, rules and values;
   `untickedOf`. Prove it with a refresh mid-review on a fresh database: the decisions and the file come back.
7. **Review `Draft/` values and rules:** split `ReviewDecision.schema.ts`, `CountStart`, `totalCells`, the
   vocabulary (R-7), `internal/draft/*`, and `ReviewDraft.rules.ts`'s own rules. The hub stays as a thin re-export
   for one more step, so the 13 outside lines do not move yet.
8. **Review `ReviewRegion.schema.ts` into values** (Region and Draft), the hub still re-exporting.
9. **Review `Row/`, `Grid/` and `Queue/`:** split `parts.tsx`, move the grid and queue files, the scopes out, the
   `GridRow`/`GridBand` renames, and the lazy wrapper (R-12, K1). Look at the desk table, a tablet width and the phone
   queue, including the drawer's first open.
10. **Review `Region/`:** the component's 7 default atoms out, `ReviewRegion.atoms.ts` split, `regionTable` merged,
    props per R-1, factories renamed per R-2. Look at the region on screen: an accept, an undo, "Next problem", and
    the CSV download (K2).
11. **Review exports:** pattern keys and `package.json`'s module folder list; the 61 outside import lines rewritten by
    command; the two hubs deleted.

Steps 2 to 5 and 6 to 11 are independent of each other after step 1. Steps 7 and 8 can swap.

Nothing needs Benjamin from this pass beyond the rulings above, which go to him through the orchestrator.
