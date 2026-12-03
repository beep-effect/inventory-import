---
type: History
title: "ci-speed: seen on CI after steps 18 to 20, 2026-12-03"
description: "Each step's own pull-request run, read from GitHub's job times and turbo's summaries: the laws' longest first, the slow job's longest files first, and the fold and the sample of mutants on runners of their own."
date: 2026-12-03
---

# Seen on CI after steps 18 to 20

Read on 2026-12-03 with `gh run view --json jobs` and the `turbo-runs-*` artifacts. A job's time is its own start to
end, without the time it waited for a runner. Each step has the runs before it that the step was planned on, and the
pull-request runs after it.

## Step 18: the longest root laws first (#832, merged as de5cced9)

`check laws` starts `promises:check` and `dual:check` in a turbo run of their own, beside one of the rest.

| Run | Laws step | Laws job | `promises:check` | The rest | Tasks' time added up |
| --- | ---: | ---: | --- | ---: | ---: |
| 47092943797 (before) | 249 s | 281 s | started 55 s in, 192 s | in one run with it | 1,900 s |
| 47096197460 (before) | 196 s | 222 s | started 11 s in, 182 s | in one run with it | 1,579 s |
| 47096877887 (before) | 243 s | 271 s | started 55 s in, 186 s | in one run with it | 1,838 s |
| 47108027681 (#832) | 197 s | 225 s | started at 0, 196 s; `dual:check` 150 s | 72 laws, 187 s | 1,808 s |
| 47111434282 (#840) | 337 s | 360 s | started at 0, 335 s; `dual:check` 251 s | 76 laws, 313 s | n/a |

The runner kept both records: two `turbo-runs-laws` files in each run, and the failure summary of #840's run named its
own two failing laws (`comment-paths:check` and `provenance:check`, main's own red of that hour). The step is now
`promises:check`'s own time, not its start: up to 50 s less where it started late. In #840's run every task took about
1.7 times as long, and the job has four more laws (two came with doc-standard step 8). The laws job was already under
420 s on the runs where it is the longest, the documents-only ones, so this step does not move the median longest job.

## Step 19: the slow job's longest files first (#828, merged as 4a144da5)

`test:slow` runs `vitest.slow.config.ts`, which starts `WriteLimits`, `Stack`, `WaitedRows` and `Rematch` first.

| Run | Slow job | `@inventory/app#test:slow` | The app's files added up | Task over files |
| --- | ---: | ---: | ---: | ---: |
| 47092943797 (before) | 504 s | 368 s | 613 s | 0.60 |
| 47096197460 (before) | 745 s | 581 s | 895 s | 0.65 |
| 47096877887 (before) | 700 s | 606 s | 869 s | 0.70 |
| 47104806144 (#828) | 619 s | 531 s | about 796 s | 0.67 |
| 47108027681 | 541 s | 451 s | about 780 s | 0.58 |

The order holds (WriteLimits and Stack each start on a worker, checked locally), but two runs after are inside the
spread of the three before: the two workers do not reach twice one worker on these runners however the files are
ordered. Not shown to cut the job; the row stays `doing`. What is left is a third worker or a second runner for the
slow tests, each its own step.

## Step 20: the fold and the sample of mutants on runners of their own (#840, merged as 22afe7d9)

The job "The model against the review region, and a sample of its mutants" became two jobs of the `model` matrix:
"The model against the review region" and "A sample of the models' mutants".

| Run | Job(s) | `catalog-web#fold` | `catalog-domain#mutants:sample` | A fold under 600 s? |
| --- | --- | ---: | ---: | --- |
| 47092943797 (before, cold) | one, 474 s | 334 s | 363 s | yes |
| 47098286641 (before, cold) | one, 825 s | 649 s | 590 s | no: two properties at 600 s |
| 47104794681 (before, cold) | one, 863 s | 670 s | 624 s | no: two properties at 600 s |
| 47106491114 (main, 450432ab, cold) | one, 870 s | failed | 633 s | no: two properties at 600 s |
| 47111434282 (#840, cold) | fold 284 s; sample 295 s | 248 s | 147 s | yes |

Both ran cold (every task a miss: the pull request changes the tooling package). A pull request's `ci.yml` run is now
12 jobs, one more.

## The longest job now

On the two newest pull-request runs: 47108027681, "Check, test and build (all but the two longest)" 640 s, with the
shared fold job beside it at 663 s; 47111434282, the slow job 559 s and `rest` 551 s. With the fold apart, the slow
job and `rest` set the longest job, both above 420 s. A median over many runs after step 20 is still to be read.
