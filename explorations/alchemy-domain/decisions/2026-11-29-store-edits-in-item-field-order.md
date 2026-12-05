---
type: Decision
title: "Store row edits in item field order"
date: 2026-11-29
state: answered
chose: benjamin
asked: dialog
options:
  - "The item’s field order"
  - "Alphabetical by key"
  - "Typed order"
recommended: "The item’s field order"
answer: "The item’s field order"
governs:
  - packages/catalog/contract/src/Import/values/RowDecision.value.ts
---

Typing the same values in different orders produces one stored decision and one ordering on screen.

[Original answer](../DECISIONS.md#2026-11-29--move-3-second-round-the-result-step-meanwhile-the-name-on-a-line-four-names-typed-values)
