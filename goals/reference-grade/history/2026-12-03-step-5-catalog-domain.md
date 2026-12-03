---
type: History
title: "Step 5, catalog-domain's unchecked ledger: 42 places to 12"
description: How 30 of catalog-domain's unchecked places took their checks back in step 5 of reference-grade, how two that leaned on a later refusal were reordered so a person reads the same sentence, and the twelve left to other lanes.
from: goals/reference-grade
---

# Step 5: catalog/domain, 2026-12-03

30 places are now a `make` with its checks on, in 13 files.

- Two leaned on a later check to refuse in words, and were reordered so the person reads the same sentence:
  - The table assistant's rules (`Assistant/TableView.rules.ts`): "find …" built a `SearchChange` past its 200
    characters for `checkCommand` to refuse. `readByRules` now reads the search's words first. It builds the change
    only within the bound, and refuses a longer one as `checkCommand` would in that place: a change before it that
    `checkCommand` refuses, then "no search box", then the length. A clause the rules cannot read still refuses the
    whole request first. `readByRules` takes `searchable` for this. A test covers the three orders.
  - Finishing an upload (`Import/Imports.handler.ts`): the staged table was put together before `chunkProblem` and
    `stagingProblem` read it. They now read the rows and the head, and the table is built after them. The head was
    decoded with its own bounds, and the rows past theirs are refused in words.
- The rest were built from values already decoded or bounded: the decision deltas (a save's applied decisions are a
  subset of its request's `set`, so they stay disjoint from `clear`, unique and within 50,000), the reader's layout
  and its notes, columns and sheets (integers and texts), the parts of a group, the review's row items and unused
  columns, the confirm's picture rows, the dimensions and vendors cells (finite, above zero, or from a stored item),
  the page of the in-memory catalog, and the in-memory store's rows. Four comments that said "not checked again" are
  gone.

No sentence a person reads changes.

Left, 12 places:

- `Review/Review.rules.ts` (9) and `Suggestion/Suggest.rules.ts` (1): schema-and-unions moves `Problem`, `Proposal`
  and `redoes` there after ui-grammar step 12. These wait for that lane.
- `Staging/Staging.rules.ts` (1): `stageTable` is put together before `stagingProblem` reads it, in catalog-web's
  reader worker. Reordering it there waits for ui-grammar step 12, which is reshaping catalog-web.
- `Draft/DraftStore.memory.ts` (1): the in-memory `noFile`, with catalog-host's. Both wait for `DraftCompared.table`
  to say "no file" itself, in its own pull request.

Checked: the package's type-check and its 647 fast tests, the new rules test among them, and `bun run unchecked:check`.
Nothing seen on screen: no screen's code changed.
