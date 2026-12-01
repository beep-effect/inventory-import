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
   (`appliedGroups`' `O.match` on a group), and its four `internal/draft/` lines follow their renames, by hand. Moved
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
   scratchpad's `decisions-step10`, which does not exist, so it is not copied into
   `explorations/module-taxonomy/decisions/`; the orchestrator holds it.
