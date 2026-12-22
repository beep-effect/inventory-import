---
type: Plan
title: "ci-speed, plan"
description: The steps of the ci-speed goal in order, what each waits on, what Benjamin does by hand for the cache Worker, and the baseline measured before any change.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; [AUDIT](AUDIT.md) holds the measurements each step rests on.
Status is one of `todo`, `doing`, `done`; `built` is written and passing `bun run check` here, and not yet seen on a
run of CI, which needs a push that is Benjamin's to ask for. The work is on the branch `ci/speed`. The decisions were answered on 2026-11-26 and are in
the exploration's [DECISIONS.md](../../explorations/ideal-architecture/DECISIONS.md), three entries titled "CI speed".

| # | Step | Returns (estimate, of the run) | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Upload `.turbo/runs/*.json` from both jobs; record ten runs as the baseline | nothing; turns every estimate into a number | nothing | done [notes](history/2026-11-29-status-notes.md) |
| 2 | Start the proofs' three long tasks at once: jobs for prove, verify, and fold with mutants:sample; "Proofs and search of the model" stays as the job that waits for them | 1 to 2 min on a full miss alone; about 4 min with step 3 | nothing | done [seen on CI](#seen-on-ci-2026-11-29) |
| 3 | Split the check: `catalog-web:test`; `app:test:slow` with the grid test; everything else; "Check, test and build" stays as the job that waits for them | 3 to 5 min | nothing | done [seen on CI](#seen-on-ci-2026-11-29) |
| 4 | Recover the 8 seeds' failing orderings against the code before each fix, pin them, remove the seed loop; time `catalog-web:test` alone with 2, 3 and 4 Vitest workers and split `Draft.machine.test.ts` by group if workers then share it | 2 to 4 min of the longest task | step 3 for the timing | done [notes](history/2026-11-29-status-notes.md) |
| 5 | Bring the vendored kit into the hash of prove, verify, mutants and mutants:sample; then take `@beep/repo-cli` out of the root's devDependencies, and bring the CLI's source to the tasks that run it through its own `transit`; the hash experiment both ways | the proofs replay on the 12 of 20 merges that touch only the CLI | nothing | done [notes](history/2026-11-29-status-notes.md) |
| 6 | `envMode` strict: each task's `env`, the pass-through list found by running `check:full` until it passes, locally and on a branch's CI | nothing; a condition of step 9 | nothing | done [notes](history/2026-11-29-status-notes.md) |
| 7 | `.dev.vars` out of `build`'s outputs and a check that fails when a build artifact holds one; Node pinned exactly and among the global inputs | nothing; a condition of step 9 | nothing | done [notes](history/2026-11-29-status-notes.md) |
| 8 | Move `Pwned.slow.test.ts` to a task of its own, never cached; give `test:slow` inputs so the rest can replay | 3 to 5 min where the app's closure is unchanged (22 of the last 40 commits) | step 6 | done [seen on CI](#seen-on-ci-2026-11-29) |
| 9 | The Worker: the team's settings declared in `GitHub.stack.ts`; `TURBO_API`, `TURBO_TEAM`, `TURBO_TOKEN` and `TURBO_CACHE` in both jobs (read on a pull request, write on a push to main through the main-only environment, nothing for a fork); `--force` on the check job's tasks on a push to main; the `actions/cache` steps and the key step out of the proofs job; the workstation's lines in `.env.example` | a pull request whose commit passed `bun run check` locally replays those tasks and the proofs; otherwise 2 to 5 min where `bun.lock` is untouched | steps 5 to 8; "By hand" below | dropped [ci-cache](../ci-cache/SPEC.md) |
| 10 | One variable for property run counts in `vitest.shared.ts`, in each task's `env`; 500 for `WaitedRows.property` on a pull request, today's counts in the nightly | about 30 s | step 6 | done [notes](history/2026-11-29-status-notes.md) |
| 11 | Drop `tsc -b` from the app's build if `check` covers it; the CLI's at-scale tests to its slow project; `docs/standards/engineering.md` and CLAUDE.md say what CI now carries; ten runs after, beside the baseline | under a minute together | the rest | done [notes](history/2026-11-29-status-notes.md) |
| 12 | Run the root laws faster: `check laws` starts about 50 commands one after another, 109 s on a documents-only pull request (#204, run 46305908929), the longest about 9 s | about a minute of `rest` on every pull request, if they run side by side | nothing | done ["Step 12"](#step-12-the-laws-on-a-runner-of-their-own) |
| 13 | The proofs back under 7.5 minutes with nothing replayed: the slowest model part takes 520 to 779 s on the runs of 2026-11-29, and `@inventory/catalog-domain#prove` alone 485 to 751 s, against 207 to 344 s for `catalog-model#prove` in "Ten runs after" | the 4 to 5 minutes the proofs now add over the check | nothing: Benjamin chose a whole-number `belowSize` ([decision](../../explorations/ideal-architecture/decisions/2026-11-29-ci-speed-step-13-how-the-proofs-get-back-under-the-limit.md)) | done [seen on CI](#seen-on-ci-2026-12-03) |
| 14 | Two boxes from the experiments, written as they ask: the build artifact's file list with a `.dev.vars` present (step 7 gives counts), and each seed's failing output (step 4 gives a line a seed) | nothing; two acceptance lines | nothing | done ["Step 14"](#step-14-the-two-boxes) |
| 15 | Two test workers in the slow job: the app's slow tests ran their 44 files one after another (602 s of tests in a 676 s task, run 47050687871) on one core of four | about 5 of the slow job's 13 to 17 minutes | nothing | done [notes](history/2026-12-03-slow-two-workers.md) |
| 16 | The fold's three long properties in files of their own, so they run side by side: one file, three properties of 265 to 330 s each in series (928 s, run 47050687871) | about 10 minutes of the fold job, on a change to the catalog's model | nothing | done [notes](history/2026-12-03-fold-side-by-side.md) |
| 17 | The search of the catalog's model (`Catalog.verify.test.ts`, one test, 746 s in run 47050687871): it cannot be split without changing what it searches | up to 10 minutes on a change to the catalog's model | Benjamin: "Needs Benjamin" in the hand-back of 2026-12-03 | done [notes](history/2026-12-03-search-on-pr.md) |
| 18 | The longest root laws first: turbo starts the 74 laws in an order of its own, so `promises:check` (182 to 192 s) started up to 55 s in and ended the laws' step alone (193 to 246 s, runs 47092943797, 47096197460, 47096877887); `check laws` starts it and `dual:check` in a turbo run of their own beside the rest | up to about 50 s of the laws job; the job is the longest only on documents-only runs, already under 420 s | nothing | done [notes](history/2026-12-03-seen-after-steps-18-to-20.md) |
| 19 | The slow job's longest files first: Vitest has no record of a file's time on CI and starts the largest first, so `WriteLimits.slow.test.ts` (160 to 297 s) started sixth and ran alone at the end, 606 s for 869 s of files on two workers (run 47096877887) | about 2 to 3 minutes of the slow job | nothing | done [measurements](history/2026-12-03-seen-after-steps-18-to-20.md) |
| 20 | The fold and the sample of the models' mutants each on a runner of their own: on one runner a cold fold beside the catalog's sample (590 to 624 s) loaded four cores 12 to 14 deep, and on a slow runner two of its properties passed their 600 s limit (runs 47098286641, 47104794681) | the job's 650 to 860 s on a cold run, and the fold's timeouts; one more job per run | Benjamin: [decision](decisions/2026-12-03-step-20-the-fold-and-the-mutant-sample-each-on-a-runner.md) | done [notes](history/2026-12-03-seen-after-steps-18-to-20.md) |
| 21 | The app's slow tests in two halves, a runner each: `SLOW_SHARD` (`1/2`, `2/2`) deals the files from the longest-first order, one to each half in turn; the first half runs with the rest of the slow job, the second alone. On one runner the app's slow task took 451 to 606 s of a slow job of 541 to 745 s, the longest job of the run (runs 47096877887, 47104806144, 47108027681, 47113982590) | about 3 to 4 minutes of the longest job; one more job per run, 13 | nothing | done [notes](history/2026-12-03-seen-after-steps-21-22.md) |
| 22 | `rest` in two halves, a runner each: the CLI and the catalog's domain (`@beep/repo-cli#test` 190 to 330 s, `@inventory/catalog-domain#test` 240 to 260 s cold), and every other package. On one runner a cold run's tasks added up to about 1,000 s two at a time, and turbo took 523 s of a job of 551 to 640 s (runs 47096877887, 47111434282) | about 3 minutes of a cold `rest`; one more job per run | nothing | done [notes](history/2026-12-03-seen-after-steps-21-22.md) |
| 23 | Run the first slow shard alone and the shorter shard with the grid and companion suites | overlap the grid and companion suites with WriteLimits on the existing runners | [Benjamin’s answer](decisions/2026-12-03-the-gap-gets-its-own-step.md) | done [timings](history/2026-12-03-grid-on-the-shorter-shard.md) |

Steps 1 to 8 and 10 wait on nothing of Benjamin's. Every estimate is capped by the other job: steps 2 and 3 reach their
figures together, not apart.

## Closing note

Across the first ten completed pull-request CI runs after #916 merged on December 3, the median longest job took
**380 s**, down from 503 s after step 22 and 673 s at baseline. This meets the 420 s target by 40 s.
In creation order after the 17:49:57 UTC merge, five runs failed and five passed. Two cancelled runs
(47177560089 and 47177607478) ended early and were excluded. Each duration is a job’s finish time minus its
start time. The middle pair was 377 and 383 s. Three runs exceeded 420 s individually.

The cold proofs finished in 74 s on [run 47079543810](https://github.com/beep-effect/inventory-import/actions/runs/47079543810).
The engineering standard records the CI workload. The historical requirement for a green full check at every
commit remains unmet: three November 29 main pushes failed, as recorded under “The acceptance boxes” below.
The [December 21 decision](decisions/2026-12-21-retain-the-failed-runs-and-check-current-main.md)
accepts that historical gap only. The [full result](#full-check-on-december-21) and
[workload comparison](#december-21-workload-comparison) cover the remaining requirements.

| CI run | Longest job | Seconds |
| --- | --- | ---: |
| [47167330974](https://github.com/beep-effect/inventory-import/actions/runs/47167330974) | The model against the review region | 357 |
| [47173743885](https://github.com/beep-effect/inventory-import/actions/runs/47173743885) | The root laws | 232 |
| [47174659045](https://github.com/beep-effect/inventory-import/actions/runs/47174659045) | The root laws | 377 |
| [47175870321](https://github.com/beep-effect/inventory-import/actions/runs/47175870321) | The model against the review region | 522 |
| [47176203570](https://github.com/beep-effect/inventory-import/actions/runs/47176203570) | The root laws | 376 |
| [47176226463](https://github.com/beep-effect/inventory-import/actions/runs/47176226463) | Slow tests and the data grid | 383 |
| [47177857377](https://github.com/beep-effect/inventory-import/actions/runs/47177857377) | The app's slow tests, the first half | 428 |
| [47177868479](https://github.com/beep-effect/inventory-import/actions/runs/47177868479) | Slow tests and the data grid | 403 |
| [47177878522](https://github.com/beep-effect/inventory-import/actions/runs/47177878522) | The root laws | 342 |
| [47177901500](https://github.com/beep-effect/inventory-import/actions/runs/47177901500) | The app's slow tests, the first half | 439 |

## Step 22 measurement

After step 22, the ten latest completed pull-request CI runs as of 16:12 UTC on 2026-12-03 had a median longest job
of **503 s**, down 170 s from the 673 s baseline and **83 s above** the 420 s target. Each time below is one job's
end minus its start, from GitHub Actions. The slow job includes the first half of the app's slow tests.

| Run, newest first | Longest job | Seconds |
| --- | --- | ---: |
| 47145610672 | Slow tests and the data grid | 502 |
| 47145595000 | Slow tests and the data grid | 551 |
| 47144239586 (failed) | Slow tests and the data grid | 467 |
| 47143818361 | Slow tests and the data grid | 504 |
| 47143650021 | Slow tests and the data grid | 510 |
| 47143023872 | The root laws | 330 |
| 47142681053 | Slow tests and the data grid | 458 |
| 47141365863 | Slow tests and the data grid | 569 |
| 47141342420 | The search of the model | 392 |
| 47141270818 | Slow tests and the data grid | 524 |

The middle two times are 502 and 504 s. Counting only green runs replaces the failed run with 47141232522
(the root laws, 367 s) and gives the same median. Step 19's sequencer shipped in #828. Its two measured
single-runner results fell inside the baseline range, as recorded in the
[step 19 measurements](history/2026-12-03-seen-after-steps-18-to-20.md). Step 21 split that order across two
runners. The first slow job still set the time in eight of these ten runs.

None of Benjamin's since 2026-11-29: step 9 moved to [ci-cache](../ci-cache/SPEC.md) by
[his decision](../../explorations/ideal-architecture/decisions/2026-11-29-ci-speed-step-9-moves-to-a-goal-of-its-own.md), and ci-speed closes on the rest. The rest is not met: step 13 brought the
proofs' own task down to 35 s, but on 2026-12-03 the median pull-request run is 937 s against the 420 s of the
acceptance, set by the slow job, the fold and the search ("Seen on CI, 2026-12-03"). Steps 15, 16 and 17 are done.
After them, over 31 green pull-request runs, the median run spans 1,100 s and its median longest job is 487 s
([seen after steps 15 to 17](history/2026-12-03-seen-after-steps-15-to-17.md)): the span is now set by runs waiting
for one of the 20 runners a public repository of a user account gets at once, and the longest job by the root laws
and the slow tests. Benjamin chose on 2026-12-03 that the 420 s box measures a run's longest job, not its span
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-ci-speed-the-420-s-box-measures-the-longest-job.md)):
at 487 s it is not met, and the work goes on with the root laws job, the slow job and the sample of the catalog's
mutants, whose 355 to 580 s come from reference-grade's #767 (every mutant of a file now applies), so a change to the
mutants runner waits on reference-grade.

What follows is how step 9 stood when it moved. Step 9 is built and cannot be seen working until its tokens are in 1Password and the GitHub stack is deployed: "By
hand" 2 and 3 below, each Benjamin's. As of 2026-11-27, 03:34 UTC: the team exists on the Worker (step 1 done), and
the repository has no `TURBO_CACHE_API` variable, no read-token secret and no `turbo-cache-write` environment, so
every run still uses turbo's local cache only.

## Seen on CI, 2026-12-03

Read from GitHub Actions on 2026-12-03 (`gh run list`, `gh run view --json jobs` and the `turbo-runs-*` artifacts),
over the 40 latest green pull-request runs, 46801051814 to 47050687871 (2026-12-02 03:14 to 2026-12-03 06:31 UTC),
all after step 13 merged (#308, f84b120f, 2026-11-30 05:06 UTC). Nothing was replayed in any of them: the repository
still has no shared cache ([ci-cache](../ci-cache/PLAN.md), steps 2 and 3). A job of 20 to 40 s is a job whose work
the change did not reach ("What the change is" said `run=false`).

### Step 13: the proofs' own task

Done. "The model's proofs" ran its work in 12 of the 40 runs and took 60 to 83 s each time, against 485 to 751 s for
`@inventory/catalog-domain#prove` alone before the fix. In run 47050687871 turbo timed `@inventory/catalog-domain#prove`
at 35 s and `@inventory/usage-domain#prove` at 4 s. Sampled further back, the job took 46 to 86 s in every pull
request's run since 2026-11-30 09:32 that ran it (46391552218 on).

### The acceptance boxes

Not ticked, either of them:

- The proofs in at most 7.5 minutes with nothing replayed. The box counts the three model parts, which start at once,
  and the slowest now is not the proofs. "The model against the review region, and a sample of its mutants" ran its
  work in 23 of the 40 runs and took 454 to 1,007 s (median 717); "The search of the model" ran in 13 and took 314 to
  827 s (median 637).
  In run 47050687871: 1,006 s and 779 s, against 60 s for the proofs.
- Median pull-request run at most 420 s. The ten latest green runs took 1,012, 862, 226, 327, 238, 1,012, 1,070,
  327, 1,032 and 1,081 s from the first job's start to the last job's end (47050687871, 47049271477, 47047600245,
  47038113667, 46848416353, 46844888785, 46843916863, 46842488671, 46838260130, 46837748109): a median of 937 s, and
  1,022 s without the four documents-only runs. Over all 40 the median is 972 s. It was 617 s on 2026-11-29.

### What sets the run now

Three jobs, each its own cause. The proofs set none of it.

| Job | 40 runs | Its long task (run 47050687871) | Why |
| --- | --- | --- | --- |
| Slow tests and the data grid | 729 to 1,197 s in the 35 that ran it (median 964) | `@inventory/app#test:slow`, 676 s (854 s in 46837748109) | 44 files on one worker: their times add up to 602 s, 89% of the task. `VITEST_MAX_WORKERS: 1` in the job, and turbo's second slot is idle once `@beep/repo-cli#test:slow` ends (101 s). The two longest files are `Stack.slow.test.ts` (165 s) and `WriteLimits.slow.test.ts` (152 s). On 2026-11-27 (run 45919308058) the same task held 23 files, 206 s of tests, 245 s in all |
| The model against the review region, and a sample of its mutants | 454 to 1,007 s in 23 (median 717) | `@inventory/catalog-web#fold`, 928 s; `@inventory/catalog-domain#mutants:sample` 266 s beside it | one file, `ReviewModelFold.fold.test.ts`, whose three seeded properties take 330, 266 and 265 s one after another (Vitest runs a file's tests in order); its fourth, 63 s. The job's other runner cores wait |
| The search of the model | 314 to 827 s in 13 (median 637) | `@inventory/catalog-domain#verify`, 749 s; `@inventory/usage-domain#verify` 148 s beside it | one test, `Catalog.verify.test.ts`: every proof again, then every sequence of up to three commands and 200 longer walks. It took 172 to 322 s up to 2026-11-29, 380 to 543 s from #226 (46329288507 on), and 469 to 827 s since 2026-12-01; step 13's fix did not bring it back, so the time is in the search, which grows with the model's commands |

`rest` took 326 to 545 s in the 35 that ran it (median 397) and is next once these three are shorter. The laws took 203 to 729 s, and set
the length of the four documents-only runs.

What each gets: step 15 gives the slow job two workers; step 16 splits the fold's file. The search cannot be split
without changing what it searches, so step 17 is Benjamin's.

## Seen on CI, 2026-11-29

Read from GitHub Actions on 2026-11-29 and 30, `gh run view` and the `turbo-runs-*` artifacts. Nothing was replayed in
any run below: the repository still has no `TURBO_CACHE_API` variable and no `turbo-cache-write` environment, so
"The shared cache" step finds an empty address and turbo keeps its local cache ("Cached: 0 cached" in every job).

### The table's cells

| # | Was | Now | Seen in |
| --- | --- | --- | --- |
| 2 | doing | done | every pull request's run since #27, e.g. run 46331966395: "The model's proofs", "The search of the model" and "The model against the review region, and a sample of its mutants" start together, and "Proofs and search of the model" waits for them |
| 3 | doing | done | the same runs: "Check and test the catalog's screens", "Slow tests and the data grid" and "Check, test and build (all but the two longest)" side by side, with "Two reviewers on one draft" beside them; "Check, test and build" waits for the four. In run 46322979888 (#233) the `rest` part was red and so was the gate |
| 8 | doing | done | the slow job runs `@inventory/app#test:live` as a task of its own in every run (4 to 7 s, never cached: `"cache": false` in `turbo.json`). `test:slow` is cacheable and replayed on the workstation ("Step 8"); on CI it can replay only once step 9's cache is shared |
| 9 | doing | dropped | moved to [ci-cache](../ci-cache/SPEC.md), still waiting on "By hand" 2 and 3 |
| 12 | todo | done | run 46346616658 (#289): "The root laws" runs the 52 laws in a job of its own, 154 s; `rest` ran the package tasks alone in 281 s |

### The acceptance boxes

Ticked, with the line that shows each:

- Turbo's own times: `ci.yml` uploads `.turbo/runs/*.json` from `rest`, `web`, `slow` and each model part ("Keep
  turbo's times"), and "Ten runs after" holds ten runs of them.
- The check in parallel jobs: the runs under 2 and 3 above. Ruleset `main` requires "Check, test and build" and
  "Proofs and search of the model". A red part turns its gate red (run 46322979888). #226, #230 and #233 merged over
  a red gate through the ruleset's admin bypass, so no run shows the block itself.
- `catalog-web:test` under 200 s over five runs: 113, 142, 182, 144 and 183 s (runs 46326058604, 46327456832,
  46329288507, 46330560380, 46330891025).
- No `actions/cache` step for turbo: the only two left are the reasoner's jar (`robot-jar-<sha256>`).
- Strict `envMode`: `"envMode": "strict"` in `turbo.json`, "Step 6" for the shell variable, and every part of
  `check:full` green under strict on CI, split across `rest`, `slow`, the model parts and the reasoner. No workflow
  runs `check:full` by name.

Ticked from the experiments written here, which a run of CI cannot show: the hash experiment ("Step 5, the
experiment"). The seeds' orderings ("Step 4") are ticked if a summary line per seed counts as its failing output.

Not ticked:

- `.dev.vars` out of the build: "Step 7" gives the counts (115, then 114) and not the file list the box asks for.
- The proofs in at most 7.5 minutes with nothing replayed. Held on #27's ten runs (417 s at most), not now. The
  slowest model part on recent runs: 779, 704, 721, 678, 597, 588 and 520 s. `@inventory/catalog-domain#prove` alone
  took 751, 485, 678, 569 and 695 s over five runs, against 207 to 344 s for `catalog-model#prove` in "Ten runs
  after".
- Median pull-request run at most 420 s: the last ten green pull-request runs took 204, 787, 547, 738, 610, 535,
  730, 597, 688 and 624 s from the run's start to its last job's end, so the median is 617 s (656 s without the
  documents-only run 46332292453). The longest job alone has a median of 599 s over the same ten, so most of the
  extra time is in the jobs, not the queue. 361 s was #27's ten on 2026-11-27, and steps 9 and 12 are not done.
- Several pull requests and three pushes to main failed on November 29. On December 21 I checked
  [#238 at `8f5f1b0699`](https://github.com/beep-effect/inventory-import/actions/runs/46320677060),
  [#233 at `b29f31a626`](https://github.com/beep-effect/inventory-import/actions/runs/46323152642)
  and [#230 at `e10d449efb`](https://github.com/beep-effect/inventory-import/actions/runs/46324101561).
  Each push had one attempt. Both the check, test and build step and the comparison of the bans' ledgers
  failed in the job covering all but the two longest suites. These records leave the original requirement
  for a green `check:full` at every commit unmet.
- The [engineering standard](../../docs/standards/engineering.md) describes the workload.
  At `96f2ceebec` the seven package groups in
  [the partition table](../../packages/tooling/tool/cli/src/commands/Check/CiPartitions.data.ts)
  matched all seven `check packages --part` commands in
  [the reusable workflow](../../.github/workflows/fleet-ci.yml).
  At `a04ec2c364` the same seven groups matched the standard. Each package command used
  `--continue` and `--concurrency=2`. The [documentation law list](../../packages/tooling/tool/cli/src/commands/Laws/DocLaw.data.ts)
  adds categories and annotation leads to the five checks in `docChecks`, making seven ledgers.

Moved to [ci-cache](../ci-cache/SPEC.md) with step 9 ("By hand" 2 and 3):

- The 403 for team `beep`.
- "N cached" on a documents-only pull request and on one whose commit passed locally.
- The next pull request replaying what main's push wrote. Main's push already runs with `--force` and shows
  "0 cached, 136 total" (run 46332373053).
- `test:slow` replaying on CI.

What comes next is step 13: the proofs (`catalog-domain#prove`) and the fold now set the run's length, not the slow
job.

## By hand, Benjamin's

No agent deploys either stack. In order:

1. In beep-effect, `packages/tooling/infra/turbo-cache/src/Worker.ts`: a team `inventory` in `cachePolicy` with three
   principals, main's CI (write), pull requests (read) and the workstation (write). Written as
   [beep-effect#3611](https://github.com/beep-effect/beep-effect/pull/3611). Done on 2026-11-27: merged at his
   word (it needed the `ready-for-heavy` label before its last three required checks would start), and the merge
   started `deploy-turbo-cache.yml` itself, which passed on fd09f45.
2. The three tokens, from beep-effect's token command with `--team inventory` (`ci-pr`, `ci-main`, `dankstation`),
   into 1Password. Never in a chat, a log or a file in either repository. Their references go in
   `packages/infra/env/op.env.local` as `TURBO_CACHE_READ_TOKEN` and `TURBO_CACHE_WRITE_TOKEN` (the lines in
   `op.env` show the form), and the Worker's address, which the command prints, in the root's `.env` as
   `TURBO_CACHE_API`.
3. Here, after step 9's change to `GitHub.stack.ts` is merged: deploy the GitHub stack, which makes the variables,
   the secrets and the environment limited to main.
4. On the workstation: `TURBO_API`, `TURBO_TEAM` and `TURBO_TOKEN` (the `dankstation` token, as a reference) in the
   untracked `.env`, as `.env.example` shows; then `op run --env-file=.env -- bun run check` reads and writes the
   Worker.

## What the workstation's write token rests on

He chose against the recommendation here, so the conditions are written down. A result made on his machine is
replayed by a pull request's CI. What keeps that honest:

- Strict `envMode` (step 6): a variable in his shell that no task lists is not seen by the task.
- `.dev.vars` never in an artifact, held by a check (step 7).
- Main's push forces the check job's tasks (step 9), so a machine difference is red at the merge.
- The nightly forces the proofs and runs every mutant.
- What is not covered: a file a task reads and does not declare in `inputs`. CI used to catch that by replaying
  nothing; after step 9 only main's forced run does, and only for the check job's tasks. A proof's undeclared
  input is caught the next night.

To take the choice back: make the workstation's principal read-only in beep-effect's policy and rotate its token.

## Baseline

Before any change, from GitHub Actions on 2026-11-26. Step 1 replaces it with turbo's own times.

| | Value |
| --- | --- |
| Median run, pull request | 673 s (13 green runs) |
| Median run, push to main | 713 s (15 green runs) |
| Check job | 478 to 766 s; limit 900 s |
| `check:ci` step | 426 to 682 s; 0 of 107 to 109 tasks replayed in every run |
| Proofs job, nothing replayed | 489 to 703 s |
| Proofs job, all replayed | 15 to 24 s |
| `catalog-web:test` | 190 to 449 s |
| `app:test:slow` | 191 to 311 s |

## The first run on CI

PR #27, run 45918212383, 2026-11-27, the first with the split jobs, strict `envMode` and `PROPERTY_RUNS=short`.
Every job started within a second of 00:41:40 UTC. Times from GitHub's start and end of each job:

| Job | Result | Time |
| --- | --- | --- |
| The reasoner on the vocabulary | passed | 62 s |
| The search of the model | passed | 146 s |
| Check and test the catalog's screens (`web`) | passed | 182 s, against 190 to 449 s for `catalog-web:test` alone before |
| The model against the review region, and a sample of its mutants | passed | 192 s |
| Check, test and build, all but the two longest (`rest`) | passed | 194 s |
| Slow tests and the data grid (`slow`) | passed | 381 s: the longest job, against 191 to 311 s for `app:test:slow` alone before; nothing replayed, as no cache is shared yet |
| The model's proofs | passed, with nothing restored: the cache keys are new | 346 s, against 489 to 703 s for the whole proofs job before with nothing replayed |

The two required gates passed: "Proofs and search of the model" at 00:47:32, "Check, test and build" at 00:48:07.
The whole run took 390 s from its start to the last gate, against a median of 673 s on pull requests before.
The slow job now sets the run's length. One run is not the ten SPEC asks for; the ten after are the next section.

## Ten runs after

PR #27 at 4198294, 2026-11-27: run 45918212383, then run 45919308058 and its attempts 2 to 9 (`gh run rerun`), all
ten green, nothing replayed in any of them (no shared cache yet; the proofs' `actions/cache` keys were new). A run's
length is from its first job's start to its last job's end, from GitHub's job times:

| | Before (13 runs) | After (10 runs) |
| --- | --- | --- |
| Median run, pull request | 673 s | 361 s |
| Range | 478 to 766 s for the check job alone | 306 to 426 s for the whole run |

The ten, in order: 390, 306, 344, 419, 355, 426, 346, 367, 324 and 374 s. Two of them pass 420 s; the median does not.

Each job over the nine attempts, median (lowest to highest):

| Job | Median |
| --- | --- |
| Slow tests and the data grid | 331 s (272 to 358) |
| The model's proofs | 318 s (227 to 367) |
| The model against the review region, and a sample of its mutants | 288 s (190 to 417) |
| Check, test and build, all but the two longest | 276 s (195 to 292) |
| The search of the model | 199 s (146 to 251) |
| Check and test the catalog's screens | 173 s (138 to 177) |
| The reasoner on the vocabulary | 58 s (49 to 63) |

Turbo's own task times over the ten (`.turbo/runs/*.json`, the artifacts step 1 uploads), the ten longest:

| Task | Median | Range |
| --- | --- | --- |
| `catalog-model#prove` | 311 s | 207 to 344 |
| `catalog-web#fold` | 269 s | 172 to 398 |
| `app#test:slow` | 246 s | 198 to 290 |
| `catalog-model#verify` | 178 s | 126 to 229 |
| `catalog-web#test` | 153 s | 117 to 160 |
| `repo-cli#test` | 91 s | 60 to 100 |
| `catalog-model#mutants:sample` | 49 s | 38 to 63 |
| `app#test` | 40 s | 27 to 53 |
| `catalog-model#test` | 36 s | 24 to 48 |
| `repo-cli#test:slow` | 35 s | 27 to 43 |

What they settle:

- SPEC's median, at most 420 s over ten runs: 361 s, with nothing replayed. Step 9's cache only shortens it.
- `catalog-web:test` under 200 s over five runs: 117 to 160 s over ten, so `Draft.machine.test.ts` is not split
  (step 4).
- The proofs with nothing replayed in at most 7.5 minutes: the slowest of the three proof jobs took 417 s, and the
  proofs gate never waited longer.
- The baseline was measured before step 1's upload existed, so its numbers are GitHub's; turbo's own times start
  with these ten.
- What would come next, were it wanted: the fold (172 to 398 s) and the slow job set the longest runs.

## Step 9, the shared cache

In main since 2026-11-27 (#33, with the two fixes a review of it found in #34: the run counts above, and what is
said of the search below). The proofs' `actions/cache` replay is gone, and until the stack is deployed every pull
request runs the proofs with nothing replayed, as the ten runs above did (361 s median).

- `packages/infra/src/TurboCache.rules.ts`: the team, the variable names and `cacheSettingsOf`, which takes the
  Worker's address and the two tokens all three or none; a part stops the stack and names what is missing
  (`packages/infra/test/TurboCache.test.ts`).
- `GitHub.stack.ts`, once given the three: `TURBO_CACHE_API` and `TURBO_CACHE_TEAM` as repository variables,
  `TURBO_CACHE_READ_TOKEN` as a repository secret (GitHub gives a fork's run none), and the environment
  `turbo-cache-write`, limited to main, holding `TURBO_CACHE_WRITE_TOKEN`. Given none, it writes none, and the stack
  still deploys the rest.
- `ci.yml`: the four jobs that run turbo (`rest`, `web`, `slow`, `model`) start with "The shared cache", which sets
  `TURBO_API`, `TURBO_TEAM`, `TURBO_TOKEN` and `TURBO_CACHE` for the job only when the variables and a token are
  there: `local:rw,remote:rw` with the write token on a push to main, `local:rw,remote:r` with the read token
  otherwise. A push to main takes the `turbo-cache-write` environment, and only once `TURBO_CACHE_API` is set, so no
  run makes that environment before the stack does. `rest`, `web` and `slow` run with `--force` on a push to main.
  The proofs' key step and its two `actions/cache` steps are gone; the reasoner's, which keep its jar, stay.
- `.env.example` at the root: the workstation's three lines and the stack's address line.
- Checked here: the infra package's type-check, lint and the new test; `bun run check`; the workflow parses and
  each of the four jobs has the step. Not checked: any of it on CI with the cache, which needs "By hand" 1 to 3.

What the acceptance needs once the cache exists, each read from a run:

1. A token of `inventory` asking for team `beep` is refused: `curl -H "Authorization: Bearer $TOKEN"
   "$TURBO_CACHE_API/v8/artifacts/status?slug=beep"` answers 403 (run by Benjamin, with the token from `op read`).
2. A pull request that touches only documents: "N cached" in the log of each of the check's jobs.
3. A pull request whose commit passed `bun run check` with the workstation's token: its tasks and the proofs replay.
   Not the search (`verify`): its hash holds `CI`, which a runner sets and the workstation does not, so it replays
   only what a push to main wrote, or a workstation's `CI=true bun run beep check proofs`.
4. The push to main that merges it: "0 cached" in the check's three jobs, and the next pull request replays what it
   wrote.

## Step 4, the seeds' orderings

There were ten seeds, not the eight the audit counted: 9b6ac36d added two after it. Each was played at 1,000 runs
against the code before its fix, in a scratch worktree (removed after): at the fix commit with its `src` taken from
the commit before where the fix was in the machine, with its world taken from the commit before where the fix was
in the property world, and at the commit itself where the seed failed an older machine. Each failed, and printed
its shortest ordering. Run on 2026-11-26:

| Seed | Played against | Falsified after | What did not hold | Pinned |
| --- | --- | --- | --- | --- |
| -876652368938065 | 9b6ac36d, `src` before | 92 runs | row c: the line says it was decided since by someone else, and only this tab wrote it | already, word for word |
| -5255366521312007 | 9b6ac36d, `src` before | 870 runs | row b: the same | already |
| 369148268449177 | 5ae91943, before the rewrite (518babdb) | 651 runs | after everything landed, a row of the person's still waits | new, below |
| -2416120108841983 | 5ae91943 | 762 runs | the same | new, below |
| 5903557278919753 | 518babdb | 526 runs | row a's value is not on the server, waiting, on a line or named | already |
| -7675454253259129 | b7d94590, `src` before | 499 runs | row b: she picked one value, and the server holds another with no line | already |
| 7065129212828743 | b7d94590, `src` before | 374 runs | row c: the line says it was decided since by someone else, and only this tab wrote it | already |
| -5469710740912195 | b7d94590, `src` before | 6 runs | row a is sent as the server refused it | already |
| 1376949052012291 | 1a8ecfc1, world before | 237 runs | row a waited and goes as a live press | already |
| 22 | 4ee66ba0, world before | 907 runs | row a is sent as the server refused it | already, the test at "her own decision on its way, its answer lost with a reload" |

"Already" means the ordering the seed printed is a run of commands in "orderings the properties met, pinned",
command for command: each fix commit had pinned its shortest ordering beside its seed. The two from before the
rewrite were written in that day's commands, when the world kept one save out at a time; they are pinned as one new
test with each save as the one the draft waits for (`which: "last"`), and both hold on today's code. They cannot
be played against the old machine in today's world, whose commands changed with the rewrite; the table's line is
the old world's own failure. The seed loop is gone. The four unseeded properties keep 1,000 runs.

`Draft.machine.test.ts` alone, one worker: 75 tests in 50.6 s. `catalog-web:test` alone on four pinned cores
(`taskset -c 0-3`, the runner's stand-in), two rounds, on a workstation busy with other work (load 9 to 22):

| Workers | Round 1 | Round 2 |
| --- | --- | --- |
| 1 | 81 s | 87 s |
| 2 | 57 s | 47 s |
| 3 | 87 s | 53 s |
| 4 | 66 s | 48 s |

Past two workers nothing is gained: the draft file, about 50 s in one worker, is the floor. Not done yet: the web
job still gives one worker, and the file is not split. Both wait on the job timed on CI over several runs at one
and at two workers, as the standard asks before a job is given more; if two holds, splitting the file by group is
what lets a third or fourth worker help.

## Step 12, the laws on a runner of their own

The step's premise did not hold. `check laws` does not run its commands one after another: turbo starts ten at
once, its default, and nothing among the laws waits on another but `//#patches:installed` and the CLI's `transit`.
Turbo's own times on CI, from the `turbo-runs-*` artifacts:

| Run | Where the laws ran | Laws | Their time added up | Span |
| --- | --- | --- | --- | --- |
| 46332292453 (#250, documents only) | `rest`, alone, ten at once | 49 | 1,249 s | 169 s, ending with `promises:check` (164 s) |
| 46335827005 (#257) | `rest`, beside the package tasks, two at a time | 51 | 348 s of the job's 965 s | the job's tasks spanned 504 s |

So on a documents-only change the laws are bound by the runner's four cores, not by their order: the 49 took 1,249
s side by side in 169 s. On the workstation, one after another, they took 314 s of processor time, the type-aware
`promises:check` (86 s) and `deprecated:check` (40 s) the largest; most of the others take 3 to 5 s each, reading
every code file on one core. Running them side by side again gains nothing there.

Where they cost the run is a code change: in `rest` they share the job's two slots with the package tasks, a third
of its task time, and `rest` is 380 to 549 s on the pull requests of 2026-11-29, past the 420 s the run is held to.
So the laws moved to a job of their own, `laws` ("The root laws"), that runs `bun run beep check laws` on every
change, documents included, ten at once; `rest` runs `bun run beep check packages`, the package tasks of
`check:ci` and no root law. The two halves are read from the root's scripts and together are every task `check:ci`
names (`packages/tooling/tool/cli/test/CheckPackages.test.ts`). The ledgers' base and their second pass moved with
the laws; "Check, test and build" waits for `laws` as for the others. No law is dropped or run less.

What it should return: `rest` without 348 s of its 965 s, two at a time, is about 170 s shorter, so about 330 s on
#257's run. The laws alone took 109 to 169 s on the documents-only runs. Not seen on CI yet: the runs after the
pull request are the measurement.

Seen on CI, on #289's own run (46346616658, head 0e7d7a81): "Check, test and build (all but the two longest)" ran
from 03:25:22 to 03:30:03, 281 s, against 380 to 549 s; "The root laws" ran its 52 laws in 2 min 9 s of turbo time,
154 s for the job, on a runner it waited for until 03:32:17, and it ended before the proofs did, so it adds nothing
to the run. It failed on `//#fn-return:check` alone, main's own red of that hour (fixed by #292), and the other 51
passed. One run, so a first reading, not a median. Not done: the `laws` job has no step for the shared cache, as `rest` has; it
gets one with [ci-cache](../ci-cache/SPEC.md), where the laws that are not ledgers would replay.

## Step 11, the build's type-check and the CLI's tests at scale

`tsc -b` stays in the app's build: `check` does not cover it. The build's `tsc` is effect-tsgo 7.0.2, the pinned
compiler; `check` runs `tsrs` 7.1.0-beta with `--fast`, which its own help says "may differ from pinned TypeScript
behavior", and nothing else runs the pinned one (`typecheck:tsc` is in no task). It took 2.7 s on the workstation
against 0.6 s for `tsrs -b --fast`, so keeping it costs seconds.

The CLI's two tests at scale moved to `test/Steps.slow.test.ts`, in its slow project, which turbo now replays (step
8): names given the one before from a hundred to ten thousand, and the five heaviest shapes at about a million
characters. The shapes and `within` moved unchanged to `test/support/shapes.ts`, apart from five helpers made dual,
as an exported helper with two arguments must be. 143 tests in `Steps.test.ts` and 4 in the slow file, against 147
before; the fast file took 12.1 s alone where it took 24.3 s. `Release.test.ts` stays: its time is spread over
tests of real git repositories, none of them at scale (the slowest 1.9 s).

`docs/standards/engineering.md` ("The check on CI") and CLAUDE.md say what each job carries, the live test, the
replayed slow tests and the run counts (steps 3, 8 and 10). The ten runs after, beside the baseline, are in
"Ten runs after" above.

## Step 5, the experiment

`turbo run check lint test prove verify fold mutants:sample mutants test:slow build --dry=json`, 87 tasks, one line
appended to one file, the hashes compared before and after. Run on 2026-11-26.

| Edit | Before the change | After |
| --- | --- | --- |
| A CLI source file (`packages/tooling/tool/cli/src/bin.ts`) | 87 of 87 hashes change, every proof task among them | 31 of 87: every package's `check` and the CLI's own four tasks. No `prove`, `verify`, `fold`, `mutants`, no other test, no build |
| `@beep/schema` (a file under its `src`) | 87 of 87 | 57 of 87, with `catalog-model#prove`, `#verify`, `#mutants:sample`, `#mutants` and `catalog-web#fold` |
| `@beep/types`, which the kernel reaches only through the kit | 87 of 87 | 60 of 87, with the same five |
| The kernel (`packages/kernel/src/Role.schema.ts`) | not run | 31 of 87, with the same five |
| A handler of the model's package, which no proof reads | not run | 12 of 87; of the five only the fold |

The root tasks, the same way (19 of them are cached): a CLI edit changes 18, all but `lockfile:check`, which runs
bun and not the CLI; an edit to `@beep/types` changes the same 18.

How: `prove`, `verify` and the two mutants tasks depend on `@inventory/kernel#transit` (the mutants on the
contract's too), which folds the kernel's dependencies into their hash; a package's `check` and the seven root
tasks whose inputs did not reach the kit depend on `@beep/repo-cli#transit`. `beep-cli` still resolves with no
package depending on the CLI: bun links a workspace's command whether or not anything asks for it (seen after an
install from nothing).

Found on the way, and not this goal's: a new file git does not yet track in a kit package changed no proof's hash
before this change, since the root's dependency hashed tracked files only. It does now.

## Step 6, what a task sees

`envMode` is `strict`. A task sees its own `env`, which turbo hashes, the pass-through list, which it does not, and
the few turbo always lets through (PATH, HOME, the terminal's). The list, with the reason for each, is in
`turbo.json`: `CI`, `GITHUB_ACTIONS`, `VITEST_MAX_WORKERS`, `LEDGER_BASE`, `JAVA_HOME`, `XDG_CACHE_HOME` and
`MISE_*`. `build` names `CLOUDFLARE_ENV`, `BUNDLE_REPORT` and `ALCHEMY_CLOUDFLARE_VITE_INJECTED` in its `env`;
`verify` already named `CI`. Run on 2026-11-26:

| Trial | Result |
| --- | --- |
| `bun run check:full -- --force --continue` under strict | 114 of 114 tasks passed, none replayed, 3 min 39 s |
| The 87 tasks' hashes with `AI_ENABLED=false` and a made-up `OPENROUTER_API_KEY` in the shell, against none | 0 of 87 change |
| `@beep/types#test` with its script swapped for one that prints what it sees, under `AI_ENABLED=false VITEST_MAX_WORKERS=1` (put back after) | it saw `VITEST_MAX_WORKERS=1` and no `AI_ENABLED` |

Seen on CI under strict: pull request 27's runs ("The first run on CI" and "Ten runs after" above). The workflows set only listed variables and the ones a step names for its
own command, so none is expected to fail; a variable a task needs and the list lacks shows as that task failing.

## Step 7, what the build stores and which Node runs

`turbo run build --filter=@inventory/app --force` into an empty cache folder, with a file `apps/inventory/.dev.vars`
holding one marker line (made for the experiment in a checkout that had none; no real one was read). Run on
2026-11-26.

| | Files in the stored result | `.dev.vars` or `.env` among them | On disk in `dist` after the build |
| --- | --- | --- | --- |
| Before | 115 | `apps/inventory/dist/inventory/.dev.vars` | `dist/inventory/.dev.vars` |
| After | 114 | none | `dist/inventory/.dev.vars`, so `vite preview` still has it |
| After, with a `.env.local` and a `.dev.vars.staging` beside it too | 114 | none | `dist/inventory/.dev.vars` |

`build`'s outputs leave out `.dev.vars`, `.dev.vars.*`, `.env` and `.env.*` anywhere under `dist`, and
`packages/tooling/tool/cli/test/TurboCache.test.ts` fails when a task that stores files under `dist` does not. The
same file holds that the root depends on no workspace (step 5) and that the pinned Node is in every hash.

Node is `22.23.4`, in `.tool-versions`: every workflow sets it up from that file (`node-version-file`), turbo hashes
the file into every task, and `version-sync` holds its major to `engines.node`. On the workstation mise reads the
same file, so inside this repository `node` is 22.23.4 where it was 24.22.1: that is the point of the pin, and it is
the one thing here that changes what his machine runs. Not checked at run time: a machine with no version manager
runs whatever Node it has under the pin's hash.

## Step 14, the two boxes

Both run on 2026-11-29, from main at f1a4c582, in scratch worktrees removed after.

### The build's stored result, with a `.dev.vars` present

`apps/inventory/.dev.vars` made for the experiment with one marker line (no real one was read), then
`turbo run build --filter=@inventory/app --force --cache-dir=<an empty folder>`. Turbo stored one result,
`f06df1abbf82aca4.tar.zst`, of 97 entries: 91 files and
6 folders. None is a `.dev.vars` or a `.env` (`tar --zstd -tf`, searched for
`dev.vars` and `.env`), while `apps/inventory/dist/inventory/.dev.vars` was on disk after the build, as "Step 7"
says. The marker and that copy were deleted after. Fewer files than step 7's 114: today's build has fewer assets.

<details>
<summary>The 97 entries of the stored result</summary>

```text
apps/inventory/.turbo/turbo-build.log
apps/inventory/dist/
apps/inventory/dist/client/
apps/inventory/dist/client/.assetsignore
apps/inventory/dist/client/LICENSE-brand.txt
apps/inventory/dist/client/LICENSE-fonts.txt
apps/inventory/dist/client/_headers
apps/inventory/dist/client/apple-touch-icon.png
apps/inventory/dist/client/assets/
apps/inventory/dist/client/assets/Access.data-BVwnZPGd.js
apps/inventory/dist/client/assets/ActivityPage.screen-DjqWdadA.js
apps/inventory/dist/client/assets/Code.component-BPNmUfBQ.js
apps/inventory/dist/client/assets/Csv-CKwtUEKp.js
apps/inventory/dist/client/assets/ImportPage.screen-pKbKsopw.js
apps/inventory/dist/client/assets/ItemsPage.screen-Bw1kCzHc.js
apps/inventory/dist/client/assets/ListTable.component-tRYoDQyi.js
apps/inventory/dist/client/assets/MatchStep.screen-CKb0sHUM.js
apps/inventory/dist/client/assets/NotImported.rules-BSNVJ4Cg.js
apps/inventory/dist/client/assets/NotSet.component-Dlj2Tv3R.js
apps/inventory/dist/client/assets/Otlp.layer-BEFAKL30.js
apps/inventory/dist/client/assets/PastImports.screen-Dk4qXn46.js
apps/inventory/dist/client/assets/People.screen-BFHq9Dqc.js
apps/inventory/dist/client/assets/PhoneDrawer-DxojL7cF.js
apps/inventory/dist/client/assets/ProposedValue.component-DgHxCNJh.js
apps/inventory/dist/client/assets/ResultStep.screen-Ce5yl7Dz.js
apps/inventory/dist/client/assets/ReviewDraft.atoms-C7SFSbLO.js
apps/inventory/dist/client/assets/ReviewStep.screen-CCAP9iqG.js
apps/inventory/dist/client/assets/SavedProgress.hook-Cita9TL0.js
apps/inventory/dist/client/assets/Session.decode-92fcBUTI.js
apps/inventory/dist/client/assets/SheetLayout.rules-CWsahcme.js
apps/inventory/dist/client/assets/Skeletons.component-XI5eph8I.js
apps/inventory/dist/client/assets/Workspace.component-CuhuC43V.js
apps/inventory/dist/client/assets/alert-dialog-Bg9ha_2E.js
apps/inventory/dist/client/assets/badge-qGWbIptZ.js
apps/inventory/dist/client/assets/browser-CW411k3I.js
apps/inventory/dist/client/assets/browserClient-Crm_o_Up.js
apps/inventory/dist/client/assets/calendar-i2xfXJkw.js
apps/inventory/dist/client/assets/collapsible-DLPDKGB_.js
apps/inventory/dist/client/assets/csv-6h6yH_dn.js
apps/inventory/dist/client/assets/data-table-C00is_qD.js
apps/inventory/dist/client/assets/data-table-date-filter-Ceuj_uus.js
apps/inventory/dist/client/assets/data-table-filter-menu-BqNTK9PC.js
apps/inventory/dist/client/assets/data-table-records-5FpB0wYc.js
apps/inventory/dist/client/assets/data-table-slider-filter-2sxoq1Vg.js
apps/inventory/dist/client/assets/data-table-sort-menu-BAhu0WN1.js
apps/inventory/dist/client/assets/data-table-toolbar-C44OpdxC.js
apps/inventory/dist/client/assets/data-table-view-options-COdkYZyb.js
apps/inventory/dist/client/assets/dialog-jeGyWYvL.js
apps/inventory/dist/client/assets/dropdown-menu-CXcZZbnA.js
apps/inventory/dist/client/assets/format-_-dB8nTV.js
apps/inventory/dist/client/assets/heldCsv-BQyiWr9z.js
apps/inventory/dist/client/assets/ibm-plex-sans-latin-wght-normal-IvpUvPa2.woff2
apps/inventory/dist/client/assets/index-Dnxubrbf.css
apps/inventory/dist/client/assets/index-d5jgv8V_.js
apps/inventory/dist/client/assets/itemText-BxSingIy.js
apps/inventory/dist/client/assets/jetbrains-mono-latin-wght-normal-B9CIFXIH.woff2
apps/inventory/dist/client/assets/native-select-DE9kOrmx.js
apps/inventory/dist/client/assets/progress-Cf2OnuM6.js
apps/inventory/dist/client/assets/reader.worker-BP2SLl7b.js
apps/inventory/dist/client/assets/result-D7Bqv_LI.js
apps/inventory/dist/client/assets/rotate-ccw-clock-CpChZ_cZ.js
apps/inventory/dist/client/assets/route-DogGeqgj.js
apps/inventory/dist/client/assets/sortable-BWNoR2Gk.js
apps/inventory/dist/client/assets/sparkles-Cx7-8Zze.js
apps/inventory/dist/client/assets/xlsx-BvyN_C95.js
apps/inventory/dist/client/favicon-32.png
apps/inventory/dist/client/favicon.svg
apps/inventory/dist/client/index.html
apps/inventory/dist/client/robots.txt
apps/inventory/dist/client/samples/
apps/inventory/dist/client/samples/items_clean.csv
apps/inventory/dist/client/samples/items_messy.csv
apps/inventory/dist/client/theme-init.js
apps/inventory/dist/inventory/
apps/inventory/dist/inventory/assets/
apps/inventory/dist/inventory/assets/bun-sqlite-dialect-C1xgdqho-qRWlwyoM.js
apps/inventory/dist/inventory/assets/bun-sqlite-dialect-C1xgdqho-qRWlwyoM.js.map
apps/inventory/dist/inventory/assets/compiled-query-DzDs87o3.js
apps/inventory/dist/inventory/assets/compiled-query-DzDs87o3.js.map
apps/inventory/dist/inventory/assets/d1-sqlite-dialect-CFQyWgtB-YKgYcCfP.js
apps/inventory/dist/inventory/assets/d1-sqlite-dialect-CFQyWgtB-YKgYcCfP.js.map
apps/inventory/dist/inventory/assets/dist-ClgusCZB.js
apps/inventory/dist/inventory/assets/dist-ClgusCZB.js.map
apps/inventory/dist/inventory/assets/dist-DUu6ulqF.js
apps/inventory/dist/inventory/assets/dist-DUu6ulqF.js.map
apps/inventory/dist/inventory/assets/factory-DZhPgtO7.js
apps/inventory/dist/inventory/assets/factory-DZhPgtO7.js.map
apps/inventory/dist/inventory/assets/kysely-adapter-BSKVzO7o.js
apps/inventory/dist/inventory/assets/node-sqlite-dialect-CiKW5kGp.js
apps/inventory/dist/inventory/assets/node-sqlite-dialect-CiKW5kGp.js.map
apps/inventory/dist/inventory/assets/sqlite-adapter-CEcQHYfO.js
apps/inventory/dist/inventory/assets/sqlite-adapter-CEcQHYfO.js.map
apps/inventory/dist/inventory/assets/sqlite-introspector-DeY-XxNH-CSCV4RaC.js
apps/inventory/dist/inventory/assets/sqlite-introspector-DeY-XxNH-CSCV4RaC.js.map
apps/inventory/dist/inventory/index.js
apps/inventory/dist/inventory/index.js.map
apps/inventory/dist/inventory/wrangler.json
```

</details>

### Each seed's failing output

Each of the ten seeds played again at 1,000 runs against the code before its fix, as "Step 4" did:
`bunx vitest run test/Draft.machine.test.ts -t "seed <seed>"` in `packages/catalog/web`, at the commit named, with
the folder named taken from the commit before. At 5ae91943 and 518babdb the test had no seed loop, so one seeded
copy of the property the seed was found by was added for the run. Every seed failed after the same number of runs as
"Step 4" recorded. What follows is fast-check's report for each: the line that did not hold, the shrunk ordering, and
the line that replays it.

Seed `-876652368938065`, against 9b6ac36d, `src` from 9b6ac36d^:

```text
Property falsified after 92 run(s) and 31 shrink(s)
row c: the line says some({"place":{"kind":"leftOut","wasKept":false},"stored":{"kind":"undecided"},"accepted":[],"reverted":[],"edits":{}}) was decided since by someone else or another tab, and only this tab wrote it: expected false to be true // Object.is equality
Ordering: {"_tag":"Reload"}, {"_tag":"TakeUp","row":"c","to":"acceptedOut","beside":"refused","as":"waiting"}, {"_tag":"OtherAnswerSent"}, {"_tag":"OtherAnswerArrives"}, {"_tag":"SettleAll","which":"first"}, {"_tag":"ServerTakesSave","which":"last"}, {"_tag":"Decide","row":"a","to":"kept"}, {"_tag":"SaveFails","which":"last"}, {"_tag":"Decide","row":"a","to":"nothing"}, {"_tag":"SaveRefused","which":"last"}, {"_tag":"Match"}, {"_tag":"Decide","row":"b","to":"acceptedOut"}, {"_tag":"Decide","row":"c","to":"accepted"}
Replay: [0,"-876652368938065",91,5,[4,1,0,2,8,6,1,0,2,1,0,0,1,6,0,1,0,0,0,1,1,1,0,1,0,1,1,0,10,0,7],"PropertyError"]
```

Seed `-5255366521312007`, against 9b6ac36d, `src` from 9b6ac36d^:

```text
Property falsified after 870 run(s) and 9 shrink(s)
row b: the line says some({"place":{"kind":"leftOut","wasKept":false},"stored":{"kind":"undecided"},"accepted":[],"reverted":[],"edits":{}}) was decided since by someone else or another tab, and only this tab wrote it: expected false to be true // Object.is equality
Ordering: {"_tag":"SomeoneConfirms"}, {"_tag":"Decide","row":"a","to":"empty"}, {"_tag":"SaveRefused","which":"last"}, {"_tag":"Decide","row":"b","to":"out"}, {"_tag":"SomeoneReopens"}, {"_tag":"ServerTakesRead"}, {"_tag":"ServerTakesSave","which":"last"}, {"_tag":"SaveFails","which":"last"}, {"_tag":"ReadArrives"}, {"_tag":"PressConfirm"}, {"_tag":"Decide","row":"b","to":"kept"}
Replay: [0,"-5255366521312007",869,52,[4,3,8,8,9,20,12,6,11],"PropertyError"]
```

Seed `369148268449177`, against 5ae91943, the property seeded:

```text
Property falsified after 651 run(s) and 9 shrink(s)
after everything landed, a row of the person's still waits: expected false to be true // Object.is equality
Ordering: {"_tag":"PressConfirm"}, {"_tag":"Decide","row":"a","to":"kept"}, {"_tag":"SomeoneElse","row":"c","to":"kept"}, {"_tag":"OtherAnswerSent"}, {"_tag":"ServerTakesConfirm"}, {"_tag":"OtherAnswerArrives"}, {"_tag":"Decide","row":"b","to":"out"}, {"_tag":"ConfirmAnswers"}, {"_tag":"SomeoneElse","row":"a","to":"out"}, {"_tag":"Decide","row":"c","to":"nothing"}, {"_tag":"PressConfirm"}, {"_tag":"ServerTakesSave"}, {"_tag":"Leave"}, {"_tag":"ServerTakesRead"}, {"_tag":"ReadArrives"}
Replay: [0,"369148268449177",650,39,[4,7,2,15,5,4,24,6,5],"PropertyError"]
```

Seed `-2416120108841983`, against 5ae91943, the property seeded:

```text
Property falsified after 762 run(s) and 6 shrink(s)
after everything landed, a row of the person's still waits: expected false to be true // Object.is equality
Ordering: {"_tag":"Decide","row":"a","to":"out"}, {"_tag":"Decide","row":"b","to":"out"}, {"_tag":"SaveFails"}, {"_tag":"SomeoneElse","row":"a","to":"out"}, {"_tag":"SomeoneElse","row":"b","to":"kept"}, {"_tag":"OtherAnswerSent"}, {"_tag":"OtherAnswerArrives"}, {"_tag":"PressConfirm"}, {"_tag":"Decide","row":"a","to":"kept"}
Replay: [0,"-2416120108841983",761,46,[5,27,12,12,18,19],"PropertyError"]
```

Seed `5903557278919753`, against 518babdb, the property seeded:

```text
Property falsified after 526 run(s) and 20 shrink(s)
{"row":"a","value":some({"place":{"kind":"leftOut","wasKept":false},"stored":{"kind":"undecided"},"accepted":[],"reverted":[],"edits":{}}),"here":false} is not on the server, waiting, on a line or named: expected false to be true // Object.is equality
Ordering: {"_tag":"TakeUp","row":"a","to":"out","beside":"no","as":"waiting"}, {"_tag":"Decide","row":"a","to":"acceptedOut"}, {"_tag":"TakeUp","row":"a","to":"acceptedOut","beside":"refused","as":"waiting"}, {"_tag":"Decide","row":"a","to":"accepted"}, {"_tag":"Decide","row":"a","to":"acceptedOut"}, {"_tag":"Reload"}
Replay: [0,"5903557278919753",525,32,[3,8,11,12,3,4,4,1,1,0,1,9,0,6,1,0,5,0,2,5],"PropertyError"]
```

Seed `-7675454253259129`, against b7d94590, `src` from b7d94590^:

```text
Property falsified after 499 run(s) and 18 shrink(s)
row b: she picked some({"place":{"kind":"leftOut","wasKept":false},"stored":{"kind":"undecided"},"accepted":[],"reverted":[],"edits":{}}), and the server holds some({"place":{"kind":"open"},"stored":{"kind":"undecided"},"accepted":["unitCost"],"reverted":[],"edits":{}}) with no line: expected false to be true // Object.is equality
Ordering: {"_tag":"SomeoneElse","row":"b","to":"acceptedOut"}, {"_tag":"Match"}, {"_tag":"SomeoneConfirms"}, {"_tag":"PressConfirm"}, {"_tag":"ConfirmFails"}, {"_tag":"TakeUp","row":"b","to":"accepted","beside":"another","as":"landed"}, {"_tag":"OtherAnswerSent"}, {"_tag":"SomeoneReopens"}, {"_tag":"SomeoneElse","row":"b","to":"accepted"}, {"_tag":"SettleAll","which":"theirs"}
Replay: [0,"-7675454253259129",498,30,[0,8,1,1,3,0,1,5,2,3,0,6,12,10,0,0,10,10],"PropertyError"]
```

Seed `7065129212828743`, against b7d94590, `src` from b7d94590^:

```text
Property falsified after 374 run(s) and 25 shrink(s)
row c: the line says some({"place":{"kind":"leftOut","wasKept":false},"stored":{"kind":"undecided"},"accepted":["unitCost"],"reverted":[],"edits":{}}) was decided since by someone else or another tab, and only this tab wrote it: expected false to be true // Object.is equality
Ordering: {"_tag":"SomeoneElse","row":"a","to":"out"}, {"_tag":"Decide","row":"c","to":"acceptedOut"}, {"_tag":"ServerTakesSave","which":"last"}, {"_tag":"SaveAnswers","which":"last"}, {"_tag":"Match"}, {"_tag":"Match"}, {"_tag":"TakeUp","row":"a","to":"acceptedOut","beside":"another","as":"waiting"}, {"_tag":"Settle","row":"a","which":"theirs"}, {"_tag":"TakeUp","row":"c","to":"nothing","beside":"another","as":"refused"}
Replay: [0,"7065129212828743",373,22,[0,13,3,6,0,1,0,4,5,0,1,1,0,5,8,0,0,0,2,6,4,10,0,6,0],"PropertyError"]
```

Seed `-5469710740912195`, against b7d94590, `src` from b7d94590^:

```text
Property falsified after 6 run(s) and 15 shrink(s)
row a is sent as the server refused it: expected true to be false // Object.is equality
Ordering: {"_tag":"TakeUp","row":"a","to":"accepted","beside":"another","as":"landed"}, {"_tag":"Leave"}, {"_tag":"OtherAnswerSent"}, {"_tag":"SomeoneElse","row":"a","to":"out"}, {"_tag":"OtherAnswerArrives"}, {"_tag":"Settle","row":"a","which":"first"}, {"_tag":"ComeBack"}, {"_tag":"SomeoneElse","row":"a","to":"kept"}, {"_tag":"TakeUp","row":"a","to":"accepted","beside":"no","as":"waiting"}, {"_tag":"SaveRefused","which":"last"}
Replay: [0,"-5469710740912195",5,0,[18,10,0,0,1,2,1,4,6,0,17,14,3,1,1],"PropertyError"]
```

Seed `1376949052012291`, against 1a8ecfc1, `draftWorld.ts` from 1a8ecfc1^:

```text
Property falsified after 237 run(s) and 16 shrink(s)
row a waited and goes as a live press: expected true to be false // Object.is equality
Ordering: {"_tag":"ReturnToTab"}, {"_tag":"Decide","row":"a","to":"out"}, {"_tag":"TakeUp","row":"a","to":"out","beside":"refused","as":"waiting"}, {"_tag":"ServerTakesSave","which":"last"}, {"_tag":"ServerTakesRead"}, {"_tag":"ReadArrives"}, {"_tag":"Decide","row":"a","to":"kept"}
Replay: [0,"1376949052012291",236,14,[3,4,4,7,0,10,8,10,1,3,3,10,4,8,4,0],"PropertyError"]
```

Seed `22`, against 4ee66ba0, `draftWorld.ts` from 4ee66ba0^:

```text
Property falsified after 907 run(s) and 9 shrink(s)
row a is sent as the server refused it: expected true to be false // Object.is equality
Ordering: {"_tag":"TakeUp","row":"a","to":"accepted","beside":"another","as":"refused"}, {"_tag":"SomeoneConfirms"}, {"_tag":"SomeoneReopens"}, {"_tag":"Settle","row":"a","which":"first"}, {"_tag":"OtherAnswerSent"}, {"_tag":"Decide","row":"a","to":"accepted"}, {"_tag":"TakeUp","row":"a","to":"out","beside":"no","as":"refused"}, {"_tag":"OtherAnswerArrives"}, {"_tag":"Reload"}
Replay: [0,"22",906,54,[3,14,11,14,9,8,8,8,8],"PropertyError"]
```

## Step 8, the slow tests replayed and the live one run

The breach check against the real service is `apps/inventory/test/server/Pwned.live.test.ts`, in a third Vitest
project of the app, `live` (`*.live.test.ts`), run by the package task `test:live`, which is never cached.
`test:slow` now has the fast tests' inputs and is replayed; the CLI's two slow files share the definition and are
replayed with it. `check:full`, `bun run test` and CI's `slow` job run both. Run on 2026-11-26:

| Trial | Result |
| --- | --- |
| `turbo run test:slow test:live`, twice | First: 4 tasks run, 73 s. Second: both `test:slow` replayed, `test:live` run again, 2.8 s |
| A line added to `packages/catalog/model/src/Item/ItemSearch.rules.ts` | the app's `test:slow` hash changes |
| To `apps/inventory/src/server/App.ts` | the app's changes; the CLI's does not |
| To `packages/tooling/tool/cli/src/bin.ts` | the CLI's changes; the app's does not |
| To `packages/ontology/src/Constructs.rules.ts`, which the app does not import | neither changes |

Nothing in the app's slow tests reads a file outside its own folder or a package it imports (its migrations, seeds
and `wrangler.jsonc` are in the folder), so the default inputs hold what they read. Seen on CI in pull request 27's runs.

## Step 10, fewer property runs on a pull request

`PROPERTY_RUNS` is read once, in `vitest.shared.ts`, through Effect's `Config` (`full` or `short`; unset is `full`;
any other value stops the test run at its start and names what it expected), and handed to every test through
Vitest's `provide`. A test reads it with `runsOf({ full, short })` (`packages/catalog/model/test/support.ts`);
`WaitedRows.property` asks for 2,000 and 500. The `test` task names it in its `env`, so it is in the hash and strict
mode lets it through.

CI sets `short` on a pull request only, and only while no cache is shared (`vars.TURBO_CACHE_API` is empty), in a
step of `rest` and `web` that writes it to the job's environment: the cache's writers leave it unset, so a pull
request that set it could replay no `test` task (found by the review of step 9; decision "property run counts once
the cache is shared"). A push leaves it unset, as a workstation does: turbo hashes unset, empty and `full` as three different values (seen
below), so only unset lets a push and a workstation share a result made at today's counts once the cache is shared
(step 9). The nightly's proofs job runs the model's tests again with nothing replayed and the variable unset. Run on
2026-11-26:

| Trial | Result |
| --- | --- |
| `WaitedRows.property.test.ts` alone, unset | 37.6 s |
| The same, `short` | 6.4 s |
| The same, `sohrt` | stopped at start: `Expected "full" \| "short" at ["PROPERTY_RUNS"]` |
| `@inventory/catalog-model#test` hash: unset, `short`, `full`, empty | four different hashes |
| The model's whole `test` task under turbo, `short` | 21 files passed, 6.2 s |

Only the one property moved; the three others at 2,000 (`ItemFields.arbitrary`, `Row.property`, the xlsx oracle)
take a few seconds each and keep their counts, as the decision named only this one.

## Step 15, the slow tests on two workers

The slow job ran `test:slow` and `test:live` two tasks at a time with one Vitest worker each. Its one long task,
`@inventory/app#test:slow`, then ran its 44 files one after another: their times add up to 602 s of the task's 676 s
(run 47050687871), while turbo's other slot sat empty once `@beep/repo-cli#test:slow` ended at 101 s. The job now
gives each task two workers (`VITEST_MAX_WORKERS: 2` in `ci.yml`), the four cores of the runner for two tasks. Nothing
it runs changes: the same files, the same limits, the same `PROPERTY_RUNS`. The workstation already runs these files
side by side (no `VITEST_MAX_WORKERS`), so none of them leans on running alone.

Timed on five hosted runs before it stayed, as `docs/standards/engineering.md` asks of a job given more workers: the
slow job took 533 to 661 s against a median of 964 s before ([history](history/2026-12-03-slow-two-workers.md)). The two longest files bound the task from below: `Stack.slow.test.ts` (165 s) and `WriteLimits.slow.test.ts`
(152 s).

## Step 13, why the proofs take twice as long

Found and not fixed: each fix changes the model, the pinned prover or the target, so the choice is Benjamin's.

**When.** "The model's proofs" on main's pushes, from GitHub's job times: 301 to 347 s up to 8e1c6fc1 (2026-11-29,
23:30 UTC), then 526 to 780 s from e10d449e (23:34) on, in every run since. The one change to the proofs' inputs
between them is #226 (051a28b6), which carries 4e833d13 "read review undo and redo history": `DecideRow` and
`ActCounted` gain an optional `redoes`, and `Deciding`'s paths go from 197 to 237 (its own test holds the number).
In the job, `@inventory/catalog-domain#prove` is the only long task (680 s of 681 s in run 46335827005), and in it
`Deciding.prove.test.ts` is the only long file: 649 s of 650 s on the workstation; the seven others take 0.2 to 9 s.

**Why.** The prover asks Z3 (WebAssembly, one question at a time, a fixed work limit of 40,000,000 and 60 s) whether
each path can be taken. Timing every question of `Deciding`'s proof, in a copy of the installed prover that writes
one line a question (`node_modules` only, nothing committed):

| | Questions | Z3 cannot answer | Their time | All the others |
| --- | --- | --- | --- | --- |
| 4e833d13^ (197 paths) | 569 | 6 | 208 of 214 s | 6 s |
| main (237 paths) | 1,373 | 12 | 577 of 589 s | 12 s |

Every question Z3 cannot answer is the same one: may this path be taken when the row's history is longer than
`MOST_BELOW` (`(> (str.len |read2.state.below|) 1000000)`), the branch where the oldest history is let go
(`Review/Deciding.transition.ts:301`, `Row/events/RowDecided.event.ts:113`). Z3's strings cannot settle a text of a
million characters within the limit, so each such question spends 15 to 60 s and comes back unknown, and the prover
takes the path as possible (`Check.feasible`: anything but "unsat" is a path), which is sound and decides nothing.
4e833d13 doubled the paths that reach that branch, six to twelve, and so the proof's time. Ten of the twelve stop at
the work limit and two at the 60 s clock; on a slower runner more stop at the clock, which is why CI's times spread
from 485 to 751 s.

Ruled out: the `redoes` copy's own branch (`...(O.isSome(redoes) ? ... : {})`): copying the value as it is keeps 237
paths and 631 s. A history bound of 1,000 in place of 1,000,000, tried as an experiment only: Z3 ran out of its
2 GiB memory and the run stopped.

What each fix would change is in the decision
[how the proofs get back under the limit](../../explorations/ideal-architecture/decisions/2026-11-29-ci-speed-step-13-how-the-proofs-get-back-under-the-limit.md);
Benjamin chose to carry the history's length as a whole number.

### The fix, `belowSize`

Both row events set `belowSize` from the text they write. The decision event and `AndWhatWasBelowStaysBelow` use the
number to decide when to cut the history. The row codec computes the length when a stored snapshot lacks the field.

Local solver traces for `Deciding`, each with 1,373 questions and 237 paths:

| Build | Proof | Unanswered | Time spent on unanswered questions |
| --- | ---: | ---: | ---: |
| Before step 13 | 589 s | 12 | 577 s |
| `belowSize` with the length relation as a starting invariant | 628 s | 12 | 607 s |
| `belowSize` without the starting invariant | 19 s | 0 | 0 s |

The starting invariant makes the numeric comparison depend on the string's length again. The row's
`ARowKeepsTheSizeOfBelow` transition checks the relation on the state an event leaves. `Deciding` and `Undoing`
prove that transition. The eight domain proofs passed together in 18.88 s locally with the transition in place.
The pull request's hosted proofs job must finish in under 450 s with no replay. The same job took 669 s on #289's run
(46346616658).

On #308's first head (`b7ab7987`), [run 46356743181](https://github.com/kriegcloud/inventory-import/actions/runs/46356743181)
finished the proofs in 45 s with zero of three tasks replayed. `Deciding` took 17.431 s, down from 638.266 s on the
baseline run. The search job caught the new transition's missing rule-count update. The test and its documentation
now expect 149 proved rules, and the transition states its full claim in the lock. The corrected head needs its own
hosted run.

## Choices made along the way

- 2026-11-26: the CLI is not made a dependency of the six packages whose `check` runs it, as the audit proposed.
  The boundaries law says nothing depends on tooling, and changing a law to save the other packages' type-checks on
  a CLI-only merge is not worth it: those are seconds, in the job that is not the longest. Every package's `check`
  still reruns on a CLI edit, as before; no test, proof or build does.
- 2026-11-26: `check:ci` no longer runs the slow tests. The law on the three check scripts lets a job's command be
  one of them with a filter, not a fourth list of root tasks kept by hand; so `rest` is `check:ci` without the
  catalog's screens, and `slow` runs `turbo run test:slow` itself.

- 2026-11-26: main's forced run covers the check job's tasks and not the proofs. His answer named tests, slow tests
  and the build; type-check and lint are forced with them because they are seconds. Forcing the proofs on every
  push would put 8 to 11 minutes back on main, and the nightly already forces them.

## December 21 workload comparison

The [Google Workspace merge](https://github.com/beep-effect/inventory-import/actions/runs/50899052925)
and the [routing merge](https://github.com/beep-effect/inventory-import/actions/runs/50915680766)
both passed CI. Between `a04ec2c364` and `9392768b38` neither merge changed the CI workflows
or partition table. I checked the seven package commands in the reusable workflow against
the updated engineering standard at `9392768b38`. Each still sets concurrency to two
and continues after a failure. A push runs the jobs selected by its plan.

## Full check on December 21

The workstation ran both commands on main at `a04ec2c364`. The standard check passed
920 of 920 tasks. The full retry exited zero with 949 of 949 successful, including
915 cache hits (Turbo summary `3Nnytvt4qazHZIXxn73pTEm8t8N`).

I compared that revision with `5c20c12e84`. The [Workspace comments](https://github.com/beep-effect/inventory-import/pull/2229)
and [model routing](https://github.com/beep-effect/inventory-import/pull/2232) passed their main checks.
[PR #2230](https://github.com/beep-effect/inventory-import/pull/2230) passed its checks and added
a cleanup before Turbo starts. Its regression test checks that a deleted example is gone
when the child starts. The task list and partitions stayed the same. I therefore count
the earlier pass for that workload, with the cleanup covered separately by the CLI test.
The workstation run predates the cleanup. [Main CI](https://github.com/beep-effect/inventory-import/actions/runs/50925955065)
has its own result for the combined tree.
