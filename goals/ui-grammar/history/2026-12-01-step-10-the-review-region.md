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
