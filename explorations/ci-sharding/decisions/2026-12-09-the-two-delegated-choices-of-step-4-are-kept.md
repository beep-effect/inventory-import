---
type: Decision
title: "The two delegated choices of step 4 are kept: sets of files, and the full search on a pull request"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Confirm both"
  - "Change one or both"
recommended: "Confirm both"
answer: "Confirm both"
decides: goals/ci-plan#4
confirms:
  - "explorations/ci-sharding/decisions/2026-12-09-a-task-over-the-ceiling-is-split-by-sets-of-files"
  - "explorations/ci-sharding/decisions/2026-12-09-a-pull-request-runs-the-full-search-of-the-model"
---

Question: keep the two choices the orchestrating session made for step 4 while I was away: a task over the
ceiling is split by sets of files, and a pull request runs the full search of the catalog's model?

Answer: I chose to keep both. The agent recommended the same. The dialog asked each as its own question, and I
confirmed each.

Rationale: the sets of files brought the CLI's tests from one job over the ceiling to two of about 270 s, with a
test that every file is in exactly one set. The full search on a pull request gives the pull request and the merge
queue one cached result, so the queue replays it where the model is untouched.

Reverse: record a new decision replacing the choice that changes.
