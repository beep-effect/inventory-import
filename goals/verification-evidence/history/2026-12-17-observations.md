---
type: History
title: What the December 17 refusal counts can establish
description: The first full census has no timed late replies. Both pilot receipts match main and the weekly review has yet to produce a proposal.
---

# What the December 17 refusal counts can establish

[Step 7](../PLAN.md) still needs both weeks. At `21b0e21f00`, the DankStation clone ran

```sh
bun run beep check pressure --since 2026-12-10T00:00:00Z --until 2026-12-17T00:00:00Z --json
```

At 00:07:48 UTC on December 17 the report marked the census complete and returned
`NoUsefulLateReplies`. It read the runs available then. Runs finishing later can change
the counts. The [earlier partial reading](../../back-pressure/history/2026-12-14-step-0-week-so-far.md)
overlaps this one. Do not add them together.

The report counted 922 refusals by edit laws and 4,259 CI failures. All 2,324 late
refusals came from CI. Delivery was known for 966, the originating edit time for none.
The root laws accounted for 321 late refusals, similar code review for 306 and the
configuration and schema job for 299. These job counts help select failures to replay.
They cannot tell us which individual law cost agents the most time.

## Historical coverage

The clone retained 1,161 calls on December 10, six on December 13, 2,507 on December 15
and 1,948 on December 16. The other three dates had no records. Nine calls on December 15
and 121 on December 16 recorded diagnostic timing. Only 28 of the week's 5,622 calls
identified a hook version. The week spans the [forwarding repair](2026-12-16-forwarded-replies.md).
Missing records cannot establish inactivity or delivery.

Across all checks, 128 first replies had a useful correction, two were generic and
4,817 were unknown. The median of 3,034 ms and p90 of 9,808 ms describe the 128 replies
from checks already at the edit. The [late-check targets](../../back-pressure/SPEC.md)
of 40 seconds and 180 seconds have no measured sample here.

The 95th percentile for all calls was 5,664 ms. Of 419 calls taking at least five
seconds, 368 passed. Of 4,642 recorded process peaks, 163 reached at least 1 GiB.
The largest was 4,309,458,944 bytes. A peak can span several files in a batch.
These figures cannot attribute cost to one law or establish savings from a later change.

## When to start comparing

At `417b0455eb` the [back-pressure plan](../../back-pressure/PLAN.md) still links the
interim reading. The [ceiling decision](../../../explorations/check-selection/decisions/2026-12-14-the-edit-call-ceiling-is-decided-at-the-weeks-end.md)
leaves any change to Benjamin. The [13 edit laws](../../../packages/tooling/tool/cli/src/commands/Hook/EditStage.data.ts)
include none of the [six by-file laws](../../../packages/tooling/tool/cli/src/commands/Check/LawsByFile.schema.ts)
or the historical `comment-paths` law. December 16–23 remains a coverage check.

The [first comparison week](2026-12-15-diagnostics.md#which-weeks-can-qualify) can begin
after the first by-file rollout makes late replies measurable. Record the revision, clone,
checks and harnesses. Verify [log retention](2026-12-16-historical-coverage.md#how-much-history-can-count)
and require seven full days of stable placement with useful late replies. Replay matched
failures and repairs against the full check before moving another high-delay check earlier.
Start the second seven days after that change. Separate common checks from new coverage.

## Pilot receipts

On December 17 both `bun run beep goals evidence workflow-table` and
`bun run beep goals evidence take-back-agreement` reported success with no problems.
The [main job](https://github.com/beep-effect/inventory-import/actions/runs/49945837900/job/153945762071)
ran `bun run beep check verification` on attempt 1. Both source and current main were
`417b0455eb4e80528aae2524f32bc3f2ca7e1d8c`, tree `894fb60da3a3698062600795e04323c09ae1a3c0`.
The five inputs for `workflow-action-journal` and seven for `take-back-split` matched.
Repeat the [freshness check](2026-12-16-main-receipts.md) before closing.

## Proposal outcomes

At the same revision, `bun run beep agents loop-settle beep-effect/inventory-import`
found zero labelled proposals. Rework, explicit reverts and red main each had zero judged
and zero unknown outcomes. There is no prediction to settle. The [December 16 rates](2026-12-16-live-rates.md)
describe a separate cohort.

The [last service run](../../agent-loop/history/2026-12-15-weekly-rework-budget.md) found
at most 69 distinct sessions over 13 days. It skipped rework for 196 linked merges.
The 14-day minimum ruled out a proposal before it counted qualifying cases. The active
timer on dankserver next runs December 20 at 03:20 UTC. If a proposal qualifies and
Benjamin merges it, [settlement](../../agent-loop/history/2026-12-15-settlement.md)
waits for both the prediction date and 30 days after merge.
