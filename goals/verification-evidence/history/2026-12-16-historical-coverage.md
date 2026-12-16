---
type: History
title: Comparing refusal counts across the Fleet rollout
description: How the December 16 records support a count of refusing checks and where the timing evidence stops.
---

# Comparing refusal counts across the Fleet rollout

[Step 7](../PLAN.md) needs the same check to count once in the ranking even if its name
changed during the week. Each failure still counts separately.

## One check, two job names

The [December 15 job](https://github.com/beep-effect/inventory-import/actions/runs/49606071175/job/152764927406)
ran as `The root laws`. The [December 16 job](https://github.com/beep-effect/inventory-import/actions/runs/49714803140/job/153144747117)
ran as `Fleet / The root laws`. At `745d67c282` a replay of the two names and completion times
through `reportOf` gave each name one of two failures. The late check lookup already treated
them as the same check, but the ranking and timing groups used GitHub's display names.

The [report](../../../packages/tooling/tool/cli/src/commands/Check/Pressure.task.ts) now uses
the same name as the CI census for both groups. It still looks up a delivery by the full name
and end time. The focused replay counted two of two failures under `The root laws` and two
unknown write times. A second replay with the same end time and separate deliveries kept both
delivery times distinct. Neither case supplied a latency sample.

The [regression](../../../packages/tooling/tool/cli/test/Pressure.test.ts) also checks repeated
sends and an unreachable recipient. Run it with
`bun run --cwd packages/tooling/tool/cli test:second Pressure.test.ts`.

## How much history can count

On December 16 at 10:20 UTC the DankStation clone held 5,157 edit records from December 9
through 16. Counting by the UTC date of each call gave the following totals.

| December | Calls | With diagnostic timing |
| --- | --- | --- |
| 9 | 797 | 0 |
| 10 | 1,161 | 0 |
| 11–12 | 0 | 0 |
| 13 | 6 | 0 |
| 14 | 0 | 0 |
| 15 | 2,507 | 9 |
| 16 | 686 | 48 |

All 57 timed records named existing edit checks. None named a late check. All predated the
[forwarding repair](2026-12-16-forwarded-replies.md). Missing days tell us nothing about
work in other clones. The [Witness tool record](../../../packages/foundation/modeling/agent-record-model/src/Witness.schema.ts)
has one call timestamp. It cannot independently reconstruct both the edit and delivery times.
Keep the historical failures for prioritizing checks and replaying mistakes.

For each [comparison week](2026-12-15-diagnostics.md#which-weeks-can-qualify), record the clone,
hook revision and check placement at the start and end. Check the dates covered by both files
before accepting a window. The [record writer](../../../packages/tooling/tool/cli/src/commands/Hook/EditRecords.service.ts)
rotates after 2 MiB and replaces the previous archive. A complete CI census alone cannot show
that a clone retained the whole week.
