---
type: Decision
title: "The edit hook leaves sort-imports and type-imports to lint:fix"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Drop them from this goal"
  - "Port both as span fixes"
  - "Run oxlint from the hook"
recommended: "Drop them from this goal"
answer: "Drop them from this goal"
decides: goals/safe-fixes
---

# The edit hook leaves `sort-imports` and `type-imports` to `lint:fix`

## Question

The goal's acceptance said the edit hook applies `imports`, `sort-imports` and `type-imports`. The hook as built
applies `imports` and the seven new fixes; its design left the two oxlint fixers out, since each is a process of its
own. Does the goal build them into the hook, or close without them?

## Answer

Benjamin chose "Drop them from this goal"; the agent recommended the same (dialog, 2026-12-09).

## Options

- **Drop them from this goal.** The acceptance and the plan's step say `imports` and the seven fixes. `lint:fix` and
  the pre-commit hook still run both fixers, so a commit is sorted; an edit is not until then.
- **Port both as span fixes.** Each is written as a fix on the hook's one parse, with tests, and must write exactly
  what oxlint writes. No process is added; the goal stays open for it.
- **Run oxlint from the hook.** The hook starts the two fixers on each edit: little code, two more processes and
  their time on every edit.

Recommended: the first. One call of the hook took 3.4 s when it was timed, and a commit is sorted either way.

## Reversing it

A new answered decision that supersedes this one and names where the port is built.
