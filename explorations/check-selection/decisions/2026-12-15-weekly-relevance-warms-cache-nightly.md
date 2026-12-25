---
type: Decision
title: "The weekly relevance report warms its cache nightly before Monday's report"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance#5
options:
  - "Warm census/relevance cache nightly and emit Monday 7-day report"
  - "Monday-only 3-day sample under GITHUB_TOKEN"
  - "Monday 7-day read with a dedicated 5,000/hr token secret"
recommended: "Warm census/relevance cache nightly and emit Monday 7-day report"
answer: "Warm census/relevance cache nightly and emit Monday 7-day report"
superseded_by:
  - "explorations/ci-sharding/decisions/2026-12-24-the-relevance-report-is-read-in-short-steps#the budget of 800 calls"
---

# The weekly relevance report warms its cache nightly before Monday's report

## Question

Cold 7-day `ci relevance` reads cost roughly 30 GitHub core API calls per merged pull request, which would exceed
`GITHUB_TOKEN`'s 1,000/hour limit in a single Monday run. How should `goals/check-relevance` Step 5 run the weekly
report inside nightly `ci.yml`?

## Answer

Benjamin chose "Warm census/relevance cache nightly and emit Monday 7-day report"; the agent recommended the same
(dialog, 2026-12-15).

- Each `03:17 UTC` nightly run in `ci.yml` restores and saves `~/.cache/beep/ci-census` and `~/.cache/beep/ci-relevance`
  via `actions/cache` and runs `ci relevance` incrementally with `--budget 800`, keeping daily API usage under
  `GITHUB_TOKEN`'s 1,000/hour limit with no separate token secret.
- On Mondays (UTC day 1, and when triggered by rehearsal input via `workflow_dispatch`), the job evaluates the 7-day
  report against the 10% irrelevant share and 5-minute documents median targets and opens or updates the `ci-relevance`
  issue when over the line (never blocking merges).

## Reversing it

A new answered decision removing cache warming or changing the weekly schedule/budget in `ci.yml`.
