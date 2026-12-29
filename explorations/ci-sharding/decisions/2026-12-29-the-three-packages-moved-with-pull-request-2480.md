---
type: Decision
title: "The three packages moved with pull request 2480"
date: 2026-12-29
state: answered
chose: orchestrator
asked: delegated
options:
  - "Correct the file before it lands"
  - "Correct it in a new decision"
recommended: "Correct the file before it lands"
answer: "Correct it in a new decision"
decides: goals/five-minute-jobs#3
supersedes:
  - "explorations/ci-sharding/decisions/2026-12-27-three-short-packages-leave-the-companions-job#where it stands"
---

# The three packages moved with pull request 2480

## Question

The [decision to move three short packages](2026-12-27-three-short-packages-leave-the-companions-job.md) named the
wrong pull request and said a timer chose. How is that put right, with the file already in the merge queue?

## Answer

The orchestrator let the queued head land and asked for the correction here. The move itself is unchanged.

- The client, the catalog's contract and the vocabulary moved with pull request 2480, merge `3ea69c27ef`. Pull request
  2467 brought tests the measurements ran with, and moved no package.
- Benjamin was asked in the dialog, and no answer came within the hour. The agent then took the option it had
  recommended, as the standing rule says for a choice that is easy to undo. The orchestrator settled it on 28 December.
  Benjamin has not confirmed it.

## Rejected

- "Correct the file before it lands": a new head would have left the merge queue and run every check again, for two
  lines of text.

## Reversing it

A new decision, if the record of the move is wrong again.
