---
type: Decision
title: "A capability package may run in any runtime; one that uses Node is never imported by Worker or browser code"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Any runtime; Node ones kept out"
  - "Node-only, no Worker import"
  - "Two kinds"
recommended: "Any runtime; Node ones kept out"
answer: "Any runtime; Node ones kept out"
decides: goals/knowledge-substrate-ports#3
governs:
  - packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.schema.ts
---

# A capability package may run anywhere; Node ones stay out of the Worker

## Question

Two answered decisions disagreed about what a capability package is:

- The 2026-12-01 pair,
  [SameOrigin moves whole to a foundation capability package](2026-12-01-sameorigin-moves-whole-to-a-foundation-capability-package.md)
  and [the first capability package is @beep/same-origin](2026-12-01-the-first-capability-package-is-beep-same-origin.md).
  Together with the `packages/foundation/capability/` row in `docs/architecture.md`, they make `@beep/same-origin`
  a capability package. The inventory Worker and the web packages import it.
- [create-package gains a capability kind](2026-12-09-create-package-gains-a-capability-kind.md) said that nothing a
  Worker reaches may import a capability package.

The lane building step 3 of `goals/knowledge-substrate-ports` found the conflict.

## Answer

"Any runtime; Node ones kept out". The 2026-12-01 meaning holds: a capability package is a technical capability
with behaviour at run time, and it may run in any runtime, the Worker included. `@beep/same-origin` stays one.

The kind is allowed to use Node, but a capability package that does use Node is never imported by Worker or browser
code. Most of the thirty-six ports use Node. For them the rule is checked by the goal's acceptance grep, not by the
kind. The 2026-12-09 capability-kind decision is narrowed to this.

- Rejected: "Node-only, no Worker import", which would have moved `@beep/same-origin` out of the kind.
- Rejected: "Two kinds", which would have added a second foundation kind for Node-only packages.
