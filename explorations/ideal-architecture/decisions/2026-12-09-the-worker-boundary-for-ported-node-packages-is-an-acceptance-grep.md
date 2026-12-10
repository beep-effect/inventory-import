---
type: Decision
title: "The ported Node packages are kept out of Worker and browser code by the goal's acceptance grep, not by a new law"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Acceptance grep only"
  - "Add a law in this goal"
recommended: "Acceptance grep only"
answer: "Acceptance grep only"
decides: goals/knowledge-substrate-ports
---

# The Worker boundary for ported Node packages is an acceptance grep

## Question

Should `bun run beep laws boundaries` refuse an import of a Node-using capability or driver package from Worker or
browser code? Today the law lets any package import a foundation package.

## Answer

"Acceptance grep only". The SPEC of `goals/knowledge-substrate-ports` checks the rule once, at close, with its
acceptance grep over `apps/model`, `apps/inventory/src/web` and every context's `web` and `contract` layers. The
boundaries law is not changed in this goal, so nothing guards the rule after the goal closes. Such a guard would be
a goal of its own.

- Rejected: "Add a law in this goal". It would read `beep.kind` and the package's Node use, and refuse the import
  on every run.
