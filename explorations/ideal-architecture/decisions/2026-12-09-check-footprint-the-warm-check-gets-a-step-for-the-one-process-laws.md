---
type: Decision
title: "The warm check's miss gets a step: the one-process laws stop running one after another"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Add a step to fix it"
  - "Record as missed"
  - "Change the target"
recommended: "Add a step to fix it"
answer: "Add a step to fix it"
decides: goals/check-footprint#16
---

The December 9 window measured a warm `bun run check` at a median of 198.5 s over ten runs, against a target of
45.4 s (half the baseline's 90.9 s), and a one-file `check:changed` at 261.6 s against 78.0 s. Every cacheable task
replayed. The time is one uncached task, `@beep/repo-cli:ledger-laws:check`, which since step 9 runs its 46 laws one
after another in one process: 185 s of a 3m12s run.

I chose to add a step to this goal that makes that task stop being the critical path, built and checked on CI, and
re-measured on the workstation in a later window. The agent recommended the same. The goal stays open until then.

Turned down:

- **Record as missed.** It closes the goal with a check slower than before the goal began.
- **Change the target.** 198.5 s is over the 90.9 s baseline itself, so no target short of a regression fits.
