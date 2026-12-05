---
type: Decision
title: "Which commit carries the record of a landed pull request"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Every commit, and a rich merge commit"
  - "Squash merges, one commit a pull request"
  - "Every commit; the merge commit stays as it is"
recommended: "Every commit, and a rich merge commit"
answer: "Every commit, and a rich merge commit"
---

# Which commit carries the record of a landed pull request

## Question

The merge queue lands pull requests as merge commits, so all branch commits stay on `main`, and the 1,109 merge
commits carry only the title ([research 01](../research/01-what-the-history-says.md#how-a-change-reaches-main)).
Where does the knowledge base read one record a change?

## Answer

Benjamin chose "Every commit, and a rich merge commit"; the agent recommended the same (dialog, 2026-12-04).

## Options

- **Every commit, and a rich merge commit.** Branch commits keep the step-by-step history and pass the commit check;
  the merge gate renders a `ChangeRecord` (profile, lanes run and skipped, goal step, decisions, lineage) into the
  merge commit, or a git note where the queue will not take a message. A backfill writes notes for history.
- **Squash merges, one commit a pull request.** One clean record; the commit-at-each-step history is lost and the
  merge method changes.
- **Every commit; the merge commit stays as it is.** The pull request's record lives on GitHub only.

Recommended: the first, because the first-parent chain is already one record a pull request and notes let old history
be classified without a rewrite ([research 03](../research/03-commit-taxonomy-ideation.md#3-the-first-parent-merge-commit-is-the-record-notes-carry-history)).

## Reversing it

A new answered decision that supersedes this one, before any goal builds on it.
