---
type: History
title: Hand-built tags are refused at the edit
description: The baseline of first replies, why the tags check was the one to move, its replay on 33 refused pull requests, what it costs, and the reading still to take.
---

# Hand-built tags are refused at the edit

[Step 7](../PLAN.md) asks for a baseline, one late check moved earlier, a replay of at least 20 matched refusals and a
second reading. This page holds the first three. The second reading needs edits made with the new hook, so it can only
start once this change is on `main`.

`tags` refuses a `_tag` that is compared or built by hand. It ran only in CI. It now also runs last in
`bun run beep hook edit`, on the file just written. The CI check stays.

## Baseline

Run on DankStation at 12:36 UTC on December 29. The census was complete.

```sh
bun run beep check pressure --since 2026-12-25T18:00:00Z --until 2026-12-29T12:30:00Z --json
```

| First useful replies | Useful | Generic | Unknown | Median | p90 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Every check | 594 | 0 | 238 | 1,639 ms | 5,186 ms |
| Late checks only | 424 | 0 | 160 | 1,727 ms | 5,132 ms |

By check and harness, the rows with at least three useful replies, none of them with a generic or unknown one:

| Check | Harness | Useful | Median | p90 |
| --- | --- | ---: | ---: | ---: |
| types | Claude Code | 412 | 1,727 ms | 5,132 ms |
| shapes | Claude Code | 102 | 1,401 ms | 4,448 ms |
| defaults | Claude Code | 44 | 1,606 ms | 6,235 ms |
| test-asserts | Claude Code | 7 | 2,646 ms | 5,162 ms |
| native-arrays | Claude Code | 7 | 1,300 ms | 2,137 ms |
| module-headers | Claude Code | 4 | 725 ms | 874 ms |
| die | Claude Code | 3 | 1,228 ms | 6,658 ms |
| empty-checks | Claude Code | 3 | 797 ms | 849 ms |
| types | Codex | 3 | 1,539 ms | 2,131 ms |

All 238 unknown replies are CI jobs, whose write time nobody records. The report names a CI job, never the law that
failed inside it, so the choice below was made from the job logs.

## Which check to move

The logs of 73 failed law jobs (49 runs, December 23 to 26) named these laws most often. No law refused in CI from
18:00 UTC on December 26 to the end of the baseline.

| Law | Jobs | Branches | Can one file decide it? |
| --- | ---: | ---: | --- |
| **tags** | 7 | 6 | Yes, and it has no ledger |
| schema-operations | 5 | 5 | No |
| misused-spread | 5 | 5 | No, it needs the types |
| defaults | 5 | not counted | Already at the edit |
| configs-tests | 5 | 4 | No |
| decision-pointers | 5 | 4 | No |
| clones | 5 | 4 | No |

"No" is the verdict of the [inventory of laws](../../back-pressure/history/2026-12-17-step-4-inventory.md). A wider
sample added 130 of 218 failed jobs from two job names, newest first, back to December 16. It leans towards the laws
those two jobs hold. There `tags` had 33 jobs on 28 branches, `clones` 36 on 24, `docs` 37 on 24, `identity` 32 on 22,
`internals` 29 on 18, `utf8-byte-size` 25 on 14, and `service-shape` and `empty-checks`, both already at the edit, 28 on
19 and 29 on 17. Of the laws that one file decides and the edit did not run, `tags` was the most frequent in both.

## Replay

All 33 failed `tags` jobs were replayed, none of them synthetic: 33 merge commits on 28 branches, from December 16 to
26. Each merge commit that CI had refused was checked out. Three answers were compared by file, line and kind of
mistake: CI's log, the whole check run again, and the check on one file as the edit runs it.

| | Result |
| --- | ---: |
| Places in CI's logs | 134 |
| Places the whole check found | 134, the same ones |
| Places the check on one file found | 134, the same ones |
| Refused files, and how many the edit stage's laws refused as `tags` | 68 of 68 |
| Refused files that no other edit law refused | 53 of 68 |
| Files compared, with every file those pull requests changed | 1,015, no difference |
| Files compared in one whole tree (`fcdde25cf7`) | 6,945, no difference |

The whole check and the edit now share one rule for which files they read. On `8f227c21cc` it selects the same 7,361
files as the list of patterns it replaced.

**When the answer comes.** In CI the refusal came a median of 12.3 minutes after the commit (p90 23.7 minutes, shortest 4.5),
over the 33 jobs. That is from the head's commit time to the end of the job, so the real wait from the write was longer.
At the edit the whole command answered in a median of 0.93 s (p90 1.44 s) over 60 refused files. The targets are 40 s
and 3 minutes.

## Cost

Two throwaway clones of `8f227c21cc`, one with this change, ran the real `hook edit` side by side on the same 60 refused
files (one for each branch and file), with a load average near 50.

| | Before | After |
| --- | ---: | ---: |
| Refused as `tags` | 0 of 60 | 60 of 60 |
| Passed with no refusal at all | 18 of 60 | 0 of 60 |
| Whole command, median and p95 | 947 and 1,556 ms | 927 and 1,511 ms |
| Laws stage, median and p95 | 210 and 356 ms | 229 and 349 ms |
| Hook's own total, median and p95 | 695 and 1,173 ms | 684 and 1,281 ms |
| Peak memory, median and p95 | 208 and 233 MiB | 214 and 242 MiB |

The law adds about 20 ms to the median laws stage and 6 MiB to the median peak. The rest is within the noise of a busy
machine. The step asked to recheck the memory ceiling first: back-pressure
[met both limits](../../back-pressure/history/2026-12-29-step-2-the-edit-call-under-its-limits.md) the same day, at
245 MiB and 2,136 ms at p95 against 1 GiB and 5 s.

## Still open

- **The second reading.** It needs at least 20 new eligible refusals recorded by the hook version that lands with this
  change. Run the baseline's command from the time of the merge. The report now counts a `tags` refusal at the edit as a
  late check, as it does for the other laws that moved.
- **How often `tags` will be the first reply is unknown.** It runs last, so another law that refuses the same file is
  recorded as the first reply. In the replay that was 15 of 68 files.
- **Other machines and harnesses.** The replay and the timing ran on DankStation, with the payload Claude Code sends.
- **Edits that never reach the hook**, such as a file a shell command writes, are still caught only in CI.
