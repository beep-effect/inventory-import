---
type: Decision
title: "A trait for choosing how an Effect command exits"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/effect-process-exits#4
options:
  - "Approve and register"
  - "Revise the wording"
  - "Skip this trait"
recommended: "Approve and register"
answer: "Approve and register"
---

Should agents use the proposed trait when reviewing how an Effect command maps its outcome to a process exit code?

I approved and registered [let-typed-failures-carry-exit-codes](../../../.agents/traits/let-typed-failures-carry-exit-codes.md)
as drafted. Finalize the packet with enforcement and migration planned.

A deterministic check can identify a direct process exit. Deciding whether a particular mapping needs the whole
Effect exit requires reading the command’s contract. The [teardown decision](../../ideal-architecture/decisions/2026-12-05-process-exits-teardown.md)
sets that policy. The next step for the registered trait is evaluation against labeled examples.

To revise or retire the trait, record a superseding decision.
