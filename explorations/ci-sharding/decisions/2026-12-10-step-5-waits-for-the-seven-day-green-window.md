---
type: Decision
title: "Step 5 waits for the seven-day green window before judging the 15-minute objective or overflow"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep the seven-day green window"
  - "Judge now and join the overflow pool"
  - "Judge now without overflow"
  - "Judge after 24 green hours"
recommended: "Keep the seven-day green window"
answer: "Keep the seven-day green window"
decides: goals/ci-plan#5
superseded_by:
  - "explorations/check-selection/decisions/2026-12-15-split-dec-17-back-pressure-and-dec-22-ci-verdict#the 2026-12-17 end date for step 5's seven-day green window"
  - "explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date#the seven-day green window"
---

Benjamin chose "Keep the seven-day green window"; the agent recommended the same.

`SPEC.md` states that step 5 judges the 15-minute p95 objective and whether to join `beep-effect`'s EC2 overflow pool
over a week of green `ci.yml` runs after step 3b (`2026-12-09` through `2026-12-17`). A census covering the hours
after step 4's second round landed (`bun run beep ci census --since "2026-12-09T16:35:02Z" --until "2026-12-10T06:55:57Z" --budget "250"`)
counted 587 first-attempt runs (420 `pull_request`, 100 `merge_group`, 67 `push`, with 1 failed push from the red-night
rehearsal `#1535`). In that multi-goal merge burst, queue waits pushed required-name p95 well past 900 s (`2,721 s` /
`2,573 s` on `pull_request`, `2,043 s` / `1,669 s` on `merge_group`, `2,080 s` / `1,571 s` on `push`) while runner-saving
cuts in `check-selection` and `check-relevance` were still in progress.

What was chosen:

- Step 5 remains `todo` and `ci-plan` stays `active` until a seven-day green window ends on or after `2026-12-17`.
- No EC2 overflow runner spend is authorized on the basis of the `2026-12-09` to `2026-12-10` burst census; the
  overflow question goes to Benjamin with the seven-day census if required names still exceed 15 minutes at p95.

Not chosen:

- **Judge now and join the overflow pool.** Commits ongoing EC2 runner spend before the full week's steady-state queue
  wait and neighbouring runner reductions are measured.
- **Judge now without overflow.** Declines overflow on an hours-long burst window instead of the agreed seven-day sample.
- **Judge after 24 green hours.** Shortens the seven-day measurement window specified in `SPEC.md`.
