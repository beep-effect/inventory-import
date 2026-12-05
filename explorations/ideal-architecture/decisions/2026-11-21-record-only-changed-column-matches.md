---
type: Decision
title: "Record only matches that actually change a field’s column"
date: 2026-11-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Only when it changes"
  - "Any pick by hand"
recommended: "Only when it changes"
answer: "Only when it changes"
governs:
  - packages/catalog/contract/src/Import/values/ColumnMove.value.ts
---

Picking the same column preserves decisions already made. A field displaced when another field takes its column counts as moved.

[Original answer](../DECISIONS.md#2026-11-21--atoms-a-field-matched-by-hand-to-the-column-it-already-reads)
