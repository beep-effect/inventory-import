---
type: History
title: "ci-speed: seen on CI after steps 21 and 22, 2026-12-03"
description: "The app's slow tests in two halves and rest in two halves, each half on a runner of its own: the jobs' times before and after, from GitHub's job times and turbo's summaries."
date: 2026-12-03
---

# Seen on CI after steps 21 and 22

Read on 2026-12-03 with `gh run view --json jobs` and the `turbo-runs-*` artifacts. A job's time is its own start to
end, without the time it waited for a runner. Turbo's time is the `--summarize` record's start to end.

## Step 21: the app's slow tests in two halves (#857, merged as a37885fc)

`SLOW_SHARD` deals the app's slow files from the longest-first order, one to each half in turn. The first half runs
with the other packages' slow tests, the live test and the data grid; the second alone.

| Run | Slow job(s) | `@inventory/app#test:slow` |
| --- | --- | --- |
| 47096877887 (before) | one, 700 s | 606 s |
| 47104806144 (before) | one, 619 s | 531 s |
| 47108027681 (before) | one, 541 s | 451 s |
| 47113982590 (before) | one, 658 s | 500 s |
| 47118714931 (#857) | first 411 s; second 201 s | 259 s (started at 59 s); 173 s |
| 47119814493 (#859, main and #857 merged in) | first 398 s, red on `@beep/d1`; second 223 s | 255 s (started at 59 s); 189 s |

The red in 47119814493 is `DrizzleCheck.slow.test.ts` in `@beep/d1` ("an Option stored as NULL takes NULL and what
its value takes, in a column named order", a property falsified after 31 runs), which this step does not touch. The
first half's app task starts at 59 s because the other packages' slow tests take the two slots first; the half still
ends under 420 s.

## Step 22: rest in two halves (#859, merged as 75577da1)

One runner takes the CLI and the catalog's domain; the other every package but those two and catalog-web, and keeps
the old name, "Check, test and build (all but the two longest)".

| Run | Job(s) | Turbo | The two longest tests |
| --- | --- | ---: | --- |
| 47096877887 (before, cold) | one, 551 to 640 s on recent runs | 523 s | `repo-cli#test` 250 s from 15 s; `catalog-domain#test` 261 s from 224 s |
| 47111434282 (before, cold) | one | 523 s | 273 s from 7 s; 244 s from 202 s |
| 47119814493 (#859, 100 of 128 tasks ran) | the CLI and catalog-domain 199 s; the others 315 s | 172 s; 282 s | 171 s and 159 s, both from 1 to 7 s, side by side |

## The longest job now

On 47119814493: the search of the model 393 s, the slow job's first half 398 s, the root laws 365 s, the others' half
of `rest` 315 s. On 47118714931: the slow job's first half 411 s, `rest` (before step 22) 328 s, two reviewers 325 s.
A pull-request run is now 14 jobs. The median over many green runs after both steps is still to be read; main was red
at the time (the `@beep/d1` property above and `dual:check` on `HostBudget.service.ts`), so green pull-request runs
wait on main's mend.
