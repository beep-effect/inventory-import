---
type: Decision
title: "The first slice is proof once; then the two-stage start, the laws, the list and the local commands"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Proof once: group asks, main replays, nightly"
  - "The two-stage start first"
  - "Laws by input and by file first"
recommended: "Proof once: group asks, main replays, nightly"
answer: "Proof once: group asks, main replays, nightly"
---

# Proof once is the first slice

## Question

Which slice is built first?

## Answer

Benjamin chose "Proof once: group asks, main replays, nightly"; the agent recommended the same (dialog, 2026-12-05).

The order of work:

1. Proof once: the merge group asks the profile, the push to `main` replays, the nightly run and its red state.
2. The two-stage start with the plan.
3. Laws by input and by file.
4. The run-everything list.
5. The local commands.

## Options

- **Proof once: group asks, main replays, nightly.** Workflow changes only, about 10,800 job-minutes a day, and it
  frees the pool so later measurements are cleaner.
- **The two-stage start first.** The largest item (about 23,900) and the largest change to `ci.yml` and the gates;
  its first job is slow until the laws are scoped.
- **Laws by input and by file first.** Reaches the documents target alone; the smallest saving in compute and the
  most new code.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one reorders the steps not yet begun.
