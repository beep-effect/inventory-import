---
type: History
title: The scheduled review and three days of edit delivery
description: Both pilot receipts match main. The review fell short of fourteen days and the first pressure window crossed changes in check placement.
---

# The scheduled review and three days of edit delivery

## Pilot receipts

At `235680fd210f600e13518ecaa84ca3c9059d96bb`, both
`bun run beep goals evidence workflow-table` and `bun run beep goals evidence take-back-agreement`
returned success with empty problem lists. The [verification job](https://github.com/beep-effect/inventory-import/actions/runs/50572835881/job/156048722606)
ran on that same main revision, attempt 1, tree `b4b885ca935e4ef0d946bb9c463f21efd2eabc60`.
The [enrollment controls](2026-12-15-enrollment.md), [service comparisons](2026-12-15-service-agreement.md)
and [invalidation cases](2026-12-16-main-receipts.md) establish different parts of the first
three claims. Local reruns passed 40 workflow tests, six GoalEvidence tests and twelve GoalDone tests.

## Proposal outcomes

The [December 20 scheduled review](../../agent-loop/history/2026-12-20-scheduled-review.md)
reached the published record. It stopped before judging any of the 198 linked merges.
No proposal exists to follow. Check the next weekly run on December 27 at 03:20 UTC.
Keep the [earlier rates](2026-12-16-live-rates.md) separate from proposal outcomes.

## First useful replies

On DankStation at 03:35:41 UTC on December 21, I ran the following at `235680fd21`.

```sh
bun run beep check pressure --since 2026-12-18T00:00:00Z --until 2026-12-21T00:00:00Z --json
```

The census completed with weekly status `DifferentDuration`. Of 264 diagnostics, 12 were
useful, zero generic and 252 unknown. Each row below had zero generic or unknown replies.

| Harness | Check | Useful | Median (ms) | p90 (ms) |
| --- | --- | ---: | ---: | ---: |
| Claude Code | defaults | 3 | 10,325 | 13,812 |
| Claude Code | shapes | 1 | 15,149 | 15,149 |
| Claude Code | test-asserts | 1 | 2,048 | 2,048 |
| Codex | defaults | 3 | 7,409 | 13,818 |
| Codex | shapes | 3 | 12,092 | 12,568 |
| Codex | test-asserts | 1 | 1,200 | 1,200 |

Only the two `test-asserts` replies counted as useful late diagnostics. Another 155 late
diagnostics remained unknown. Across 231 edit calls, p95 duration was 15,514 ms.
The three recorded hook digests covered 152, 32 and two calls respectively, with p95
process peaks of 1,915,711,488, 1,876,115,456 and 1,301,061,632 bytes. Another 45 calls
lacked a digest. Each measured version exceeded the 1 GiB ceiling.

The clone retained calls back to December 9. During the proposed first week the hook
added individual document checks at `f05b3f9931` and Python syntax checks at `45c5f9fe68`.
Restart at the first UTC midnight after placement stabilizes. Require seven days of retained
calls, a matched replay and repair against the full check, then another seven days after
moving the selected check. These three days cannot establish a speedup.
