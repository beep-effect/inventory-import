---
type: Decision
title: "Only a green night clears a red night"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-selection#1
options:
  - "Only a green night"
  - "A green push also clears it"
recommended: "Only a green night"
answer: "Only a green night"
---

# Only a green night clears a red night

## Question

A red nightly run of everything on `main` is `main` red
([decision](2026-12-05-a-red-nightly-run-counts-as-main-red.md)): the merge gate refuses until it is mended. What
clears it: only a green night, scheduled or asked for again after the repair, or also a later green push to `main`?

## Answer

Benjamin chose "Only a green night"; the agent recommended the same (dialog, 2026-12-09).

The gate reads `main`'s last finished nightly run beside its last push run, and refuses while a job of either is red
and the pull request mends none of them. After the repair lands, the night is asked for again with
`gh workflow run ci.yml --ref main`; its green run clears it.

## Rationale

A push to `main` replays its merge group's results from the shared cache and may never run the check that failed
at night; a green push would then clear a red night without the failing check having run again. Asking for the night
again is one command.

## Options

- **Only a green night.** Merges wait until a run of everything is green again.
- **A green push also clears it.** Merges resume sooner; `main` can look green with the failing check unrun.

## How to reverse it

A new answered decision that supersedes this one; the gate's read of the night changes, nothing stored does.
