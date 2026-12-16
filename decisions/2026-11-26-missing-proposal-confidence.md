---
type: Decision
title: "A proposal without recorded confidence asks for review"
date: 2026-11-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Report no confidence and ask for review"
  - "Report low confidence everywhere"
  - "Store low confidence and describe it as medium"
recommended: "Report no confidence and ask for review"
answer: "Report no confidence and ask for review"
governs:
  - packages/catalog/contract/src/Import/values/Change.value.ts#unrecordedBasis
  - packages/foundation/ui-system/ui/src/ProposalSource.rules.ts#sourceLead
---

A stored proposal without a confidence value must never be applied automatically. Its description makes no
confidence claim. This keeps the review consistent with what was actually recorded.

[Original proposal-confidence decision](../DECISIONS.md)
