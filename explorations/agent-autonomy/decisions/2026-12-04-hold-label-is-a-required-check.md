---
type: Decision
title: "A hold label blocks a pull request from merging"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Lanes to tbk-worker"
  - "Watchers on beep-worker"
  - "Hold label as a required check"
  - "Prune merged worktrees"
recommended: "Lanes to tbk-worker"
answer: "All four"
---

# A hold label blocks a pull request from merging

## Question

Which of the four changes offered in the dialog should start?

## Answer

I chose all four. This decision records only "Hold label as a required check". A pull request with the `hold`
label must fail a required check on `main`, including in the merge queue. Removing the label releases the hold.

## Rationale

A draft can be marked ready by a tool, leaving a watcher to put it back. GitHub can enforce the label through
the same required check on the pull request and in the merge queue.
