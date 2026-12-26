---
type: Decision
title: "A take-back's Activity line stays D1's until EditItem"
date: 2026-12-10
state: superseded
governs:
  - packages/catalog/host/src/ModelLineStore.adapter.ts
chose: orchestrator
asked: delegated
options:
  - "D1's until EditItem"
  - "The model's numbers now"
  - "Hold the whole switch"
recommended: "D1's until EditItem"
answer: "D1's until EditItem"
decides: goals/alchemy-domain-uptake#3
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-26-confirm-and-take-back-are-answered-by-the-model-alone"
---

# A take-back's Activity line stays D1's until EditItem

**Question.** Until move 4 builds `EditItem`, an edit made on the Items page reaches D1 only. If an imported item is
edited and the import is then taken back, D1 keeps the edited item while the model's walk removes every item. Whose
numbers does that take-back's Activity line state?

**Answer.** The orchestrator chose the recommendation; Benjamin is away until about 2026-12-14 and delegated his
decisions. Confirms move to the model's lines now. Take-backs keep writing and reading today's `activity` line, and
the model's take-back line is not shown, until `EditItem` lands in move 4; then take-backs move too. This keeps the
[2026-11-30 decision](../../../decisions/2026-11-30-an-items-page-edit-before-a-take-back-d1-wins-and-it-is-logged.md)
that D1 wins and the disagreement is logged.

**Rejected.** Showing the model's numbers now would state counts D1 does not hold, in that case, until move 4.
Holding the whole switch would keep confirms on today's lines with nothing to gain.
