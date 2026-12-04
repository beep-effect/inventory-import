---
type: Decision
title: Carry the composer assertion approval to its final path
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Carry the approval forward
  - Remove the assertion
recommended: Carry the approval forward
answer: Carry the approval forward
supersedes:
  - explorations/identity/decisions/2026-12-03-the-one-claims-approval-names-its-file-and-reason#the path of the staging composer
governs:
  - packages/foundation/modeling/identity/src/Identity.ts
---

Benjamin approved the existing assertion once at its final path,
`packages/foundation/modeling/identity/src/Identity.ts`. Its reason stays word for word:

> annotate copied the source schema's statics onto Effect's rebuilt schema; a copy of property descriptors is not visible to the type-checker.

The implementation copies the source schema's property descriptors to the
rebuilt schema. The compiler cannot infer the static properties added by that
copy. The staging ledger goes away with the staging package.
