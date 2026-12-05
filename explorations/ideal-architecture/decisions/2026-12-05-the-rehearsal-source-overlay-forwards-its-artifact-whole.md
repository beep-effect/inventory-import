---
type: Decision
title: "The rehearsal's source overlay forwards its artifact whole"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Allow this one export *"
  - "List exports by hand"
recommended: "Allow this one export *"
answer: "Allow this one export *"
---

# The rehearsal's source overlay forwards its artifact whole

## Question

`apps/model/src/internal/rehearsalSource.ts` forwards whatever the operator-supplied Worker artifact exports, through
a bundle alias, with `export * from "./rehearsalSourceArtifact.ts"`. The internals law refuses a barrel. May this one
file keep it?

## Answer

Yes, as a named exception in the internals law (`barrelExceptions`), with its reason. The artifact's export names are
not known here, so a hand-written list would break at deploy on any name it left off.
