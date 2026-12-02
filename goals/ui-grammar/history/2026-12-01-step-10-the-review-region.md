---
type: History
title: "Step 10, the review region: every file and where it went, and every ledger line that fell"
description: Where each file of packages/review went, how many importers each move rewrote, each review ledger line before and after, what was proven by breaking the code, what was not checked, and what differs from the plan.
from: goals/ui-grammar
---

# The review region, 2026-12-01

Step 10's status cell in [PLAN.md](../PLAN.md) is left to the orchestrator. This file records the parts of the step's
plan, on `ui-grammar/step-10-review`, cut at `edac23fb` (the head of step 9, pull request 551). Each builder adds the
parts it built.

## What was built

One commit for each part, in the plan's order (plan step 1 was the two questions, answered by dialog on 2026-12-01).

2. **The registry opens the review region's kinds.** `Kinds.schema.ts` adds the layer `review` (`opensFromTheReview`)
   to `exportedBy` of value, rules, component, data, atoms, hook and browser; runtime stays closed. The review's
   `package.json` gains the seven pattern keys beside its eight exact keys, which stay in the pattern-keys ledger until
   the part that moves their last reader. With the keys open, `laws imports` asks five test lines that read an opened
   file by a relative path to read it by name (`@inventory/review/Density.atoms`, `@inventory/review/ReviewRegion.atoms`
   and, until part 6 moves it, `@inventory/review/internal/ReviewText.rules`); `bun run imports:fix` wrote them. The
   pattern-keys law no longer tells a layer to wait for its step: the app, the one UI layer that opens nothing, is told
   so (`PatternKeys.check.ts`, `patternKeysCode.ts`). `docs/laws.md` and `docs/standards/imports.md` say the seven kinds.
3. **Kept/.** `Kept.atoms.ts` moved whole to `Kept/Kept.atoms.ts` (`kept`, name unchanged). `internal/keptStore.ts`
   split in two: `Kept/Kept.runtime.ts` (git sees the rename) keeps `keptRuntime` and the private store over
   `localStorage` (`browserStore`, `lookup`, `nothing`); `Kept/Kept.browser.ts` takes `storedJson` and `refusal`, now
   exported since the store calls it, with the private `StorageText` and its identity `$ReviewId.create("browser")`
   byte for byte (identifier `@beep/inventory/review/browser/StorageText`). The `./Kept` key went; its four readers
   (catalog-web's `Draft.atoms.ts` and `Notices/Notices.atoms.ts`, the review's `StoredKeys` and `KeptStore` tests) read
   `@inventory/review/Kept/Kept.atoms`, and `SavedProgress.test.ts` reads `storedJson` from
   `@inventory/review/Kept/Kept.browser`. `KeptStore.test.ts` is `test/Kept/KeptStore.test.ts`. `beep.modules` is
   `["Kept"]`. Lines fallen: pattern-keys `Kept.atoms.ts` 1; module-folders `Kept.atoms.ts` 1 and
   `test/KeptStore.test.ts` 1; block-files `internal/keptStore.ts` 1; atom-builds `internal/keptStore.ts` 1. Moved with
   its rename: test-bodies `test/Kept/KeptStore.test.ts` 2. Proven by breaking once: the bare-word reading left out of
   `storedJson`, 2 `SavedProgress` tests failed; the store writing a wrong value, 10 review tests failed.
4. **SavedProgress/.** `SavedProgress.schema.ts` and `SavedProgress.hook.ts` split into ten files; git sees neither as
   a rename (each kept less than half of its file), so the commit says where each piece went:
   - `values/StoredStep`, `StoredReview`, `StoredFile`, `ProgressStep`, `UntickedRows` and `SavedProgress`, each
     `.value.ts`, each with `$ReviewId.create("SavedProgress")` so every identifier is the one it had
     (`@beep/inventory/review/SavedProgress/<Name>`). `FileSize` stays private with `StoredFile`; the private `Count`
     goes with `SavedProgress`, its only reader (the plan put it with `UntickedRows`, which does not read it).
   - `SavedProgress.rules.ts`: `ProgressScope`, `progressKey` (and its private `escapePart`), `progressWith`, `NowIn`,
     `storedReview`, `restoredReview` (and the private `toStoredStep`, `fromStoredStep`).
   - `SavedFile.browser.ts`: `FileNotKept`, `saveFile`, `loadFile`, `loadFileForResume`, `dropFile`, with the private
     `openFiles`, `inFiles` and the names `saved-progress` and `files` byte for byte.
   - `SavedProgress.atoms.ts`: `progressOf`, `progressUnticked`, `fileNotKeptOf` (the private `fileNotKeptAt`, now
     exported for the hook), the private `progressAt`, `noProgress`, `registryOf` and the `Kept` codec. The two
     `Atom.family` calls are `perKey` from `@beep/browser/PerKey.runtime`: each keyed atom is held for the life of the
     page instead of weakly. A refusal said beside one file is no longer lost to a garbage collection; values and
     keys are the same.
   - `SavedProgress.hook.ts`: `useSavedProgress` and its private `useProgress`.

   Before the move, `StoredKeys.test.ts` gained a pin of the six identifiers, which passed on the old files and passes
   unchanged. The `./SavedProgress` and `./SavedProgressHook` keys went: 17 importer files rewritten (catalog-web src 9,
   catalog-web tests 2, the app's `workspace.test.ts`, review tests 5), and two relative lines inside the review
   (`ReviewRegion.atoms.ts`, `internal/schema/props.ts`). The tests moved to `test/SavedProgress/`. `beep.modules` is
   `["Kept", "SavedProgress"]`. Docs: `docs/kit.md`, `docs/standards/saved-progress.md`, `.claude/agents/frontend.md`.

   The refs law found a module of hooks only by an exact key (`hookModulesOf`), so with `./SavedProgressHook` gone it
   would no longer have read `useSavedProgress` as a hook. `isHookModule` now also matches a package's pattern key of
   hooks (`@inventory/review/*.hook`) by its start and its end; `RefCallbacks.test.ts` imports a hook through such a key.

   Lines fallen: pattern-keys 2 (`SavedProgress.hook.ts`, `SavedProgress.schema.ts`); module-folders 4 (the two files
   and `test/SavedProgress.test.ts`, `test/StoredKeys.test.ts`); block-files `SavedProgress.hook.ts` 7; atom-builds
   `SavedProgress.hook.ts` 5. Moved with their renames: test-asserts `SavedProgress.test.ts` 3 and `StoredKeys.test.ts`
   1, test-bodies 7 and 5. Proven by breaking once: an identity string changed, the new pin failed; the database named
   `saved-progres`, 1 failed; the refs law with the pattern match taken out, its new case failed; `fileNotKeptOf` made
   without `perKey`, the new test of it failed (one atom per key). Not caught by any test: the hook setting `notKept`
   false where the save fails (tried in the review, `RefusedStorage` and `UploadOwner` suites); unchanged code, left
   as it was.
5. **Draft values I.** `ReviewDecision.schema.ts` split into seven files under `Draft/values/`: `RowKey`, `ColumnKey`,
   `CellText`, `RowPlace` (with `RowPlaceKind`, the three private cases, `open`, `kept`, `leftOut`, `putBack`,
   `isLeftOut`, `remembersKeep`, `isKept`), `ReviewDecision`, `DecisionFlags` (with `toFlags`, `fromFlags` and the two
   conversions `flagsFromDecision` and `decisionFromFlags`, now exported since the codec calls them) and
   `ReviewDecisionFromFlags`, each with `$ReviewId.create("ReviewDecision")`. `internal/CountStart.schema.ts` is
   `CountStart.value.ts` (git rename) and `FacetStart.value.ts`, both with `create("internal/CountStart")`;
   `internal/schema/totalCells.ts` is `TotalCells.value.ts` (git rename, `TotalCells`, `totalCells`, `originText`);
   `internal/schema/history.ts` is `ReviewHistory.value.ts` (git rename, with `HistoryBinding`) and
   `HistoryStep.value.ts` (with `HistoryPress`). Before the move nothing pinned these identifiers;
   `StoredKeys.test.ts` now pins all eleven (`@beep/inventory/review/ReviewDecision/<Name>`,
   `@beep/inventory/review/internal/CountStart/<Name>`, `@beep/inventory/review/ReviewDraft/TotalCells`).

   The hubs hand none of them on: `ReviewDraft.rules.ts` lost `export { TotalCells, totalCells }` and
   `ReviewRegion.schema.ts` lost `HistoryStep`, `ReviewHistory`, `HistoryBinding` and `HistoryPress`, so their readers
   import the value files. The `./ReviewDecision` key went. 29 files rewritten: inside the review 16 source files and
   8 tests, catalog-web 3 source files (`ImportReview.rules.ts`, `internal/reviewHistoryAct.ts`, `LiveReview.atoms.ts`)
   and 3 tests, and the comment in catalog-contract's `RowPlace.value.ts` that names the review's rule. The three
   property tests moved to `test/Draft/`. `beep.modules` gains `Draft`.

   Lines: pattern-keys `ReviewDecision.schema.ts` 1 falls; module-folders `ReviewDecision.schema.ts` and the three
   tests fall (4); block-files `internal/CountStart.schema.ts`, `internal/schema/history.ts`,
   `internal/schema/totalCells.ts` fall (3). Carried: unchecked `ReviewDecision.schema.ts` 1 is
   `Draft/values/ReviewDecisionFromFlags.value.ts` `{ "places": 1, "from": ["packages/review/src/ReviewDecision.schema.ts"] }`
   (the encode's `DecisionFlags.make(..., { disableChecks: true })`, unchanged). Moved with its rename: the defaults
   baseline's `internal/schema/totalCells.ts` `[1, 0, 0, 0]` is `Draft/values/TotalCells.value.ts` (by hand, not
   `laws defaults --write`, which would also lower three lines of main's); test-asserts `ReviewDecision.property` 6
   and `TotalCells.property` 5. Proven by breaking once: an identity string changed in `RowPlace` and in `FacetStart`,
   each pin failed; `flagsFromDecision` forgetting a keep made before a leave-out, 6 failed; `totalCells` completing a
   missing column with `x`, 2 failed.
6. **The Draft rules.** `ReviewDraft.rules.ts`, the hub, is gone. Its own code split five ways: `Draft/Act.rules.ts`
   (the machine: `ReviewState`'s steps, `act`, `Outcome` with `writtenOf`, `labelOf`, `changedOf`, `focusOf`,
   `isGroupAct`, `partsOf`, `actsOf`), `Draft/Counts.rules.ts` (`count`, `appliedGroups`), `Draft/Confirm.rules.ts`
   (`Primary`, `primary`, `heldLine`, `confirmLine`, `result`, the private `tabTally`), `Draft/Answers.rules.ts`
   (`RowAnswer`, `answerOf`, `OtherAnswer`, `otherAnswers`) and `Draft/values/Action.value.ts` (`Action` with
   `ActionType`, `RevertHow` and the private field schemas). Each `Data.TaggedEnum` sits in the rules file that makes
   and reads it (decision of 2026-12-01, by dialog). `Act.rules.ts` and `Action.value.ts` keep
   `$ReviewId.create("ReviewDraft")`; the other three name no schema and hold no identity. The hub's 41 hand-ons went:
   every reader imports the file that holds the name. Git sees the hub as deleted, not renamed (no part kept half).
   The private `plural`, read by `act`'s toasts and by `primary` and `heldLine`, is exported from
   `DraftWords.rules.ts`, unchanged.

   Moved by git (renames): `internal/draft/state.ts` is `Draft/DraftStart.rules.ts`, `groups.ts` is
   `Draft/Groups.rules.ts`, `heldCsv.ts` is `Draft/HeldCsv.rules.ts`, `lines.ts` is `Draft/Lines.rules.ts` (its
   `WorkItem`, exported as a type only, is now the schema `Draft/values/WorkItem.value.ts` with its identity unchanged),
   `standing.ts` is `Draft/Standing.rules.ts` (its literal `leftOutByPerson`, refused in a rules file, is
   `Draft/Standing.data.ts`), `words.ts` is `Draft/DraftWords.rules.ts` (`valueWords` is `valueText`, `whyWords` is
   `whyWordCount`; `rowName` joins it) and `internal/ReviewText.rules.ts` is `Draft/ReviewText.rules.ts`. The region's
   one dynamic import is `import("./Draft/HeldCsv.rules.ts")`; no source file imports it statically. The `./ReviewDraft`
   key went. 31 files rewritten: inside the review 13 source files and 7 tests (with `fixtures/fabrication.ts`),
   catalog-web 3 source files and 6 tests, the app's two gallery screens. `DraftFormat`, `HeldFile` and `Review` tests
   moved to `test/Draft/`. `docs/laws.md` and `.claude/agents/domain.md` name `Draft/Act.rules.ts`.

   Lines fallen: pattern-keys `ReviewDraft.rules.ts` 1; module-folders `ReviewDraft.rules.ts` and the three tests (4);
   block-files `ReviewDraft.rules.ts` 2, `internal/ReviewText.rules.ts` 1 and the six `internal/draft/` files (9 in
   all); words `internal/draft/words.ts` 3. Carried: unchecked `ReviewDraft.rules.ts` 1 is `Draft/Act.rules.ts`
   `{ "places": 1, "from": ["packages/review/src/ReviewDraft.rules.ts"] }` (`partsOf`'s `disableChecks`); the defaults
   baseline's hub line `[1, 0, 0, 0]` is `Draft/Counts.rules.ts` `{ "held": [1, 0, 0, 0], "from": [the hub] }`
   (`appliedGroups`' `O.match` on a group), and its four `internal/draft/` lines follow their renames, by hand.
   `Draft/DraftWords.rules.ts` kept main's 5 for `internal/draft/words.ts`, which already counted 4 on main; the
   review's fix-up lowered it to 4 (see "After the review"). Moved
   with their renames: test-asserts `DraftFormat` 3 and `Review` 36. Proven by breaking once: the dynamic import
   pointed at a missing file, the type-check failed; `plural` always plural, 4 review tests and 3 of catalog-web's
   `reviewHonesty`/`reviewParity` failed. Not caught by any test, unchanged code moved as it was: `appliedGroups`
   keying an ungrouped fix by its column alone, and `answerOf` never offering the weak guess (review, `reviewHonesty`
   and `reviewParity` all pass).

   The app's `ReachableSources` test "stops on a specifier the package does not export" walked `JobsReview.screen.tsx`
   with `@inventory/review` pointed at the kit, whose `./*.rules` key now takes the screen's first review import
   (`Draft/DraftStart.rules`) and misses the file; it points at `@beep/csv`, a package of exact keys, and passes (it
   failed with the kit, as check:changed showed).

   Differs from the plan: the decision file for "a `Data.TaggedEnum` sits in its rules file" was to wait in the
   scratchpad's `decisions-step10`, which was missing while this part was built, so this commit (`02b8601f`) applies
   the decision without its file. The file was copied, byte for byte, into `explorations/module-taxonomy/decisions/`
   with part 7 (`6e235e33`). The commits were not rewritten.
7. **Region and Draft values II.** `ReviewRegion.schema.ts`, the hub, is gone, and so are `internal/schema/vocabulary.ts`,
   `activity.ts`, `words.ts` and `props.ts`. Every shape is a file of its own, each with the identity it had
   (`$ReviewId.create("ReviewRegion")`, `"parts"` for `Layout` and `ListMode`):
   - `Region/values/`: `ProblemKind` (with `ProblemTone`), `ColumnCandidate`, `ColumnMatch` (with `ColumnMatchState`,
     `ColumnMatchSource` and the private `MatchedColumn`, `UnmatchedColumn`), `ReviewColumn` (the private `ColumnData`),
     `Why`, `Fix`, `Choice`, `ProblemAnswer` (with `AnswerKind`), `Problem` (the private `noAnswer`), `RowStanding`
     (with `RowStandingKind`), `ReviewRow` (the private `openStanding`), `ImportChange` (with `ChangeSource`,
     `ChangeDecider`, `ChangeHow`), `ReadyRow`, `HeldRow` (with `HeldBy`), `ImportResult`, `Cells`; from the vocabulary
     `ColumnSize`, `FixSource`, `Confidence`, `FilterId`, `RuleFixMode` (with `ruleFixModes`), `Layout`, `ListMode`;
     from `activity.ts` `ActivityStep` (with `ActivitySource`), `Fact`, `Activity`; `words.ts` is `ReviewWords.value.ts`
     (git sees the rename).
   - `Draft/values/`: `UndoStep`, `ReviewState`, `Step`, `Patch` (with `PatchKind`), `ActPart`, `Act` (with `ActType`
     and its private helpers), `GroupPatches`, `GroupRows`, `AppliedHow` (with `AppliedHowKind`, `appliedFix`),
     `CellMark` (with `CellMarkState`, the private `ProposedMark`, `AppliedMark`, and `appliedMark`, `typedMark`,
     `isTypedMark`, `markSourceOf`, `proposalMark`, `fixSourceOrUnknown`), `RowView` (with `RowStatus`, `proposedMark`,
     `firstCellName`, `openProblem`, `decidedOf`, `leftOutReasonOf`, `rivalOf`, `countedCannot`), `Variant`,
     `GroupHeading` (with `GroupHeadingKind`), `FixGroup` (with `headingValue`), `Entry` (with `EntryType` and its four
     private cases), `QueueEntry`, `Counts` (with `completeCounts`, `notImported`), `SavedDecisions`, `DraftStep`,
     `ReviewDraft`, `Count`; from the vocabulary `MarkSource` and `Decided`.
   - `ReviewWords.data.ts` is `Region/ReviewWords.data.ts` (git rename) with `defaultReviewWords` alone: `reviewWords`,
     a function named `...Words`, went; its reader in `ReviewRegion.atoms.ts` and catalog-web's `reviewHonesty` test
     call `ReviewWords.make`.
   - `props.ts`: `ReviewRegionProps` is in `ReviewRegion.component.tsx` (still at the root until part 11), and `Total`,
     `CellEditor`, `RowAction`, `LoadState`, `RegionMode`, `WhyActions` are in `Region/ReviewRegion.rules.ts`.

   Changed from the hub to say what it is: `Count` and `Cells`, private in the hub and read by several shapes, are
   exported with their written-out `Encoded`; `RuleFixMode`, private, is exported (`laws block-files`: a value file
   exports its stem); `RowDecision`, an alias of `ReviewDecision`, went and its three readers name `ReviewDecision`;
   `QueueEntry` takes its two cases as `Entry.cases.group` and `Entry.cases.row` instead of the private schemas (the JSON
   Schema document of both is the same, compared before the move). `RowView`'s encoded side names `Problem.Encoded`
   where the hub had a private alias.

   Before the move `StoredKeys.test.ts` gained a pin of the 58 identifiers (the hub's 31 exported shapes, the
   vocabulary's 22 kits, the activity's four and `ReviewWords`, and `Layout`, `ListMode` under `parts`), which passed
   on the old files and passes unchanged; and one of `QueueEntry`'s two cases. The keys `./ReviewTypes` and
   `./ReviewWords` went; `beep.modules` gains `Region`. 69 files rewritten: inside the review 27 source files and 9
   tests and fixtures, catalog-web 7 source files and 8 tests, the app's two gallery screens, and the cli's
   `rootSources.ts`, `Words.test.ts`, `turbo.json` (the event-props test reads the component's file now) and two
   comments; `docs/ui.md`, `docs/architecture.md`, `docs/review-table.md`.

   Lines fallen: pattern-keys 2 (`ReviewRegion.schema.ts`, `ReviewWords.data.ts`); module-folders 2 (the same);
   block-files 4 (`internal/schema/activity.ts`, `props.ts`, `vocabulary.ts`, `words.ts`); words 1
   (`ReviewWords.data.ts`); props-types `ReviewRegion.component.tsx` 1 (its props type is in its file now). Carried:
   event-props `internal/schema/props.ts` 2 is `ReviewRegion.component.tsx` `{ "places": 2, "from": [props.ts] }`
   (`onState`, `onAct`, renamed in part 12); the defaults baseline's hub line `[3, 0, 0, 0]` is three lines of
   `{ "held": [1, 0, 0, 0], "from": [the hub] }`: `Draft/values/CellMark.value.ts` (`fixSourceOrUnknown`'s `O.match`),
   `Region/values/Problem.value.ts` (the ask's "Choose") and `Region/values/ReviewRow.value.ts` (a row's name); the
   opaque-structs exception of the hub, 11 per-press structs, is seven entries with the same reason
   (`ShapeRules.check.ts`): `CellMark` 2, `Counts` 1, `Entry` 4, `FixGroup` 1, `ReviewState` 1, `UndoStep` 1,
   `Variant` 1. The decision "an in-memory union sits in the rules file that reads it" is copied into
   `explorations/module-taxonomy/decisions/` with this part.

   Proven by breaking once: an identity string changed in `Entry.value.ts`, the new pin failed; `QueueEntry` built from
   the group case twice, `StoredKeys.test.ts` failed to load (no test ran); before the new pin, the review suite ran
   175 of its 291 tests (files that failed to load are not counted in that line, which is all I read) and catalog-web's
   608 passed, so only the pin names the fault.
8. **Row/ and the drawer.** `internal/parts.tsx` split into 18 files; git sees none as its rename (no part kept half):
   - `Row/`: `Overlay.component.tsx` (`Overlay`, `OverlayProps`, the private `OverlayBody`) with `Overlay.atoms.ts`
     (`OverlayScope`); `CutText.component.tsx` (`CutText`, `CutTextProps`, the private `CutBody`) with
     `CutText.atoms.ts` (`CutScope`); `EditForm.component.tsx` (`EditForm`, `EditFormProps`, the private `EditBody`)
     with `EditForm.atoms.ts` (`EditScope`); `CellValue.component.tsx` (with the two `CellMark` guards),
     `CellValue.rules.ts` (`codeFace`), `CellValue.data.ts` (`longValue`); `ColumnText`, `FixMark` (with the private
     `markSource`), `ReasonTag`, `DecisionTag`, `GroupChange`, `Reason`, `WhyBody`, each `.component.tsx` with its
     `<Component>Props`, written out of the inline type it had.
   - `Region/RegionLayout.atoms.ts`: `regionLayout`, with the private `narrowUnder` and `mediumUnder`, a leaf.
   - `Region/PhoneDrawerLazy.component.tsx`: `PhoneDrawerLazy` (was `PhoneDrawer`, the `React.lazy` constant), whose
     import names `./PhoneDrawer.component.tsx`; its three readers (`Overlay`, `ActivityPanel`, the region) draw
     `PhoneDrawerLazy`.
   - `internal/PhoneDrawer.tsx` is `Region/PhoneDrawer.component.tsx` (git rename), with `PhoneDrawerProps` and its
     default export; the region's preload in `ReviewRegion.atoms.ts` imports `./Region/PhoneDrawer.component.tsx`,
     the same module, in this commit.
   - `internal/schema/EditText.schema.ts` is `Row/values/EditText.value.ts` (git rename): the object `editText` is
     `EditText` (`{ shape, decoded, codec }`, the private class renamed `EditTextShape`, its identity `EditText` as
     written), and `readEdit` with its private `decodeEdit` joined it, since `EditScope` and `EditBody` both call it.
     `test/EditText.test.ts` is `test/Row/EditText.test.ts`.

   12 files rewritten (inside the review 10 source files, `ReviewRegion.atoms.test.ts` and the moved test).
   `beep.modules` gains `Row`.

   Lines fallen: block-files 3 (`internal/parts.tsx`, `internal/PhoneDrawer.tsx`, `internal/schema/EditText.schema.ts`);
   atom-builds `parts.tsx` 4; props-types `parts.tsx` 8 and `PhoneDrawer.tsx` 1; fast-refresh `parts.tsx` 3;
   module-folders `test/EditText.test.ts` 1. Carried: the defaults baseline's `parts.tsx` `[5, 0, 0, 0]` is
   `Row/CutText.component.tsx` `{ "held": [2, 0, 0, 0], "from": [parts.tsx] }` (the two `O.match` of a cut text's
   children and card); the other three places were no longer in `parts.tsx` on the base. Moved with its rename:
   test-asserts `Row/EditText.test.ts` 1.

   Proven by breaking once: each of the two chunk specifiers pointed at a missing file, the type-check failed on each;
   the narrow layout read as medium in `RegionLayout.atoms.ts`, 1 review test failed. Not caught by any review test:
   `longValue` set to 80 (all 291 pass); unchanged code, moved as it was.

9. **Grid/.** The grid's nine files moved into `Grid/`, each by git rename, and two of them split:
   - `Density.atoms.ts` is `Grid/Density.atoms.ts` (`density`, key `review-density` as written), and its schema is
     `Grid/values/Density.value.ts` (`Density`, identity `Density` as written). Root `ReviewRegion.atoms.ts` no longer
     says `export { Density, density }`, nor `ReviewGrid` `export type { Density }`: their readers (the region's
     component, `StoredKeys.test.ts`, `SavedProgress.test.ts`, the grid) import them from their own files.
   - `internal/ReviewGrid.atoms.ts` split four ways: `Grid/ReviewGrid.atoms.ts` (`grid`, was `gridAtom`, and
     `GridScope`); `Grid/ReviewGrid.runtime.ts` (`makeGrid`, the `Grid` interface, the private `Sign` schema, the row and
     band heights, `nothingDrawn`, the `same*` helpers, `canLeadLine`); `Grid/ReviewGrid.data.ts` (`reasonColumn`);
     `Grid/ReviewGrid.rules.ts` (`lineMatch`, and `Opened` and `Line` with it). The plan put `Opened` private in the
     runtime, but `lineMatch` reads it and the runtime makes it, so it is exported from the rules file, as the decision
     on in-memory unions says. Git sees the atoms file as no rename.
   - `internal/ReviewGrid.tsx` is `Grid/ReviewGrid.component.tsx`: `GridProps` is `ReviewGridProps`, and its six
     re-exports are gone (`GroupActions` and `RowActions`, which `ReviewQueue.tsx` read through it, from
     `ReviewRegion.atoms.ts`).
   - `internal/GridRow.tsx` is `Grid/GridRow.component.tsx` (`GridRow`, was `Row`, with `GridRowProps`);
     `internal/GridBands.tsx` is `Grid/GridBand.component.tsx` (`GridBandDefault`, `GridBandDetail`, `GridBandKind`,
     `GridBandGroup`, was `DefaultValue`, `Detail`, `KindRow`, `GroupRow`, each with its `<Component>Props` written out
     of its inline type). `Detail`'s comment, which sat above `DefaultValue`, is back above its own function.
   - `internal/GridWidths.rules.ts` is `Grid/GridWidths.rules.ts`; its three literal constants (`fillLeast`, `expander`,
     `actionsChrome`) are `Grid/GridWidths.data.ts`.
   - `internal/sizing.ts` is `Grid/ColumnPlan.rules.ts` (identity `sizing` as written);
     `internal/tanstackVirtual.adapter.ts` is `Grid/TanStackVirtual.rules.ts`, and the defaults law's exception for it
     names the new path, its reason unchanged. `test/ReviewLayout.test.ts` is `test/Grid/ReviewLayout.test.ts`.

   `beep.modules` gains `Grid`. The atom-names test of the tooling reads `Grid/ReviewGrid.atoms.ts` and finds no
   misnamed atom. `StoredKeys.test.ts` pins `Density`'s identity, which nothing pinned.

   Lines fallen: block-files 8 (`Density.atoms.ts`, `GridBands.tsx`, `GridRow.tsx`, `GridWidths.rules.ts`,
   `ReviewGrid.atoms.ts`, `ReviewGrid.tsx`, `sizing.ts`, `tanstackVirtual.adapter.ts`); props-types `GridBands.tsx` 4,
   `GridRow.tsx` 1, `ReviewGrid.tsx` 1; atom-names `ReviewGrid.atoms.ts` 1; fast-refresh `ReviewGrid.tsx` 2 (the
   ledger is empty and gone); module-folders `Density.atoms.ts` 1 and `test/ReviewLayout.test.ts` 1. Carried in the
   defaults baseline with `held` and `from`: `ColumnPlan.rules.ts` `[1, 0, 0, 0]`, `GridRow.component.tsx` `[6, 0, 0, 0]`,
   `GridWidths.rules.ts` `[2, 0, 0, 0]`, `ReviewGrid.runtime.ts` `[2, 0, 0, 0]` (from `ReviewGrid.atoms.ts`), and
   `GridBand.component.tsx` `[2, 0, 0, 0]` (was 3; the law counts 2 in the same code). Moved with its rename:
   test-asserts `Grid/ReviewLayout.test.ts` 2.

   Proven by breaking once: the key `review-density` changed, 6 review tests failed; `Density`'s identity changed, the
   new pin failed; `lineMatch` with the kind and rest cases swapped, 1 review test failed; `grid` named `gridAtom`
   again, atom-names refused it; a literal constant added to `GridWidths.rules.ts`, block-files refused it. Not caught
   by any review test: with `reasonColumn`'s id changed from `review:reason` (not stored), `fillLeast` changed to 60
   and `expander` to 24, all 291 tests still passed (the code holds 160 and 24 + 4); unchanged code, moved as it was.

10. **Queue/.** `internal/ReviewQueue.tsx` is `Queue/ReviewQueue.component.tsx` (git rename) with `ReviewQueue` and
    `ReviewQueueProps` (was the private `QueueProps`); `WhySheet`, `Decision`, `GroupCard`, `RowCard` and `QueueBody`
    stay private there. Out of it:
    - `Queue/values/Place.value.ts` and `Queue/values/Card.value.ts`: the two private schemas, now exported, each with
      its written-out `Encoded` and its identity as written (`$ReviewId.create("ReviewQueue")`, so
      `@beep/inventory/review/ReviewQueue/Place` and `.../Card`).
    - `Queue/ReviewQueue.data.ts`: `page` (30), read by `Place`'s start and by the list's "Show 30 more".
    - `Queue/ReviewQueue.runtime.ts`: `makeQueue` and the `Queue` interface, with the private `cardKey` (only
      `makeQueue` reads it).
    - `Queue/ReviewQueue.atoms.ts`: `QueueScope`.

    One importer rewritten (`ReviewRegion.component.tsx`). `beep.modules` gains `Queue`. `StoredKeys.test.ts` pins the
    two identifiers, which nothing pinned (they were private), in the same commit as the move; and
    `ReviewRegion.atoms.test.ts` gains "a phone queue's atoms": the first card, the 30 rows of a plain list, and the card
    that takes a decided one's place, which no test read before.

    Lines fallen: atom-builds `internal/ReviewQueue.tsx` 6; block-files 1; props-types 1. Moved with its rename: the
    defaults baseline's `[6, 0, 0, 0]` is `Queue/ReviewQueue.component.tsx` (`laws defaults --write` moved it; the two
    lines it also lowered were put back: main's `Workspace.component.tsx` and this step's `Draft/DraftWords.rules.ts`,
    the second lowered to 4 after the review).

    Proven by breaking once: `Place`'s identity changed, the pin failed; `page` at 31, the new queue test failed (before
    it, all 291 review tests and catalog-web's 608 passed with `page` at 31, and with `cardKey` giving every row the same
    key); `cardKey` giving every row the same key and `moved` always true, the new test failed.

11. **Region/.** Every file left at the root or in `internal/` but `identity.ts` moved into `Region/`, each by git
    rename, and three of them split:
    - The root's `ReviewRegion.atoms.ts` is `Region/ReviewRegion.runtime.ts` (git rename): `makeRegion` (now exported),
      `RegionInput`, `Region`, `Facet`, `Nav`, `Recheck`, `RowActionFor`, with the private `RegionUi`, `FacetOption`,
      `Opened`, `railWidth`, `col`, `defsOf`, `facetsOf` and the two `import()` calls (`./PhoneDrawer.component.tsx`,
      `../Draft/HeldCsv.rules.ts`). Out of it: `Region/ReviewRegion.atoms.ts` (`region`, was `regionAtom`, and
      `RegionScope`, identity `ReviewRegionAtoms` as written in the runtime), `Region/RegionTable.atoms.ts`
      (`regionTable`, was `regionTableAtom`, and `TableScope`), `Region/PhoneDrawer.browser.ts` (`preloadPhoneDrawer`
      with the private `PhoneDrawerChunkNotLoaded` and `DrawerLoader`). The types `RowActions`, `GroupActions` and
      `RegionTable` went to `Region/RegionTable.runtime.ts`, which is `internal/atoms/regionTable.ts` (git rename). The
      hand-on `export { Wanted }` went in the same commit: its one reader, the atoms test, imports
      `Region/Moves.rules`.
    - `ReviewRegion.component.tsx` is `Region/ReviewRegion.component.tsx` (git rename). Its eight default atoms went to
      `Region/ReviewRegion.atoms.ts`, exported: `noKeys`, `noHistory`, `noRecheck`, `noRowAction`, `deciding`,
      `noActs`, `proposes` and `noWordsGiven` (was `ownWords`, which the words law refused). `onMac`, the key labels,
      `heldFileName` and the guards stay in the component, read when it loads as before.
    - `internal/WorkList.tsx` is `Region/WorkList.component.tsx` (`WorkList`, `WorkListProps`; `Strip` and `StripBody`
      private) and `Region/WorkList.atoms.ts` (`StripScope`, the private `More`).
    - Moved whole: `internal/atoms/moves.ts` is `Region/Moves.rules.ts` (`Stop`, `Wanted`, `isStopRow`);
      `internal/atomContext.adapter.ts` is `Region/AtomContext.rules.ts`; `internal/facetColumn.ts` is
      `Region/FacetColumn.rules.ts`; `internal/tanstackTable.adapter.ts` is `Region/TanStackTable.rules.ts`;
      `internal/region/ActivityPanel.tsx` is `Region/ActivityPanel.component.tsx` (with `ActivityPanelProps`);
      `internal/region/ToolButton.tsx` is `Region/ToolButton.component.tsx` (with `ToolButtonProps`).
    - Tests: `FacetFilter.test.ts` and `ReviewRegion.atoms.test.ts` are under `test/Region/` (git mv, whole); the atoms
      test imports `region as regionAtom` and `regionTable as regionTableAtom`, so its body is unchanged.

    The `./ReviewRegion` key went: its three readers (catalog-web's `ReviewStep.screen.tsx`, the app's
    `ReviewGallery.screen.tsx` and `gallery/JobsReview.screen.tsx`) and `docs/review-table.md` read
    `@inventory/review/Region/ReviewRegion.component`. 16 files inside the review re-pointed (the Grid's six, the
    Queue's three, the moved files themselves and the two tests). Tooling: the defaults law's two exceptions name
    `Region/AtomContext.rules.ts` and `Region/TanStackTable.rules.ts`, their reasons unchanged; `rootSources.ts`
    (`reviewPropsSource`), the cli `turbo.json` input and two `@example` lines name `Region/ReviewRegion.component.tsx`;
    `AtomNames.test.ts` reads `Region/ReviewRegion.atoms.ts` and `Region/RegionTable.atoms.ts` and finds no misnamed
    atom (it found `regionAtom` and `regionTableAtom`).

    Lines fallen, and the ledgers emptied and removed: atom-builds (`ReviewRegion.component.tsx` 8, `WorkList.tsx` 1,
    `regionTable.ts` 10), atom-names (`ReviewRegion.atoms.ts` 2), block-files (the last 8 `internal/` files),
    module-folders (the two root files and two tests), pattern-keys (`./ReviewRegion`), props-types (`WorkList`,
    `ActivityPanel`, `ToolButton`), words (`ownWords`). Moved with their renames: event-props 2 is
    `Region/ReviewRegion.component.tsx` (renamed in part 12); test-asserts 22, test-bodies 2 and unsafe-asserts 1 are
    `test/Region/ReviewRegion.atoms.test.ts`; the defaults baseline's `ReviewRegion.atoms.ts` `[5, 0, 0, 0]` is
    `Region/ReviewRegion.runtime.ts`, `ReviewRegion.component.tsx` `[2, 0, 0, 0]`, `WorkList.tsx` `[2, 0, 0, 0]` and
    `regionTable.ts` `[1, 0, 0, 0]` follow their renames (`laws defaults --write`; the two lines it lowered put back,
    as in part 10).

    Proven by breaking once: each `import()` of the runtime pointed at a missing file, the type-check failed on each;
    `deciding` made `true`, all 292 review tests and catalog-web's 608 passed, so a test of the eight defaults was added
    ("what a caller that says nothing is taken to say"), which then failed, and passes on the code as moved. Not caught
    by any test: the strip's scroll and wheel (`StripScope`), moved unchanged.

12. **keepState and keepAct.** `ReviewRegion`'s props `onState` and `onAct`, and the two fields of `RegionInput`, are
    `keepState` and `keepAct` (decision of 2026-12-01, by dialog, copied into `explorations/module-taxonomy/decisions/`
    with this part). Changed with them: the region's runtime and the table's runtime (the two writes), the component's
    default and its comment, the atoms test, the five caller lines (catalog-web's `ReviewStep.screen.tsx` 2, the app's
    `ReviewGallery.screen.tsx` 2 and `gallery/JobsReview.screen.tsx` 1) and `docs/review-table.md`'s two rows. The
    event-props test of the real file says it holds no atom named `on<X>` (it held two); `docs/laws.md`,
    `docs/standards/building-screens.md` and `EventProps.check.ts` say no package holds a line of it now.

    Lines fallen: event-props `Region/ReviewRegion.component.tsx` 2 (carried from `props.ts`); the ledger is empty and
    removed, the last of the law's.

    Proven by breaking once: one gallery line given `onState` again, the app's type-check failed; the table's runtime
    no longer writing `keepState`, 16 review tests failed. Nothing stored or shown changes.

13. **The close.** The review leaves `schema`'s `heldBy` in `Kinds.schema.ts` (`plainButTheReview`, by "a UI shape is
    a file for each exported shape", 2026-11-29: the UI layers stop holding `schema` once their files are values), and
    `Kinds.test.ts` refuses a `.schema.ts` in the review layer and still holds it in the client and a library; with the
    old `heldBy`, that case failed. `packages/review/src/internal/` holds `identity.ts` alone. Docs:
    `docs/architecture.md` (the review package's line in "Layout", and the review kit's row of endings: `value` 74,
    `rules` 22, `component` 21, `atoms` 12, `data` 6, `runtime` 5, `browser` 3, `hook` 1, no `schema`),
    `docs/laws.md` (the review's pattern keys: no exact key but `./fixtures/*`, no ledger). `docs/review-table.md`,
    `docs/standards/building-screens.md`, `docs/ui.md`, `docs/kit.md`, `docs/standards/saved-progress.md` and the two
    agent files were brought up to date by the parts that moved what they name.

## The review's ledgers, before the step and after it

| Ledger | Before (the plan's census at `50c540da`, 2026-12-01) | After |
| --- | --- | --- |
| atom-builds | 35 places in 7 files | removed (part 11) |
| atom-names | 3 in 2 files | removed (part 11) |
| block-files | 44 places in 37 files | removed (part 11) |
| event-props | 2 in 1 file | removed (part 12) |
| fast-refresh | 5 in 2 files | removed (part 9) |
| module-folders | 23 files | removed (part 11) |
| pattern-keys | 8 exact keys | removed (part 11) |
| props-types | 20 in 10 files | removed (part 11) |
| words | 5 in 3 files | removed (part 11) |
| unchecked | 2 | 2, carried with `from` (`Draft/Act.rules.ts`, `Draft/values/ReviewDecisionFromFlags.value.ts`) |
| test-asserts | 9 files, 79 | 9 files, 79, the paths moved with their renames |
| test-bodies | 4 files, 16 | 4 files, 16, moved with their renames |
| unsafe-asserts | 1 file, 1 reason | 1 file, 1 reason, `test/Region/ReviewRegion.atoms.test.ts` |
| defaults baseline (review lines) | 19 | carried line by line as each part says, with `held` and `from` where a file split |

## Not checked

- On screen: nothing in parts 10 to 13 was seen in a browser by the builder (it may not start a dev server); the
  orchestrator's screen check is the proof of the desk and phone widths, a decision, undo and redo, the density kept
  after a reload, saved progress after a refresh, the phone drawer and the held rows download.
- Not caught by any test, moved unchanged: the work-list strip's scroll and wheel (`StripScope`); where focus goes after
  a phone card takes a decided one's place (`focusCard` calls the page's `document`, which the tests stub).
- Part 6: that the held rows' chunk (`Draft/HeldCsv.rules.ts`) stays a chunk of its own in a production build. Only
  the source was checked: no file imports it except by `import()`. No build was read.
- Part 9: under `check:changed`, catalog-web ran 589 tests, where an earlier full run had 608. Nobody looked into the
  gap of 19.
- No builder ran the full `bun run check` locally, for any part; only `check:changed` before each commit.

## What differs from the plan

- Part 4: the two `Atom.family` calls of saved progress are `perKey`, as the plan asked. `Atom.family` held each
  entry by a weak reference and let it go after a garbage collection; `perKey` keeps every keyed atom in a
  `MutableHashMap` for the life of the page. So an import that is no longer on screen keeps its `fileNotKept` flag
  and its stored-progress atom in memory. The stored bytes and what a person sees are the same; a later reader must
  not assume the old weak references.
- Part 7: `Region/ReviewRegion.rules.ts` holds three unions (`LoadState`, `RegionMode`, `WhyActions`) and four types,
  and no function. The decision of 2026-12-01 puts a union in the rules file beside the code that makes and reads
  it; these three are made and read only by components (`LoadState` and `RegionMode` by the region's component and
  the app's gallery screens, `WhyActions` made in `GridRow` and `ReviewQueue` and read in `WhyBody`), and a component
  file may not hold one. The region's rules file is the nearest one; it is kept so, and the question of saying this
  in the decision is handed to the orchestrator.

- Part 10: `Place` and `Card` had no pin before the move, since they were private; the pins came in the same commit, and
  were proven by breaking. `cardKey` and `page` were caught by no test, so "a phone queue's atoms" was added.
- Part 11: the plan put the eight default atoms in `Region/ReviewRegion.atoms.ts` unexported beside `region`; the
  component reads them, so they are exported. A test of their values was added, since `deciding` set to `true` failed
  no test. `AtomNames.test.ts` now expects no misnamed atom in the review (it expected `regionAtom` and
  `regionTableAtom`), and its helper `withoutLine`, read only there, went.
- Part 12: `docs/laws.md`, `docs/standards/building-screens.md` and `EventProps.check.ts` said the step would rename the
  two props; they now say it did.

## After the review

Two reviewers read the build. Fixed on the branch:

- The defaults baseline's `Draft/DraftWords.rules.ts` is `[4, 0, 0, 0]` (was 5, main's line for
  `internal/draft/words.ts`, which counted 4 on main too: `laws defaults` on main's file, put back for the count and
  removed, read 4). `laws defaults` now reports one file below its line, main's `Workspace.component.tsx`, left alone.
- Two `@example` comments of the laws code named paths this step removed: `exportName` reads
  `packages/review/src/Kept/Kept.atoms.ts` and answers `O.some("@inventory/review/Kept/Kept.atoms")` (the pattern
  key); `place` reads an invented `packages/review/src/internal/helpers.ts`, since `internal/identity.ts`, which the
  reviewer offered, is held, not `Internal`.
- This file: part 6's sentence on the decision file, the "Not checked" list, part 9's widths, the two notes on the
  baseline lines put back, and the two entries of "What differs from the plan" on `perKey` and the region's rules file.

## The screen check

Seen in the headless browser on a dev server of this branch (port 5177, plain Vite, a fresh local database), from the
sample file, never a row edited by hand.

- At 1440 px: "Use items_messy.csv" on the first screen reached the review: Needs a decision 24, Cannot import 21,
  Ready 155, All 200; the button read "Import 155, skip 45". "Leave out 2" on the SKU fix: 20, 21, 157, Left out 2,
  All 200, "Import 157, skip 43". Undo: 24, 21, 155. Redo: 20, 21, 157, Left out 2.
- A refresh after each of those three presses showed the same counts, and Undo still read "Undo: 2 rows left out".
  The same after the browser's storage was emptied: the counts came back from what is stored.
- "Accept for the 2 ticked" on the SKU fix: Undo read "Undo: 2 fixes accepted"; the counts stayed 24, 21, 155 and
  "SKU clash" went from 7 to 9, since the two accepted codes meet two others. The stored import said the same.
- The row height menu offers Compact and Comfortable; Comfortable was kept after a refresh (the button read "Row
  height: comfortable"). The rows of this sample are 44 px under both, as on main: a row with a line under it is
  tall whatever is chosen (`ReviewGrid.runtime.ts`, the line unchanged from main).
- "Download the 45 rows not imported (CSV)" gave `not-imported.csv`: 45 rows, a reason in each.
- At 390 px: cards, no table, nothing scrolls sideways; the phone drawer's files were fetched. "Use 1200 for 2" on
  the Number card: 22, 21, 157, "Import 157, skip 43", and the stored import counted the same.
- No page error in any of it. The console held only the failed WebSocket of the live read, which plain Vite has no
  Worker for.

Seen, and the same on main (compared on a checkout of main, same port, its own database):

- Each press shows the toast "Updated with what changed on another screen" with one screen open.
- An import made before the dev server was restarted stays on the review's loading skeleton for good, though its
  three reads answer 200. An import made after the restart opens. Not seen on the Alchemy stack.

Not seen on screen: the phone drawer opened ("Review 2 one by one" took the card apart instead, and where the focus
went after a press at 390 px was not compared with main), the dark theme, a file of more than 200 rows, the gallery
screens, a second person on the same import.
