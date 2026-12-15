---
type: Decision
title: "Defer the local-run waste line and Relevance.rules.ts unmapped-job cleanup until after step 6"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance#6
options:
  - "Keep no local-run line until after Step 6's post-Step-3 reading, and leave Relevance.rules.ts untouched for now — Step 1's 15.8% predates Step 3's task-input narrowing and Step 5's local first-stage rollout, and holding code changes keeps the Dec 15–22 window clean."
  - "Keep no local-run line yet, but land a small Relevance.rules.ts hygiene PR ignoring 0-minute skipped matrix placeholders and nightly/advisory jobs — makes Monday's weekly ci-relevance issue cleaner without touching CI selection rules."
  - "Set a 10% local-run line now (matching CI's 10% line) and land the Relevance.rules.ts hygiene PR — establishes the local target immediately alongside clean weekly report notes."
recommended: "Keep no local-run line until after Step 6's post-Step-3 reading, and leave Relevance.rules.ts untouched for now — Step 1's 15.8% predates Step 3's task-input narrowing and Step 5's local first-stage rollout, and holding code changes keeps the Dec 15–22 window clean."
answer: "Keep no local-run line until after Step 6's post-Step-3 reading, and leave Relevance.rules.ts untouched for now — Step 1's 15.8% predates Step 3's task-input narrowing and Step 5's local first-stage rollout, and holding code changes keeps the Dec 15–22 window clean."
---

# Defer the local-run waste line and Relevance.rules.ts unmapped-job cleanup until after step 6

## Question

[goals/check-relevance/SPEC.md](../../../goals/check-relevance/SPEC.md) leaves local runs without a waste line until
Benjamin sets one from a week's report. Step 1's local report (`2026-12-08` to `2026-12-15`,
[step 1 local week](../../../goals/check-relevance/history/2026-12-15-step-1-local-week.md)) measured `135` judged runs
(`72.6` task min, `11.5` min / `15.8%` not reached, mostly `9.1` min from `task inputs wider than the change` prior to
Step 3). Separately, Step 5's live rehearsal showed cosmetic `not in the table: A night made red on purpose, matrix.name,
Fallow, A red night opens its issue` notes (`0` irrelevant minutes) in `ci relevance`. What should we do before Step 6?

## Answer

Benjamin chose to keep no local-run line until after Step 6's post-Step-3 reading and leave `Relevance.rules.ts` untouched
for now; the agent recommended the same (`dialog`, 2026-12-15).

- No local waste threshold is set from the pre-Step-3 baseline (`15.8%`); a local line waits until Step 6 reads a full
  post-Step-3 / post-Step-5 week with `bun run beep ci relevance --local`.
- Do not modify `packages/tooling/tool/cli/src/commands/Ci/Relevance.rules.ts` during the Dec 15–22 window; any cleanup
  for 0-minute skipped `matrix.name` or nightly/advisory placeholder notes waits until after Step 6 closes.

## Rationale

Both Step 3's task-input narrowing and `check-selection` Step 5's local first-stage narrowing landed on `2026-12-15`,
so Step 1's pre-change local week does not reflect steady-state local waste. Holding CLI code changes keeps the
Dec 15–22 measurement week undisturbed.

- **Rejected — Land `Relevance.rules.ts` hygiene PR now:** Triggers a full CLI code PR during the measurement week solely
  for zero-minute cosmetic row notes.
- **Rejected — Set a 10% local-run line now:** Sets a target from pre-Step-3 data before measuring what local waste
  remains once local runs narrow to the first stage and updated `turbo.json` inputs.

## How to reverse

Record a new answered decision setting the local waste line once Step 6's `ci relevance --local` week is read (or fixing
`Relevance.rules.ts` unmapped-job notes afterward).
