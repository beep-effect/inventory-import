---
type: Decision
title: "Safe fixes run in the edit hook and in lint:fix; CI only checks"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Edit hook and lint:fix"
  - "lint:fix only"
  - "CI commits fixes too"
recommended: "Edit hook and lint:fix"
answer: "Edit hook and lint:fix"
---

# Safe fixes run in the edit hook and in lint:fix

## Question

Today the edit hook (`laws format-hook`) only formats the edited file, and `bun run lint:fix` runs oxlint `--fix`,
the two import laws and oxfmt over the changed files. Where are safe fixes applied?

## Answer

Benjamin chose "Edit hook and lint:fix"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Edit hook and lint:fix.** The hook applies the safe fixes to the file an agent just edited, so the agent never
  meets those refusals; `lint:fix` applies all of them to the changed files before a commit. CI checks and writes
  nothing.
- **lint:fix only.** The hook stays format-only; an agent meets the refusal once and runs the command.
- **CI commits fixes too.** CI pushes a fix commit when a safe fix is unapplied. A bot commit moves the head under
  the author and restarts the run.

Recommended: the first. The refusal an agent never sees costs nothing, and a head that only its author moves keeps
the gate's `--head` meaning what it says.

## Consequence for the design

The hook runs after every edit, so the fixes it applies have a time budget on one file. The packet measures that
before it names which fixes the hook carries and which wait for `lint:fix`.

## Reversing it

A new answered decision that supersedes this one; the hook returns to formatting alone.
