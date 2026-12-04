---
type: Decision
title: "The experiment's screen is derived from a scratch paged query whose rows are StoredItem"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "A scratch Items query over StoredItem"
  - "An existing query: ImportOutcomes"
  - "Both: StoredItem and one existing query"
recommended: "A scratch Items query over StoredItem"
answer: "A scratch Items query over StoredItem"
---

Question: what is the experiment's screen derived from?
[The experiment ends with a screen over the catalog's item rows](2026-12-04-a-served-screen-run-in-the-browser.md),
but the Items page reads `StoredItem` through the hand-written `ItemStore` port, not an Alchemy block; the
`ItemRows` projection writes other tables and declares no row schema. The Alchemy blocks with a row schema today are
paged queries such as `ImportOutcomes` and `MySteps`. An `ItemsPage` query is planned (move 4 of the alchemy-domain
brief) and not built ([report 05](../research/05-alchemys-read-side.md)).

Answer: a scratch Items query over `StoredItem`. The experiment declares its own paged Alchemy query whose rows are
the real `StoredItem` schema, served on the library's in-memory host and filled from the sample file's items. "I
chose; the agent recommended the same."

Rationale: the adapter is proved on a real block shape and the real row, the screen needs no sign-in and no D1, and
nothing in the catalog changes. It also shows what move 4's `ItemsPage` query should carry for a table. Rejected: the
existing `ImportOutcomes` query (nothing new declared, but a narrow row with little to total or group, and a review
surface that [moves later](2026-12-04-list-tables-first.md)); both, with `ImportOutcomes` as a second table to show
the adapter is not fitted to one row.

Reverse: a new decision that adds a second source to the experiment, or that waits for move 4's query.
