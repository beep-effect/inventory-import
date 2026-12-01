---
type: Decision
title: "A merge queue keeps main green"
date: 2026-11-30
state: answered
---

`main`'s rule (`packages/infra/src/GitHub.stack.ts`) requires two checks, does not ask a branch to be up to date and
lets an admin bypass it. Of the push runs of CI on `main` from 2026-11-29 to 2026-12-01 that finished, 27 passed and
21 failed. Asked by dialog on 2026-11-30, for [reference-grade](../../../goals/reference-grade/SPEC.md). He chose the
option the agent recommended.

- Question: what keeps `main` green?
- Answer: "Merge queue (Recommended)". GitHub tests each pull request merged with the ones ahead of it, then merges
  it. A merge is pressed without waiting for the run, and nothing lands red. The admin bypass stays for an
  emergency.
- Rejected: a reference tag only (`main` may stay red, and a red `main` hides the next break). Asking every branch
  to be up to date (with many sessions, each merge restarts the others' runs).
- Where: `GitHub.stack.ts` and the workflows, which must also run for the queue's own event; reference-grade's
  step 3. The stack's deploy is Benjamin's.
- Reverse: take the queue out of the ruleset and deploy the stack again.
