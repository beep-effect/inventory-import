---
type: Plan
title: "back-pressure, plan"
description: The steps of the back-pressure goal, what each returns and waits on, which are Benjamin's, and where the two readings are written.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`, `dropped`. A lane
writes what it measured in `history/<date>-<lane>.md` and links it from its status cell.

The report comes first: it replaces the [baseline](history/2026-12-10-baseline.md)'s 30 runs with a week, counts
refusals by check, and is what every later step is compared with.

| # | Step | Returns | Waits on | Status |
| --- | --- | --- | --- | --- |
| 0 | The report: the schema of a refusal (check, stage, harness, when written, when refused, when read), the edit record gaining the harness, the call's time and its peak memory, then `bun run beep check pressure` over the record and the runs of `ci.yml`, the late checks as a list, and the "before" week | the number, and the refusals counted by check and stage | nothing | done [the before week](history/2026-12-17-step-0-week.md) |
| 1 | The edit stage in every harness: Codex, Cursor, Junie and Grok run `bun run beep hook edit` after an edit as Claude Code does, each through its own hook or the nearest thing it has | four harnesses no longer wait for CI to hear a law | nothing | done [Junie refused](history/2026-12-17-step-1-junie-done.md) |
| 2 | Laws by file at the edit: every law on check-selection's by-file list joins the edit stage under the ceiling, and a law of that list left out is refused | the laws' refusals read in seconds | step 0; check-selection step 3 | done [the edit call under its limits](history/2026-12-29-step-2-the-edit-call-under-its-limits.md) |
| 3 | The type-check server: the schema of a question and an answer, the service contract, then one server a machine that the edit stage asks about the one file; its memory measured with several sessions | type errors read at the edit | step 0; Benjamin, for the measurement and the server's ceiling | done [shared service](history/2026-12-21-shared-checker.md) |
| 4 | The checks that read more than a file: each whole-tree law, the Fallow audit and the similar-code review, with what it can say at the edit or the commit under the ceiling, proved against the whole run, or the reason it stays in CI | the kinds that fail first most often, earlier or named | step 0's counts | done [check placement](history/2026-12-21-check-placement.md) |
| 5 | The red job told: the failing job's refusal lines reach the session that owns the pull request, which asks GitHub nothing more for them | the two minutes between asks, and the read of a log, gone | step 0 | done [told whole](history/2026-12-14-step-5-done.md) |
| 6 | The "after" reading against the line, over at least 20 late refusals with a known write time and at least 20 calls of one hook version, the documents, and the closing note | the goal's proof | steps 1 to 5 | done [the after reading](history/2026-12-29-the-after-reading.md) |
| 7 | The two checks around each shell command, the push guard (`hook bash`) and the secret hiding (`hook redact`), started from [one small prebuilt file](#step-7-the-two-shell-checks) | about 0.3 s less on every shell command | nothing | done [prebuilt file](history/2026-12-29-prebuilt-shell-hooks.md) |
| 8 | The edit check (`hook edit`) made faster: the repository's files [listed once per call](#step-8-a-faster-edit-check) | about 0.25 s less on an edit check, measured on one small file | nothing | done [the measurements](history/2026-12-29-step-8-measurements.md) |
| 9 | The five-minute refresh of the shared hook checkout builds step 7's file, only when it moved the checkout and the file no longer matches its sources | no shell command waits for the full checks because a merge changed one of the file's sources | step 7 | done [how often it was out of date](history/2026-12-29-prebuilt-shell-hooks.md#how-often-the-file-is-out-of-date) |

## Blocker

The [comparison on December 21](history/2026-12-21-refusal-steps.md) matched all 28 job counts.
The late list now has the steps behind those counts: all 32 refusing steps of `ci.yml` have
[a stage and a share](history/2026-12-29-late-check-steps.md). No step accounts for 99 of the 2,324 failures, and they are
listed as the remainder. The planner still selects Preview while the workflow keeps it off during local-only operation.

Every step is done, and nothing blocks the goal.

**No week was waited for and no file was frozen.** On December 29 Benjamin chose to
[count runs, not days](../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md). The hook's
version is the digest of every source file it loads, found by following imports from its two programs (`hookDigest` in
[HookDigest.task.ts](../../packages/tooling/tool/cli/src/commands/Hook/HookDigest.task.ts), 167 files on December 29). A
change to one of them starts a new version, which is judged on at least 20 calls of its own.

**The shared type checker looks after itself.** It was killed at its 2 GiB limit at 2026-12-25T03:29:51Z and was down
until 07:23:59Z, because it filled that limit in 6 to 9 hours of use. A user timer then restarted it every four hours. The
limit is unchanged. The orchestrator removed the timer on December 29, and three changes of that day cover its jobs:

- **Memory.** The server replaces its compiler when an answer leaves more than 1.25 GiB in use. In
  [a trial on the service](history/2026-12-29-the-checker-replaces-its-compiler.md) memory peaked at 1.80 GiB.
- **Failure.** When the compiler gives no answer within 10 seconds, the server
  [ends with a failure](history/2026-12-29-a-silent-compiler-restarts-the-checker.md) and the service starts a new one.
- **Merged code.** The five-minute refresh [restarts the server](history/2026-12-29-the-refresh-restarts-the-checker.md)
  when a file it loads has changed. The first real restart left it down for 90 seconds, which is
  [repaired](history/2026-12-29-the-restart-does-not-wait.md). The first one after the repair took 0.3 seconds
  ([the proof on the service](history/2026-12-29-the-restart-on-the-real-service.md)). That restart was provoked. A restart
  by a merge that changes a loaded file is covered by tests only.

**Long shell commands in Claude Code are followed again since 2026-12-29T08:58Z.** Claude Code on DankStation moves a
command to the background after 60 seconds. The workstation's shell hook, which is not in this repository, now keeps its
mark for such a command and compares the files again at each later shell command of the same session, until the command
has ended or two hours have passed. A session that runs no further shell command is not compared again. From
2026-12-25T04:18Z until the change the hook dropped its mark at 60 seconds, so a file changed later than that was neither
recorded nor judged. A reading over those days misses such edits.

For step 3, [two live sessions](history/2026-12-21-step-3-live-sessions.md) received type
errors from one temporary server. Benjamin chose a permanent ceiling of 2 GiB on DankStation.
Per [Benjamin's 2026-12-15 split-tracks ruling](../../explorations/check-selection/decisions/2026-12-15-split-dec-17-back-pressure-and-dec-22-ci-verdict.md),
steps 0–2 went ahead on `2026-12-17`, apart from the hosted CI goals.

## Step 7, the two shell checks

This step was handed over on December 24 by an audit of slow tool calls on DankStation. The audit reports that Benjamin
chose to have it built in this goal, after the measured weeks. Since December 29 it [waits for no week](../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md).

**What was measured, December 10 to 24.** The two checks take about 0.40 s together on each shell command, 0.21 s before
it and 0.19 s after it. Over about 45,000 commands that is 2.0 hours, of which about 1.2 can be saved. Most of the time
goes to starting bun, finding the shared copy with git and loading the hook commands. In a trial on a scratch copy, small
prebuilt files with the same rules took about 0.04 s together. The one for pushes still handed anything that looked like
a push to today's command. Two other hooks on that workstation run beside them, so the wait would fall to about 0.11 s
and not to 0.04 s.

**What to build.**

1. Build the two checks as one bundled file, and let the hook start that file.
2. Keep today's command as the fallback when the bundle is missing or older than its sources. These checks stop pushes
   and hide secrets, so a missing bundle must never mean that no check runs.
3. Prove that both give the same answer to the same input: pushes allowed and refused, and output with and without a
   secret.
4. Record which version answered, so that times before and after are not mixed. The edit record has a version for
   `hook edit` only, so these two need a record of their own.

## Step 8, a faster edit check

The same audit of slow tool calls on DankStation handed this step over on December 25. The audit reports that Benjamin
chose to have it done. It was agreed that this goal builds it after the measured weeks. Since December 29 it
[waits for no week](../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md).

**What was built: the files are listed once per call.** One call ran the same `git ls-files` over the whole repository
five times, each time to find the parts of one ledger. The fixing and the laws now share one list, and it is read again
when the fixing has added or removed a file. A test fails without that second read. This landed on December 29 in
[#2500](https://github.com/beep-effect/inventory-import/pull/2500), which starts a new version of the hook. The
[measurements](history/2026-12-29-step-8-measurements.md) hold the times before and after.

**No warm process.** A second part would have kept one process a checkout loaded between edits. On December 29 Benjamin
chose to [drop it](decisions/2026-12-29-drop-the-always-running-edit-check-process.md). The schema ownership hint
[stays in CI](../../explorations/check-selection/decisions/2026-12-25-leave-the-schema-ownership-hint-to-ci.md).

## Benjamin's

- **Step 3’s ceiling.** On December 21 Benjamin chose [2 GiB on DankStation](../../explorations/check-selection/decisions/2026-12-21-limit-the-shared-type-checker-to-two-gib.md)
  after the [initial measurement](history/2026-12-20-step-3-measurement.md) and the [live session results](history/2026-12-21-step-3-live-sessions.md).
- **The ceiling of a call**, answered 2026-12-17: 5 seconds and 1 GiB, each read at the 95th percentile of one hook
  version's calls
  ([decision](../../explorations/check-selection/decisions/2026-12-17-the-edit-call-ceiling-is-read-at-the-95th-percentile.md)).
- **The 90th percentile**, answered 2026-12-29: it covers
  [only what can answer early](../../explorations/check-selection/decisions/2026-12-29-the-three-minutes-cover-only-what-can-answer-early.md),
  and [the Fallow reviews stay out](../../explorations/check-selection/decisions/2026-12-29-the-fallow-reviews-stay-out-of-the-three-minutes.md).

## Open, to settle in the step that meets it

This is the list as it stood when the goal opened.

One that turns out to be a product or architecture choice is asked of Benjamin by dialog.

- Step 0: what "written" is for a refusal read in CI. The commit's time is known to GitHub and is later than the
  write; the edit record knows the write and holds no path to join on.
- Step 0: what "read" is for a refusal in CI: the job's end, or the session's first call that returns the log.
- Step 0: whether a refusal repeated on the next push of the same mistake counts once or twice.
- Step 1: what each of Codex, Cursor, Junie and Grok offers after an edit. A harness with no such hook gets the
  nearest thing it has, and the step says which and what it costs.
- Step 3: whether the server is the type-checker the packages' `check` task runs, kept open, and how it tells one
  worktree's files from another's.
- Step 4: whether the similar-code review can name its candidates for one file under the ceiling.
- Step 5: what carries the lines to the session: T3's watch of a pull request, a comment the session is told of, or
  another route. No new workflow file is added.

## Before and after

**Before, 2026-12-10 to 2026-12-17** ([the week](history/2026-12-17-step-0-week.md)). 2,324 late refusals, all
read in CI and none with a known write: the late checks have no median and no 90th percentile, so the number is
unmeasured, neither met nor missed. The four partitions of the root laws hold 38% of them, the two Fallow jobs 21%,
the documentation laws 7% and the build and test jobs 29%. The edit stage's calls on DankStation: 5,664 ms at the
95th percentile, 163 of 4,642 recorded peaks at 1 GiB or more, the highest 4.01 GiB.

**After, 2026-12-29T13:17:22Z to 15:16:00Z** ([the reading](history/2026-12-29-the-after-reading.md)). 29 late refusals, 25 of them read at the edit with a
known write time.

| | Before | After | Limit |
| --- | ---: | ---: | ---: |
| Median, over every late refusal | unmeasured | 1,028 ms | 40 s |
| 90th percentile, over those that can answer before a push | unmeasured | 1,368 ms | 3 min |
| Late refusals read only in CI | 2,324 of 2,324 | 4 of 29 | |
| Edit call, time at the 95th percentile | 5,664 ms | 1,368 ms | 5 s |
| Edit call, memory at the 95th percentile | 791 MiB | 242 MiB | 1 GiB |

The edit calls after are the 109 of hook version `e61886f27acd`. The type server peaked at 1.7 GiB of its 2 GiB. With every late
check counted the 90th percentile is over 3 minutes. The sample is two hours of Claude Code on one machine, and 24 of the
29 are type errors.

The [December 21 plan comparison](history/2026-12-21-plan-comparison.md) matched all 26 partitions.
Preview remains selected but cannot start while the local-only decision holds.

## Closing note

**What changed.** At the start every late refusal was read in CI. Now each harness checks the file it has just edited, the
laws that can judge one file run there, and one shared server refuses type errors. A failed CI job is told to the session
that owns the pull request. `bun run beep check pressure` measures all of it, and each refusing step of `ci.yml` is on
a list with its share. No check was removed or loosened.

**What was learned.**

- The checks that only CI can run set the 90th percentile. Tests, proofs and the Fallow reviews do not fit at the edit, so
  Benjamin narrowed the 3 minutes to what can answer early. The report still prints the rest.
- A shared process needs its own way back from each failure. The type server filled its memory, held up every question
  behind a silent compiler, and once waited 90 seconds on its own restart. That last fault showed only on the real service,
  after the tests had passed.

**What stays uncertain.** The reading met the number with a small margin: two more refusals first read in CI, of checks that
can answer early, would have missed it. It holds almost only type errors. Nobody has yet seen a merge restart the type server
by changing a file it loads. To read the number again, run the report over a new window.
