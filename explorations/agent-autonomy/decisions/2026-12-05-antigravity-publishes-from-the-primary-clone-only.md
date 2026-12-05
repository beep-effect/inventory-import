---
type: Decision
title: "Antigravity publishes only from the primary clone"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/standing-authority#2
options:
  - "Primary clone only"
  - "Add mise shims to its PATH"
  - "No publishing from it"
recommended: "Primary clone only"
answer: "Primary clone only"
---

# Antigravity publishes only from the primary clone

## Question

Antigravity's matcher works, but from a worktree its shell has no `bun` on PATH and cannot read the worktree's `.git`, so the guarded push cannot run. What changes?

## Answer

I chose the primary clone only; the agent recommended the same. Antigravity publishes only from the primary clone, and the guarded push is tested there next. No configuration changes.

## How to reverse

Put the mise shims on its shell's PATH and test from a worktree again, or keep publishing out of Antigravity sessions.
