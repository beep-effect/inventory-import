---
type: History
title: check-relevance step 1, the report prints local runs
description: ci relevance gains a local section read from the host's check record and the turbo summaries each run's worktree kept, the task time a change could not fail with no line, and what the record could not tell.
---

The second half of [step 1](../PLAN.md): `bun run beep ci relevance` prints the window's local check runs of this host
and the local task time a change could not fail, as [objective 2](../SPEC.md#objective) and the decision
[local runs are reported, with no line yet](../../../explorations/check-selection/decisions/2026-12-09-local-runs-are-reported-with-no-line-yet.md)
ask. The first half, the record keeping the paths, is [its own history](2026-12-09-step-1-record-paths.md). The step
stays `doing` until a week of local runs is printed from `main`.

## What was built

- **Schema** (`Relevance.schema.ts`): `LocalPaths` (what a run's record makes of its change's paths: `Kept`,
  `NotAllKept`, `NotRecorded`, `WholeTree`), `KeptSummary` (one file of a worktree's `.turbo/runs` and when it was
  written), `LocalRunRelevance`, `LocalApart`, `LocalTotals` and `LocalRelevance`; `RelevanceReport` gains `local`, so
  `--json` carries it.
- **Service** (`RelevanceTimes.service.ts`): `summaries(worktree)` lists a worktree's turbo summaries with their write
  times, and `local({ file, changed })` reads one into its tasks' facts by the report's own `taskFactsOf`. Nothing local
  is cached.
- **Rules** (`RelevanceLocal.rules.ts`): the runs that started in the window, not on CI; a summary belongs to the run
  of its worktree that noted a turbo run and ran when it was written (the innermost of two); a push's step takes its
  push's paths; a push itself is left out of the rows, its record noting its steps' turbo runs. Task time is
  `overlapShares` over the run's tasks: the tasks running at one moment share it equally, and time outside turbo's
  tasks is not counted. A run is judged by `taskVerdicts` only when its record kept every path; the minutes by verdict
  come from `sharesByVerdict`, now shared with a reached CI job's (`jobPart`). No second reader and no second rule.
- **Lines**: one row for each finished run with a turbo run noted (paths, wall and task minutes, whole tree, not
  reached, share, summaries found), the minutes not reached by cause, the judged share with "no line is set", and the
  runs counted apart.
- **Tests**: `Relevance.test.ts` gains the local rules (window, paths, a push's step, the summary's owner, the task
  time and the totals and lines); `Relevance.property.test.ts` generates every new schema. The check record's line
  builders moved from `CheckHistory.test.ts` to `test/support/checkRecord.ts`, shared by both.

## What the record cannot tell, said in the report

- **A record older than the paths** (before #1466), or a run of a change that ended before it read them: "paths not
  recorded", counted apart with its task time, never as reached or not.
- **A run over the whole tree** (`bun run check`, `check laws` and the like) keeps no paths by design: "runs of the
  whole tree", counted apart.
- **Paths cut at 100**: "paths not all kept", counted apart, since a task reached only by a path not kept cannot be
  told.
- **A run stopped before its turbo run ended** notes no turbo run, and turbo writes no summary for it: its task time
  cannot be told. When this was written, 78 of the 216 end lines on this host were `Interrupted` with no turbo note, among them both runs that
  first kept their paths (`mxg0ak44-xx3tfy`, `mxg0nh0o-5dbvz7`).
- **Summaries gone**: a worktree removed, `leftovers --remove` (a week), or a push's step run in a clone of the lease
  folder, removed when the push ends. The run is named ("0 of 1 turbo runs' times found") and counted; its task time
  is a floor.
- **The summary's owner is told by time**: the record does not name a run's summary file, so two recorded runs of one
  worktree at once share the window, and the innermost takes the file.

## Measured

`bun run beep ci relevance --since 2026-12-05T00:00:00Z --until 2026-12-05T01:00:00Z --lookback 2`, local section
(13 merged pull requests, 509 calls of the core quota, none from the cache):

```text
Local check runs on this host started from 2026-12-05T00:00:00Z to 2026-12-05T01:00:00Z: 19 finished, 10 of them with a turbo run noted (/home/worker/.cache/beep/check-records/tbk-worker.ndjson); a run stopped before its turbo run ended notes none, and its task time cannot be told

Run              Kind      Worktree          Started               Paths         Wall min  Task min  Whole tree  Not reached  Share  Notes
mx9nkbl1-dcmx1z  Changed   website-lazy-app  2026-12-05T00:06:42Z  not recorded  7.5       0         -           -            -      0 of 1 turbo runs' times found
mx9nqr8f-gf4z76  Changed   website-lazy-app  2026-12-05T00:11:42Z  not recorded  5.7       10.6      -           -            -
mx9nwfds-z06gty  PushStep  hold-check        2026-12-05T00:16:06Z  not recorded  12.2      0         -           -            -      0 of 1 turbo runs' times found
mx9ozgs4-2foai8  PushStep  website-lazy-app  2026-12-05T00:46:28Z  not recorded  12.5      37.5      -           -            -
(six more rows, each with 0 of 1 turbo runs' times found)

Judged: 0 runs, 0 task min; not reached: 0 min, - (no line is set). Whole tree: 0 min.
Apart, not judged: paths not all kept 0 runs, 0 task min; paths not recorded 13 runs, 48.1 task min (written before records kept paths, or ended before reading them); runs of the whole tree 0 runs, 0 task min.
Turbo times not found: 8 runs, their task time a floor (the worktree or its summaries removed, or a push's step run in a clone since removed). Pushes: 6, their turbo runs counted in their steps. Not ended: 0.
```

The window asked for first, 2026-12-08 to 2026-12-09, holds no local run on this host: the record has none on 7 or 8
December. 2026-12-09 from 10:00 to 11:05 held the two runs that first kept paths; both were interrupted and noted no
turbo run, so the section printed "2 finished, 0 of them with a turbo run noted".

## Not checked

- No real run was judged: no run on this host both kept its paths and left a summary that is still there. The judged
  path is checked by the tests only.
- The local section is printed only after the whole GitHub read; it cannot be read alone.
- Not run: `bun run check:changed` and `bun run check`, the doc-ledgers law (it needs every package's documentation
  model). Run: the CLI package's type-check, the Relevance, check history and `ci` tests, `laws clones` and the other
  laws named in the hand-back, `docs check`, `docs commands --write`.

## Second part: the record keeps more, and the local half reads alone

Benjamin answered the hand-back's questions by dialog on 2026-12-09, each as recommended
([14](../../../explorations/check-selection/decisions/2026-12-09-a-whole-tree-local-run-keeps-the-branchs-paths-and-is-judged.md),
[15](../../../explorations/check-selection/decisions/2026-12-09-ci-relevance-reads-the-local-half-alone-with-local.md),
[16](../../../explorations/check-selection/decisions/2026-12-09-a-stopped-run-notes-its-turbo-run-with-counts-unknown.md)).
On the branch `check-relevance/step-1-local-runs-2`, built on the first:

- A run of the whole tree outside CI keeps, at its start, the branch's changed paths against `origin/main` in its
  record's `covered` (`branchPaths` in `CheckChange.task.ts`, read by `recordedRun`), and the report judges it. A run
  recorded before stays apart as "runs of the whole tree recorded before they kept the branch's paths"; more than 100
  paths stay "paths not all kept".
- `ci relevance --local` reads the check record and the kept summaries for the window and asks GitHub nothing; with
  `--json` it prints one document (`LocalReport`). The window is read by `windowSpan`, which `censusWindow` now uses.
  The full report is unchanged.
- A run stopped while turbo runs notes that turbo run with `stopped: true` and no counts. `TurboNote.stopped` decodes
  as `false` from a line written before. The report counts a stopped run's time from a kept summary, notes "stopped
  in n" on its row, and says how many stopped runs had none.

Tests: a whole-tree run in a tree with `origin/main` keeps the branch's two paths; a stub turbo interrupted mid-run
is noted stopped with no counts; an old turbo note decodes as not stopped; the local rules count a stopped run with
and without a summary; `ci relevance --local --json` with every GitHub, census-cache and CI-times read set to die
prints the judged run and reads nothing else.

`bun run beep ci relevance --local` on this host, 2026-12-09, the last seven days (no GitHub call; 114 rows, cut):

```text
Local check runs on this host started from 2026-12-02T19:54:54Z to 2026-12-09T19:54:54Z: 220 finished, 114 of them with a turbo run noted (/home/worker/.cache/beep/check-records/tbk-worker.ndjson); a run stopped while turbo ran notes that turbo run with its counts unknown, and a line written before it did notes none
Task time: the minutes a run's turbo tasks ran, the tasks running at one moment sharing it equally, from the summaries its worktree kept in .turbo/runs written while it ran; time outside turbo's tasks is not counted. A task is judged as in CI, only when the record kept every path of the change. No line is set for local runs yet.

Run              Kind      Worktree                      Started               Paths         Wall min  Task min  Whole tree  Not reached  Share  Notes
mx9n6cp0-oxkjzn  Changed   hold-check                    2026-12-04T23:55:50Z  not recorded  14.9      14.9      -           -            -
mx9nkbl1-dcmx1z  Changed   website-lazy-app              2026-12-05T00:06:42Z  not recorded  7.5       0         -           -            -      0 of 1 turbo runs' times found
mx9nqr8f-gf4z76  Changed   website-lazy-app              2026-12-05T00:11:42Z  not recorded  5.7       10.6      -           -            -
(109 more rows)
mxggowbj-dicmsf  Changed   check-selection-step-5        2026-12-09T18:28:41Z  23            75        74.9      8.7         19.4         25.9%

Local task minutes not reached, by cause
a forced run                       0
task inputs wider than the change  0
no cache result                    19.4

Judged: 5 runs, 74.9 task min; not reached: 19.4 min, 25.9% (no line is set). Whole tree: 8.7 min.
Apart, not judged: paths not all kept 0 runs, 0 task min; paths not recorded 122 runs, 315.6 task min (written before records kept paths, or ended before reading them); runs of the whole tree recorded before they kept the branch's paths 56 runs, 345.2 task min.
Turbo times not found: 90 runs, their task time a floor (the worktree or its summaries removed, or a push's step run in a clone since removed); 0 of them stopped while turbo ran, with no summary kept. Pushes: 37, their turbo runs counted in their steps. Not ended: 15.
```

Of the 5 judged runs, one noted a turbo run: the other four kept their paths and noted none, so they are judged with
no task time and the table, which lists only runs with a turbo run, does not show them. No run on this host was stopped while this code
ran, so "0 of them stopped while turbo ran" is from the tests alone.

## Not checked, second part

- No real run was stopped under the new runner; the stopped note is checked by the test's stub turbo only.
- Not run: `bun run check:changed`, `bun run check`, the Fallow discovery, the doc-ledgers law. Run: the CLI
  package's type-check, the Relevance, census, check record, recorder, history and `ci` tests, `laws` clones,
  imports, tags, misused-spread, opaque-structs, schema-types, fn-return, module-headers, native-arrays and cycles,
  oxlint on the changed files, `docs commands --write` and `docs check`.
