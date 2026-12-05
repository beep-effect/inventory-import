---
type: Decision
title: "Hold a waiting row when another decision has been saved"
date: 2026-11-20
state: answered
chose: benjamin
asked: dialog
options:
  - "Hold it, show both, ask"
  - "Send it, last press wins"
  - "Drop hers, name it"
recommended: "Hold it, show both, ask"
answer: "Hold it, show both, ask"
governs:
  - packages/catalog/contract/src/Import/Decision.payload.ts
---

A tab resubmitting a waiting row sends the decisions it may have saved. A different stored decision requires a choice before that row can be written.

[Original answer](../DECISIONS.md#2026-11-20--atoms-a-kept-row-that-was-decided-elsewhere-since)
