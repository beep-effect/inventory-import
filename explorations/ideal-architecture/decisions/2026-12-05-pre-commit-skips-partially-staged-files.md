---
type: Decision
title: "The pre-commit fixer skips a partially staged file and names it"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Skip it and say so"
  - "Hide unstaged, fix, restore"
recommended: "Skip it and say so"
answer: "Skip it and say so"
---

What does the pre-commit fixer do with a file that is partially staged, some hunks staged and others not?

I chose to fix and re-stage only the files whose staged and working copies are the same, and to print one line naming each partially staged file it left alone. It never touches `git stash`, which every worktree and session shares, and never stages a hunk held back from the commit. A partially staged file can go in unfixed; hosted CI still checks it.

Saving the unstaged hunks to a patch and restoring them after the fix covers every file, but a restore can conflict with the fix and leave the working tree to be sorted out by hand.

To change this rule, record a superseding decision.
