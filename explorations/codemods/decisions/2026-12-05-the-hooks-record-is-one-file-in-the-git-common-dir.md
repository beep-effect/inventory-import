---
type: Decision
title: "The hook's record is one file in the git common dir, shared by every worktree"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "One file in the git common dir"
  - "A .beep folder in each checkout"
recommended: "One file in the git common dir"
answer: "One file in the git common dir"
decides: goals/safe-fixes#6
---

# The hook's record is one file in the git common dir

## Question

[The hook records counts in a local file](2026-12-05-the-hook-records-counts-in-a-local-file.md) said a git-ignored
file in the checkout. Agents work in many worktrees, each its own checkout. Where does the file live?

## Answer

Benjamin chose "One file in the git common dir"; the agent recommended the same (dialog, 2026-12-05). This settles
the place the earlier decision left as "in the checkout"; what the line holds is unchanged.

## Options

- **One file in the git common dir.** `.git/beep/edit-hook.ndjson`, shared by every worktree: every lane's counts in
  one place, kept when a worktree is removed, with no ignore line.
- **A .beep folder in each checkout.** Easy to find; each worktree has its own file, deleted with the worktree.

## Reversing it

A new answered decision that supersedes this one; the file moves.
