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
