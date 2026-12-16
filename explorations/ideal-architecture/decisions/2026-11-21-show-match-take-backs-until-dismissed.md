---
type: Decision
title: "Show earlier match take-backs to everyone working on the import"
date: 2026-11-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, everyone"
  - "Only who was there"
recommended: "Yes, everyone"
answer: "Yes, everyone"
governs:
  - packages/catalog/contract/src/Import/values/MatchTakeBack.value.ts
---

A person opening the import after a re-match can still see the decisions it took back. Each person dismisses their own notice.

[Original answer](../DECISIONS.md#2026-11-21--atoms-the-take-backs-of-earlier-matches-and-a-person-who-comes-later)
