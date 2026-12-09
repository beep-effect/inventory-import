---
type: History
title: "check-relevance step 0, the report"
description: "What `bun run beep ci relevance` was built to count, how it judges a job and a task, what it cost to run over one day, and what that day printed; the before week is not read here."
---

# Step 0: the report

Built on 2026-12-09 on the branch `check-relevance/step-0-report`, from `origin/main` `08107df74`. The step stays
`doing` until the before week is read from `main`.

## What was built

- `Relevance.schema.ts`: turbo's kept times as `--summarize` writes them (only the fields read), the facts of each
  timed task kept for a run, a job's verdict (`Planning`, `Gate`, `Reached`, `NotReached`, `Unmapped`), a task's
  (`Reached`, `WholeTree`, `Replayed`, `Irrelevant` with its cause), and each merged pull request's minutes by event
  and cause, with the window's totals and the documents-only median and p90.
- `Relevance.rules.ts`: the pure rules. A pull request's runs are its own `pull_request` runs (the census's
  `pullRequestOf`), its merge groups' (the queue's branch names it) and the push its merge made (the first push run on
  `main` from a minute before the merge to fifteen after, given to the latest merge before it). A job is judged by
  `planFor`, asked as for a pull request with the pull request's paths; a matrix row's name splits on " + " into
  partition names. A task is reached when a changed path is among the files turbo hashed for it in that run, or a task
  it waits for is reached. `WholeTreeLaw` names are reached and shown apart, and a replay is not counted against the
  change. Any other task that ran is `ForcedRun` (its turbo command had `--force`, or it is a merge group's job whose
  partition's runner forces), `WiderInputs` (reached only through turbo's global inputs or the lockfile) or
  `NoCacheResult`.
- `RelevanceTimes.service.ts`: downloads a run's `turbo-runs-*` artifacts for its reached jobs with
  `gh run download`, keeps only the changed paths among each task's inputs, and caches the facts in
  `~/.cache/beep/ci-relevance/<owner>/<name>/<run>-<attempt>.json`.
- `Relevance.task.ts` and `Relevance.command.ts`: `bun run beep ci relevance [--since] [--until] [--repo] [--budget]
  [--lookback] [--json]`, registered on the `ci` group (one line in `Ci.command.ts`). Jobs come through
  `ci census`'s `runsWithJobs` (its quota check, cache and budget); the kept times have their own plan, in the
  census's `CallPlan`, under the same half-of-what-remains rule.
- Tests: `test/Relevance.test.ts` and `test/Relevance.property.test.ts`, 28 cases: every new schema generates only
  valid values, the kept times' JSON round-trips, and billed minutes are shared whole. No test calls GitHub.

## The two open items of step 0

- **A run cancelled by a newer push** counts in the pull request's minutes, as `ci census-pulls` counts it, and is
  shown apart (`cancelledMinutes` by event, and in the totals line). Its jobs are judged as any other. Its kept times
  are not read (its artifacts are not whole), so its reached jobs count as reached. Settled by the census's practice.
- **How a job's billed minutes are shared among its tasks** is a choice, asked of Benjamin. Built: each moment of the
  job's turbo time is shared equally among the tasks running in it, and the job's time outside its tasks (setup,
  install) is shared in the same proportions, so a job whose every task the change could not fail is irrelevant
  whole. Only `billedShares` in `Relevance.rules.ts` changes with the answer.

## Measured: one day

`bun run beep ci relevance --since 2026-12-09T00:00:00Z --until 2026-12-09T10:55:00Z --lookback 3`. It ran first with
`--budget 1200`, which read the jobs and the kept times of 124 runs in 1,197 calls and left 58 runs; then without a
budget, 432 calls; then twice more from the cache after two fixes, 9 calls each. The cost of a first read: **1,629
calls of the core quota for 53 merged pull requests, about 30 each**. About 190 went to the jobs and the rest to the
kept times, 177 runs at about 5.5 calls a run. A week of a hundred merged pull requests is therefore about 3,000
calls and needs `--budget` over two hours; the help says so.

```text
Pull requests merged from 2026-12-09T00:00:00Z to 2026-12-09T10:55:00Z: 53
Billed minutes: each job's length rounded up to a whole minute, the planning job left out; a task's share of its job's minutes is its share of the time its job's tasks ran.
Not reached: a job the plan leaves out for the change; inside a reached job, a task no changed path reaches through its own inputs or a task it waits for, which ran (was not replayed). Whole tree: laws listed as reading everything, counted as reached.

Pull   Class      Files  PR min  Queue min  Push min  Billed  Jobs not reached  Tasks not reached  Whole tree  Irrelevant  Notes
#1435  code       25     384     83         34        501     0                 208.3              21          41.6%       20 reached jobs without kept times
#1453  documents  7      21      80         33        134     87                27.5               12.3        85.5%
#1441  code       20     161     79         0         240     0                 138                13.2        57.5%       not in the table: Fallow
#1449  documents  14     40      102        33        175     118               31.6               12.4        85.5%       2 reached jobs without kept times
#1446  code       6      211     106        31        348     0                 46.7               15.5        13.4%       not in the table: Fallow
#1442  code       8      152     73         34        259     0                 95.7               11.8        37%         not in the table: Fallow; 11 reached jobs without kept times
#1445  code       2      49      85         33        167     40                55                 11.1        56.9%
#1444  documents  2      20      78         0         98      62                24.1               7.3         87.8%
#1443  documents  4      20      70         0         90      57                22                 6.4         87.8%
#1440  documents  1      43      94         0         137     93                26.3               10.9        87.1%
#1439  code       3      54      91         35        180     52                58.2               9.6         61.2%
#1438  code       2      44      114        33        191     0                 119.5              11          62.6%       11 reached jobs without kept times
#1423  code       21     540     114        36        690     0                 74.8               30.5        10.8%       not in the table: Fallow
#1436  documents  1      21      79         37        137     87                29.4               13.6        85%
#1434  documents  2      21      74         33        128     82                27.2               11.9        85.3%
#1417  code       75     146     81         30        257     0                 107.7              19          41.9%       not in the table: Fallow
#1430  code       2      58      99         35        192     62                53.9               11.8        60.3%
#1431  code       9      0       107        32        139     0                 96.6               7.3         69.5%
#1388  code       17     260     80         0         340     47                102.6              17.7        44%         6 reached jobs without kept times
#1429  documents  6      21      77         35        133     84                29.3               12.8        85.2%
#1421  code       11     159     88         36        283     55                75.6               20.7        46.2%       not in the table: Fallow; 6 reached jobs without kept times
#1425  documents  3      70      78         32        180     105               35.4               28.4        78%
#1427  documents  3      45      82         31        158     98                28.8               16.5        80.2%       2 reached jobs without kept times
#1428  documents  1      25      73         33        131     84                25.6               14.5        83.7%
#1426  documents  1      23      80         36        139     90                22.4               15.6        80.9%
#1424  code       11     76      85         0         161     0                 66.4               6.5         41.2%       not in the table: Fallow
#1416  code       39     0       101        38        139     0                 61.6               16.9        44.3%
#1415  documents  4      46      72         0         118     74                20.5               16.6        80.1%
#1413  documents  5      46      103        37        186     117               30.3               29.7        79.2%
#1420  code       26     91      113        0         204     0                 137.7              11.4        67.5%
#1419  documents  4      0       74         34        108     69                21.1               13.4        83.5%
#1414  documents  4      26      79         40        145     88                25.4               24.6        78.2%
#1418  documents  2      21      73         35        129     83                21.1               18.3        80.7%
#1412  code       100    455     94         39        588     0                 21                 38.3        3.6%        paths not all read: every job counted reached; not in the table: Fallow; 22 reached jobs without kept times
#1406  code       11     187     0          75        262     74                57.1               17.7        50.1%       6 reached jobs without kept times
#1399  code       34     219     0          0         219     0                 61.8               11.5        28.2%       not in the table: Fallow; 11 reached jobs without kept times
#1398  code       9      39      0          81        120     29                59.2               12.8        73.5%
#1389  code       16     498     0          115       613     0                 144.2              15.2        23.5%       not in the table: Fallow; 46 reached jobs without kept times
#1387  code       68     343     0          0         343     0                 159.1              19.7        46.4%       not in the table: Fallow
#1392  code       77     351     83         0         434     0                 15.3               16.6        3.5%        not in the table: Fallow; 34 reached jobs without kept times
#1411  code       20     139     0          94        233     0                 14.8               12.4        6.3%        not in the table: Fallow; 11 reached jobs without kept times
#1385  code       23     204     0          0         204     0                 54.5               12.4        26.7%       not in the table: Fallow; 11 reached jobs without kept times
#1410  code       1      57      0          90        147     31                62.7               12.8        63.7%
#1409  code       1      44      0          0         44      0                 20.2               4.8         45.8%
#1408  documents  1      24      105        81        210     133               41.7               20.8        83.2%       4 reached jobs without kept times
#1407  documents  4      22      161        0         183     120               17.2               10.4        75%         6 reached jobs without kept times
#1404  documents  2      0       393        81        474     325               65.6               22.1        82.4%       8 reached jobs without kept times
#1397  code       11     42      0          83        125     0                 85.7               15          68.5%
#1396  code       25     61      0          77        138     0                 53.1               12.2        38.5%
#1395  code       7      117     0          88        205     0                 89.9               18.5        43.8%
#1394  documents  12     25      0          0         25      11                3.8                7.9         59.3%
#1391  code       17     274     408        0         682     0                 163.1              27.7        23.9%       not in the table: Fallow; 55 reached jobs without kept times
#1376  code       40     364     0          0         364     0                 82                 10.9        22.5%       not in the table: Fallow; 34 reached jobs without kept times

Irrelevant minutes by cause
a job the change did not reach     2457
no cache result                    2028.7
a forced run                       1000.9
task inputs wider than the change  188.5

Billed: 12,230 min, 1,835 of them in cancelled runs; irrelevant: 5675.2 min, 46.4% against the 10% line (over the line). Whole tree: 819.9 min. Planning job: 8 min, not counted.
Documents-only changes: 21; billed minutes from the first push to main at the median 137 and p90 186, against the 5-minute line at the median (over the line).
Calls to GitHub: 9 made; runs read from the cache: 203; core quota: 4,807 of 5,000 remain until 2026-12-09T12:08:49Z. Kept turbo times: 165 runs from the cache, 0 downloaded.
```

### Against report 05 (acceptance, third line)

- **#1436** (one document): report 05 counted 21 billed minutes on its pull request and 79 in its group. This report
  prints 21 and 79, and 37 more on the push to `main`, which report 05 did not read.
- **#1438** (`.oxlintrc.json` and a document): report 05 counted 46 on its pull request; this report prints 44.
  Report 05 counted the preview and the Fallow audit (one minute each); this report reads `ci.yml` only. No job is
  "not reached" for #1438: a root file outside every workspace is an unknown path, and the plan runs every job for
  it. Its waste shows inside the jobs instead (119.5 task minutes).

### What the day says and does not

- Of 12,230 billed minutes, 46.4% went to work the change could not fail: jobs the plan leaves out 2,457 minutes,
  tasks none of whose inputs changed that found no cache result 2,029, forced runs 1,001, inputs wider than the change
  189. The whole-tree laws took 820 minutes, counted as reached.
- The documents-only median is 137 billed minutes (p90 186) from the first push to `main`, that push included.
- `--lookback 3` left out the first runs of pull requests opened more than three days before (#1431, #1416, #1419 and
  #1404 show 0 on their own runs). The week's read keeps the default, 7.
- "Not in the table: Fallow" is a job of `ci.yml` before #1435, counted as reached. "Reached jobs without kept times"
  are runs from before the jobs kept their times under these names, or whose artifacts were not found, counted as
  reached: on those pull requests the share is a floor.
- The plan is asked with today's workspaces and task inputs, not those of each pull request's day.
- Not read: the preview (`deploy.yml`) and the Fallow audit (`fallow.yml`). The census lists `ci.yml` only, and its
  GitHub service is ci-plan's.
- The before week was not read; it is read once the command is in `main`.

## After Benjamin's answers

Benjamin settled the two open items by dialog on 2026-12-09:
[a job's minutes are shared equally among the tasks running](../../../explorations/check-selection/decisions/2026-12-09-a-jobs-minutes-are-shared-equally-among-the-tasks-running.md),
as built, and
[the planning job is billed and never irrelevant](../../../explorations/check-selection/decisions/2026-12-09-the-planning-job-is-billed-and-never-irrelevant.md).
The output above was printed before the second: with it, the day's 8 planning minutes join the billed total (12,238
minutes), and the share stays 46.4%. A cancelled run's minutes count and are shown apart, as the census counts them.
