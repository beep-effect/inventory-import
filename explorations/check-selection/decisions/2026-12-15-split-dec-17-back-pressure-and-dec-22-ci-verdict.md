---
type: Decision
title: "Split tracks: back-pressure steps 0–2 start 2026-12-17, ci-plan step 5 aligns with check-selection and check-relevance step 6 on ~2026-12-22"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/ci-plan#5
supersedes:
  - "explorations/ci-sharding/decisions/2026-12-10-step-5-waits-for-the-seven-day-green-window#the 2026-12-17 end date for step 5's seven-day green window"
options:
  - "Split tracks: start back-pressure Steps 0–2 on 2026-12-17, and align ci-plan Step 5 with check-selection & check-relevance Step 6 on ~2026-12-22 — captures edit-stage backpressure immediately after Step 0 closes while judging all three hosted CI goals once on a clean post-Dec-15 week (saving ~3,300 census API calls and reflecting Step 3/4/5 runner savings before any EC2 overflow choice)."
  - "Keep ci-plan Step 5 on 2026-12-17 as decided alongside back-pressure Steps 0–2, then run check-selection & check-relevance Step 6 on ~2026-12-22 — strictly preserves the Dec 10 decision date, even though Dec 10–17 mixes pre- and post-Dec-15 CI rules and includes today's red night."
  - "Start coding back-pressure Step 2 now on a feature branch (holding merge until 2026-12-17) and align ci-plan Step 5 to ~2026-12-22 — prepares the 7 by-file edit laws ahead of Dec 17 without contaminating Step 0's edit record, though it builds before Dec 17's edit-call memory ceiling decision."
  - "Hold all four goals (including back-pressure Steps 2–4) until ~2026-12-22 — closes the three CI-selection goals cleanly first, delaying edit-stage law backpressure by ~5 days."
recommended: "Split tracks: start back-pressure Steps 0–2 on 2026-12-17, and align ci-plan Step 5 with check-selection & check-relevance Step 6 on ~2026-12-22 — captures edit-stage backpressure immediately after Step 0 closes while judging all three hosted CI goals once on a clean post-Dec-15 week (saving ~3,300 census API calls and reflecting Step 3/4/5 runner savings before any EC2 overflow choice)."
answer: "Split tracks: start back-pressure Steps 0–2 on 2026-12-17, and align ci-plan Step 5 with check-selection & check-relevance Step 6 on ~2026-12-22 — captures edit-stage backpressure immediately after Step 0 closes while judging all three hosted CI goals once on a clean post-Dec-15 week (saving ~3,300 census API calls and reflecting Step 3/4/5 runner savings before any EC2 overflow choice)."
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date#the three CI goals are judged on one clean seven-day week"
---

# Split tracks: back-pressure steps 0–2 start 2026-12-17, ci-plan step 5 aligns with check-selection and check-relevance step 6 on ~2026-12-22

## Question

Across the four active CI-efficiency goals ([ci-plan](../../../goals/ci-plan/PLAN.md),
[check-selection](../../../goals/check-selection/PLAN.md),
[check-relevance](../../../goals/check-relevance/PLAN.md), and
[back-pressure](../../../goals/back-pressure/PLAN.md)), `ci-plan` Step 5 (seven-day green census verdict) and
`back-pressure` Steps 0–1 (the Dec 10–17 before-week and Junie quota reset) both reach `2026-12-17`. However,
`check-selection` Steps 4–5 and `check-relevance` Steps 2–5 landed mid-window on `2026-12-15`, and `main` had a red
night on `2026-12-15` (run `49614578506`, `Fallow similar code review`). Meanwhile, `back-pressure` Step 2 (moving the
seven proved by-file laws in `LawsByFile.task.ts` into `hook edit`) touches only local edit hooks, not hosted CI
selection rules. How should we sequence `2026-12-17` vs `~2026-12-22`?

## Answer

Benjamin chose to split tracks: start `back-pressure` Steps 0–2 on `2026-12-17`, and align `ci-plan` Step 5 with
`check-selection` Step 6 and `check-relevance` Step 6 on `~2026-12-22`; the agent recommended the same (`dialog`,
2026-12-15).

- **Local back-pressure track (`2026-12-17`):** Close `back-pressure` Step 0's Dec 10–17 before-week reading, run Junie's
  Step 1 proof after its `2026-12-17T00:00Z` quota reset, settle the edit-hook ceiling decision, and proceed into
  `back-pressure` Step 2 (`7` by-file laws at the edit stage).
- **Hosted CI verdict track (`~2026-12-22` / `2026-12-16` through `2026-12-23`):** Measure `ci-plan` Step 5,
  `check-selection` Step 6, and `check-relevance` Step 6 together on one clean post-Dec-15 week (`2026-12-16`–`2026-12-23`
  covers seven full days after Dec 15's merges and provides matching Wed/Sun/Wed days `2026-12-16`, `2026-12-20`, and
  `2026-12-23` against `check-relevance` Step 0's three-day baseline). Partially supersedes
  [2026-12-10-step-5-waits-for-the-seven-day-green-window](../../../explorations/ci-sharding/decisions/2026-12-10-step-5-waits-for-the-seven-day-green-window.md)
  only on its `2026-12-17` end date, leaving its overflow-pool holding rule intact.

## Rationale

Measuring `ci-plan` Step 5 on `2026-12-17` would read a mixed pre-/post-Dec-15 week that includes red-night runs and
waste ~3,300 GitHub core census calls before `check-selection` Step 4–5 and `check-relevance` Step 2–5 runner reductions
settle. Aligning all three hosted CI goals on the first full clean week avoids a duplicate census and evaluates any EC2
overflow question on actual steady-state queue times, while advancing `back-pressure` Steps 0–2 immediately on `2026-12-17`
requires no hosted selection changes.

- **Rejected — Keep `ci-plan` Step 5 on `2026-12-17`:** Mixes pre- and post-Dec-15 selection rules and red-night noise into
  the overflow verdict and spends an extra seven-day census.
- **Rejected — Start coding `back-pressure` Step 2 before `2026-12-17`:** Builds before Benjamin's `2026-12-17` edit-hook
  memory ceiling decision from Step 0's full week.
- **Rejected — Hold all four goals until `~2026-12-22`:** Delays edit-stage law backpressure unnecessarily when local work
  does not disturb hosted CI selection metrics.

## How to reverse

Record a new answered decision changing either track's target window (`2026-12-17` or `~2026-12-22`).
