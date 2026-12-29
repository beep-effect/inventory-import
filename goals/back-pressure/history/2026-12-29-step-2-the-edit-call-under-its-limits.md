---
type: History
title: "Step 2, the edit call under its two limits"
description: "Calls of four hook versions from December 25 to 29 against 5 seconds and 1 GiB at the 95th percentile, how many calls passed 5 seconds, and what the reading does not prove."
---

# Step 2, the edit call under its two limits

[Step 2](../PLAN.md) puts every law that can judge one file into the edit stage. The laws were in place, and
`bun run check` refuses a law of that list that the edit stage leaves out. What was missing was the cost: at most
5 seconds and 1 GiB, each
[at the 95th percentile of one hook version](../../../explorations/check-selection/decisions/2026-12-17-the-edit-call-ceiling-is-read-at-the-95th-percentile.md),
over at least 20 calls.

**Both limits are met.** Version `e0cba2a014` meets them over 2,852 calls. So do the three newer versions with at least 20
calls.

## The reading

```sh
bun run beep check pressure --since 2026-12-25T08:00:00Z --until 2026-12-29T12:20:00Z --budget 12 --json
```

It read the edit record of DankStation, where one call is one file. The CI half of the report was partial (80 runs
unread), which does not touch these numbers.

| Hook version | Calls | First and last call (UTC) | Time p95 | Memory p95 | Highest peak | Calls of 5 s or more |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| `e0cba2a014` | 2,852 | December 25 08:11 to December 29 10:30 | 2,136 ms | 245 MiB | 334 MiB | 32 (1.1%) |
| `f071be5f1d` | 29 | December 29, 10:39 to 10:51 | 1,106 ms | 234 MiB | 240 MiB | 0 |
| `0aec7b8a8f` | 29 | December 29, 10:57 to 12:00 | 961 ms | 252 MiB | 261 MiB | 0 |
| `75031e02d1` | 42 | December 29, 12:00 to 12:11 | 1,264 ms | 272 MiB | 277 MiB | 0 |
| Limit | at least 20 | | 5,000 ms | 1,024 MiB | | |

The command prints the 95th percentiles. The last two columns were counted from the same record. No call of these four
versions reached 1 GiB.

- The slowest call of `e0cba2a014` took 13,935 ms. All 32 slow calls were on `.ts` or `.tsx` files, and 20 of them fell
  between 12:00 and 15:00 UTC on December 25. The record does not say why.
- Its 2,180 calls on `.ts` and `.tsx` files, the costly ones, had a p95 of 2,342 ms and 247 MiB.
- The version before it, `fcd63ba1d1`, was
  [over both limits](2026-12-25-the-schema-hint-left-to-ci.md) at 6,173 ms and 1,611 MiB in its first four hours.
  `e0cba2a014` leaves the schema ownership hint to CI. The three newer versions also
  [list the repository's files once](2026-12-29-step-8-measurements.md).

## What it does not prove

- **The version on `main` at `43d403f777`.** That is `257fd785d4`, with 6 calls when this was written and none on a
  `.ts` file. A new version is judged on 20 calls of its own.
- **Every machine and harness.** The record is DankStation's. Of the 2,852 calls, 2,820 came from Claude Code and 32
  from Codex. The three newer versions have calls from Claude Code only.
- **The machine's load.** The record does not hold it, so a slow call cannot be tied to other work.
- **Files a command changed after it moved to the background.** From December 25 at 04:18 UTC until December 29 at 08:58 UTC
  those never reached the hook ([PLAN](../PLAN.md#blocker)), so they are not among these calls.
- **The type-check server's memory.** It is a process of its own with its own limit, and is not in a call's peak. The
  acceptance line that asks for both stays open.
