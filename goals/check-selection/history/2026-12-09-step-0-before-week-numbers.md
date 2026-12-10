---
type: History
title: check-selection step 0, the before week's numbers
description: The tables bun run beep ci census-pulls printed for 2026-12-01 to 2026-12-08, how the read went and what the numbers do not say.
---

# Step 0: the numbers of the "before" week

The window is 2026-12-01T00:00:00Z to 2026-12-08T00:00:00Z, read on 2026-12-09 from a checkout of `main`. What each
count is stands in the [method](2026-12-05-step-0-before-week.md).

## What was printed

```text
ci.yml runs made from 2026-12-01T00:00:00Z to 2026-12-08T00:00:00Z
3,609 completed runs read, every event, each at its latest attempt; 36 earlier attempts not read, so their jobs are not counted.
1,018 pull requests read; 946 merged in this window. Each "per merged" figure is a ratio over the window: every run in it, whether its pull request merged or not, over the 946 merged.
Billed job-minutes: each job that started and ended and was not skipped, its length rounded up to a whole minute; a cancelled job that started counts.

Runs and billed job-minutes by event
Event         Runs   Cancelled  Billed min  Min in cancelled  Runs/merged  Cancelled/merged  Min/merged  Cancelled min/merged
pull_request  2,307  901        110,476     39,669            2.4          1                 116.8       41.9
merge_group   421    84         25,474      3,575             0.4          0.1               26.9        3.8
push          881    440        33,649      4,643             0.9          0.5               35.6        4.9
other         0      0          0           0                 0            0                 0           0
all           3,609  1,425      169,599     47,887            3.8          1.5               179.3       50.6
```

## How the read went

The window needed 3,698 calls to GitHub, more than half of the hourly quota, so the guard refused it whole. A first
pass with `--budget 2400` read and kept the jobs of 2,311 runs; a second pass after the quota's reset read the other
1,298 and printed the tables. The second pass reported 1,884 runs read from the cache, not 2,311, and made 1,814
calls. The difference was not looked into.

## What the numbers do not say

- 901 of the 2,307 `pull_request` runs were cancelled and are unanswered: the times are of the 1,184 code runs and
  197 documents runs that reached both gates.
- The week held 946 merged pull requests, many lanes pushing at once. A quieter week gives fewer cancelled runs for
  each merged pull request, so the "after" week is compared on the same counts with its own volume beside them.
- 36 earlier attempts of rerun runs were not read, and 28 reruns are left out of the times.
- The admin drain of 2026-12-09 is after the window.
