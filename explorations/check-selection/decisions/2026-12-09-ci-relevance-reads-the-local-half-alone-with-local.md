---
type: Decision
title: "ci relevance reads the local half alone with --local"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance#1
options:
  - "Add a --local flag"
  - "Print local even if GitHub is refused"
  - "Keep it as built"
recommended: "Add a --local flag"
answer: "Add a --local flag"
---

# ci relevance reads the local half alone with --local

## Question

The local runs are printed after the CI report, so reading them costs the window's GitHub calls (509 for one hour
on 2026-12-05). Should the local half be readable on its own?

## Answer

Benjamin chose "Add a --local flag"; the agent recommended the same (dialog, 2026-12-09).

`ci relevance --local` reads this host's check record and kept turbo summaries for the window and makes no call to
GitHub. It prints the local section, or one JSON document with `--json`. Without the flag the report is unchanged.

## Rationale

The local half needs nothing from GitHub, and a reader asking only about this host should not spend the shared
quota or wait for it.

## Rejected

"Print local even if GitHub is refused": the local half would survive a refused call, but each run would still spend
the quota first. "Keep it as built": the local half would stay behind the CI calls.

## How to reverse it

A new decision; the `local` flag in `Relevance.command.ts` and its branch at the start of `relevance` are removed.
