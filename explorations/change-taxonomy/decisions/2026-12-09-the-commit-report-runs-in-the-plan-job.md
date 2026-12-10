---
type: Decision
title: "Where the report-only commit check runs in CI"
date: 2026-12-09
state: answered
decides: goals/commit-record#3
chose: benjamin
asked: dialog
options:
  - "A step in the plan job"
  - "A job of its own"
  - "Wait for check-selection step 2"
recommended: "A step in the plan job"
answer: "A step in the plan job"
---

# Where the report-only commit check runs in CI

## Question

Commit-record's third step runs `bun run beep commits check` in CI on the commits a pull request adds. For a week it
reports and never fails the run. Its plan left open whether the report runs in the plan's first stage, which
check-selection's second step builds, or in a job of its own. That stage is not built yet. Where does it run now?

## Answer

Benjamin chose "A step in the plan job"; the agent recommended the same (dialog, 2026-12-09).

## Options

- **A step in the plan job.** One more step in "The plan of this run", which already has the whole history and the
  install: about ten seconds and no new runner. It moves with the plan when check-selection's stage lands.
- **A job of its own.** A separate job with its own checkout and install, about a minute of runner time on every
  pull request. Easier to rename or remove, but one more job on every run.
- **Wait for check-selection step 2.** Build the report flag now and wire it into CI only once the plan stage
  exists. The week of reports starts later.

Recommended: the first, because the plan job already holds what the check reads, and the report must start its week
before the check can enforce.

## Reversing it

Move the step into a job of its own, or into the plan's stage once check-selection builds it. The command does not
change.
