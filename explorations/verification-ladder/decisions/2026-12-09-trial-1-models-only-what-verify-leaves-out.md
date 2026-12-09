---
type: Decision
title: "Trial 1 models only what Verify leaves out"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Model only what Verify leaves out"
  - "Keep it as decided"
  - "Drop the formal trial"
recommended: "Model only what Verify leaves out"
answer: "Model only what Verify leaves out"
supersedes:
  - "explorations/verification-ladder/decisions/2026-12-08-one-packet-and-three-trials#a TLA+ model of confirm, take-back and reopen"
---

# Trial 1 models only what Verify leaves out

I chose; the agent recommended the same.

## Question

The agent had told me the repository had nothing for formal methods, and I chose a TLA+ model of confirm, take-back
and reopen as the first trial on that. It was wrong. [Verify](../../../docs/verify.md) already proves 154 rules of
the catalog model with a solver, for every state and every input, among them the guards against reopening or
confirming while items are being written or taken back. What it does not cover is what sagas and policies do: the
confirm writer is left out of the search by name, and nothing proves two requests at once on the host or a stop
partway through a take-back. What is trial 1 now?

## Answer

The trial models the confirm writer and the take-back walk as a protocol across requests: two presses at once, a
stop midway, a retry. It models nothing Verify already proves. The census picks the tool, TLA+ or Quint.

## Rationale

A model of the whole of confirm, take-back and reopen would say again, in a second language kept in step by hand,
rules that Verify proves from the code. Dropping the trial would leave the sagas and policies to tests of orderings
alone.

## How to reverse

A new decision that widens the model or drops the trial.
