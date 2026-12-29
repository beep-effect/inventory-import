---
type: Decision
title: "Keep back-pressure, commit-record, and alchemy-off-the-pin held until their gates clear"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep all three held until their gates clear (back-pressure on 2026-12-17, commit-record after a post-fix week, alchemy-off-the-pin after reference-grade) -- Avoids packages/tooling/tool/cli merge conflicts right now, keeps back-pressure's before-week clean, and avoids bun.lock churn."
  - "Start back-pressure Step 2 now and keep alchemy-off-the-pin and commit-record held -- Move by-file laws into beep hook edit early for faster agent feedback, accepting merge coordination in packages/tooling/tool/cli alongside #1910/#1912/#1931/#1933."
  - "Start back-pressure Step 2 and waive the hold on alchemy-off-the-pin -- Migrate Alchemy off vendor/alchemy in parallel now despite bun.lock overlap with alchemy-domain-uptake and Wave D."
recommended: "Keep all three held until their gates clear (back-pressure on 2026-12-17, commit-record after a post-fix week, alchemy-off-the-pin after reference-grade) -- Avoids packages/tooling/tool/cli merge conflicts right now, keeps back-pressure's before-week clean, and avoids bun.lock churn."
answer: "Keep all three held until their gates clear (back-pressure on 2026-12-17, commit-record after a post-fix week, alchemy-off-the-pin after reference-grade) -- Avoids packages/tooling/tool/cli merge conflicts right now, keeps back-pressure's before-week clean, and avoids bun.lock churn."
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-29-alchemy-off-the-pin-is-removed#alchemy-off-the-pin runs after reference-grade"
---

# Keep `back-pressure`, `commit-record`, and `alchemy-off-the-pin` held until their gates clear

I chose; the agent recommended the same.

## Question

[goals/back-pressure](../goals/back-pressure/PLAN.md) Step 0's before-week and Step 1's Junie JetBrains credit reset both reach completion on 2026-12-17 while Step 2 (moving by-file laws into `beep hook edit`) could theoretically start early; [goals/commit-record](../goals/commit-record/PLAN.md) Step 7 awaits a clean post-fix week of hook telemetry; and [goals/alchemy-off-the-pin](../goals/alchemy-off-the-pin/PLAN.md) remains held behind [goals/reference-grade](../goals/reference-grade/PLAN.md). How should these three proceed?

## Answer

Keep all three held until their gates clear (back-pressure on 2026-12-17, commit-record after a post-fix week, alchemy-off-the-pin after reference-grade) -- Avoids packages/tooling/tool/cli merge conflicts right now, keeps back-pressure's before-week clean, and avoids bun.lock churn.

## Rationale

Holding `back-pressure` until 2026-12-17 preserves an uncontaminated Step 0 before-week baseline and avoids merge contention in `packages/tooling/tool/cli` alongside `#1910`, `#1912`, `#1931`, and `#1933`; holding `commit-record` Step 7 gathers genuine post-fix `prepare-commit-msg` compliance before enforcement; and keeping `alchemy-off-the-pin` behind `reference-grade` avoids `bun.lock` and vendor churn while `alchemy-domain-uptake` and Wave D land.

- **Rejected — Start `back-pressure` Step 2 early:** Risks polluting the pre-intervention measurement window and introduces avoidable churn in `packages/tooling/tool/cli`.
- **Rejected — Also waive the hold on `alchemy-off-the-pin`:** Creates unnecessary `bun.lock` and Alchemy dependency conflicts with active feature lanes.

## How to reverse

Launch any of the three goals through the orchestrator once its stated date or prerequisite gate clears.
