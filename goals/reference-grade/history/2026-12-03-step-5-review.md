---
type: History
title: "Step 5, the review package's unchecked ledger emptied"
description: How the review package's two unchecked places took their checks back in step 5 of reference-grade.
from: goals/reference-grade
---

# Step 5: review, 2026-12-03

Two places, each now with its checks on:

- `partsOf` (`src/Draft/Act.rules.ts`): a press's rows split by the patch each got, as `ActPart`s. `ActPart` asks for
  at least one row, and each patch is one the press wrote to some row, so no part is refused.
- The encode of `ReviewDecisionFromFlags` (`src/Draft/values/ReviewDecisionFromFlags.value.ts`), the codec a saved
  draft uses: the flags are built with `DecisionFlags.makeEffect` in an effectful getter, so a decision whose flags
  their schema refuses fails its encode with the schema's issue, typed, rather than being stored unchecked. A decision
  holds the same column keys and cell texts as the flags (`ColumnKey`, `CellText`, a string's checks on both sides),
  so a decision that decoded is never refused.

No refusal moves. The package's `ledgers/unchecked.json` is gone.

Checked: the review package's type-check and its 326 tests, and `bun run unchecked:check`. Nothing a person sees
changed, so nothing was looked at on screen.
