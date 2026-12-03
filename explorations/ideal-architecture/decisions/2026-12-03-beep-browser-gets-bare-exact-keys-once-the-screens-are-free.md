---
type: Decision
title: "@beep/browser gets bare exact keys once the screen packages are free"
date: 2026-12-03
state: answered
---

Raised by [goals/public-surface](../../../goals/public-surface/PLAN.md), by the fix lane of step 10. He was asked by
dialog, with the recommended option first, and chose it.

`@beep/browser` is a foundation library, whose family rule is exact keys named for the module. It has two pattern
keys no decision gives it, and 110 import lines in catalog-web, access-web and the app's web folder read it as
`@beep/browser/Dom.browser` and the like. Those packages are closed to this goal until goals/ui-grammar's step 12.

- Question: what is the end state?
- Answer: "Bare exact keys, later (Recommended)": six exact keys (`./Dom`, `./PerKey`, `./PageRuntime`,
  `./Storage`, `./Window`, `./Focus`), as `@beep/csv` has, with the 110 specifiers renamed. It is done in step 12 of
  goals/public-surface, once the screen packages are free. Until then the two pattern keys stay, with a null key on
  `internal/`.
- Rationale: one rule for every foundation library, and no edit to a package another goal is moving. Rejected:
  "Exact keys with kind endings, now" and "Pattern keys stay".
- Lands with: goals/public-surface, step 10 (the null key) and step 12 (the keys and the specifiers).
- Reverse: a decision naming `@beep/browser` a pattern-key package.
