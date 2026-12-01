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
