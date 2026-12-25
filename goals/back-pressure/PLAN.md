---
type: Plan
title: "back-pressure, plan"
description: The steps of the back-pressure goal, what each returns and waits on, which are Benjamin's, and where the two measured weeks are written.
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
| 2 | Laws by file at the edit: every law on check-selection's by-file list joins the edit stage under the ceiling, and a law of that list left out is refused | the laws' refusals read in seconds | step 0; check-selection step 3 | doing [the first reading](history/2026-12-17-step-2-first-reading.md) |
| 3 | The type-check server: the schema of a question and an answer, the service contract, then one server a machine that the edit stage asks about the one file; its memory measured with several sessions | type errors read at the edit | step 0; Benjamin, for the measurement and the server's ceiling | done [shared service](history/2026-12-21-shared-checker.md) |
| 4 | The checks that read more than a file: each whole-tree law, the Fallow audit and the similar-code review, with what it can say at the edit or the commit under the ceiling, proved against the whole run, or the reason it stays in CI | the kinds that fail first most often, earlier or named | step 0's counts | done [check placement](history/2026-12-21-check-placement.md) |
| 5 | The red job told: the failing job's refusal lines reach the session that owns the pull request, which asks GitHub nothing more for them | the two minutes between asks, and the read of a log, gone | step 0 | done [told whole](history/2026-12-14-step-5-done.md) |
| 6 | The "after" week against the line, the documents, and the closing note | the goal's proof | steps 1 to 5 | todo |
| 7 | The two checks around each shell command, the push guard (`hook bash`) and the secret hiding (`hook redact`), started from [one small prebuilt file](#step-7-the-two-shell-checks) | about 0.3 s less on every shell command | the end of week B | todo |
| 8 | The edit check (`hook edit`) made faster, in [two parts](#step-8-a-faster-edit-check): the repository's files listed once per call, then one warm process a checkout | a faster start for every edit check, and perhaps room for the schema hint within the limits | the end of week B; Benjamin, for the server's memory limit | todo |

## Blocker

The [comparison on December 21](history/2026-12-21-refusal-steps.md) matched all 28 job counts.
The late list needs the steps behind those counts. The [December 24 reading](history/2026-12-24-hook-cost-and-late-shares.md)
says which clause is missing and how to fill it. The planner still selects Preview while
the workflow keeps it off during local-only operation.

Steps 0 and 1 are done. Step 2 still needs the [edit time and memory limits](../../explorations/check-selection/decisions/2026-12-17-the-edit-call-ceiling-is-read-at-the-95th-percentile.md)
met across a week. On December 24 the newest version read 9,642 ms and 2.79 GiB at the 95th percentile over 254 calls
on a loaded machine. The orchestrator took the [proposal](history/2026-12-24-hook-cost-and-late-shares.md#proposal-taken-on-december-24) that
day instead of waiting for December 31. The changed hook landed in [#2361](https://github.com/beep-effect/inventory-import/pull/2361)
at 2026-12-24T20:13Z, and the measured weeks were to start at the next UTC midnight. They have to start one day later:
[#2372](https://github.com/beep-effect/inventory-import/pull/2372) landed at 2026-12-25T02:29Z with ten new lines in
`Laws/internal/listed.ts`, one of the files behind the hook's version. The edit record shows version `b4afb6a9ef` until
02:37Z and `fcd63ba1d1` from 02:39Z.

Version `fcd63ba1d1` was over both limits in its [first four hours](history/2026-12-25-the-schema-hint-left-to-ci.md):
6,173 ms and 1,611 MiB at the 95th percentile over 461 calls. Every call over 1 GiB built a TypeScript program for the
schema ownership hint. On December 25 Benjamin chose to
[leave that hint to CI](../../explorations/check-selection/decisions/2026-12-25-leave-the-schema-ownership-hint-to-ci.md)
before the weeks start. That landed in [#2394](https://github.com/beep-effect/inventory-import/pull/2394) at
2026-12-25T08:05Z. The two weeks measure the version without the hint, `e0cba2a014`. Its calls are expected to read
about 3,192 ms and 333 MiB, as the calls that built no program did. The weeks have to show it.

- **Week A** runs from 2026-12-26T00:00Z to 2027-01-02T00:00Z.
- **Week B** runs from 2027-01-02T00:00Z to 2027-01-09T00:00Z.

Until week B ends no pull request may change the 11 files behind the hook's version (`hookDigestOf` in
[EditOnce.task.ts](../../packages/tooling/tool/cli/src/commands/Hook/EditOnce.task.ts)). In
`packages/tooling/tool/cli/src/commands/` they are:

- `Hook/`: `EditOnce.task.ts`, `EditHook.task.ts`, `DocumentationEdit.task.ts` and `EditStage.data.ts`
- `Check/`: `TypeSocket.task.ts` and `TypeServer.command.ts`
- `Laws/`: `LoopLaws.check.ts`, `Shapes.check.ts`, `UnrunExamples.check.ts`, `internal/listed.ts` and
  `internal/ledger.ts`

There were 13. The two files of the `schema-operations` law left the list with the hint, because the hook no longer runs
them. A change to any of the 11 starts a new version, and the weeks would have to start again. No check refuses such a
change, so whoever merges a pull request compares its files with that list first.

**The shared type checker is restarted every four hours through both weeks.** It was killed at its 2 GiB limit at
2026-12-25T03:29:51Z and was down until 07:23:59Z. It fills that limit in 6 to 9 hours of use, so a user timer on
DankStation (`inventory-type-check-restart.timer`) restarts it at 00, 04, 08, 12, 16 and 20 UTC. The limit and the
server's code are unchanged. Each restart changes the server's id in the edit record and leaves edits a few seconds
without type feedback.

**Long shell commands in Claude Code are covered less since 2026-12-25T04:18Z.** Claude Code on DankStation now moves a
command to the background after 60 seconds, where it used to wait for the command's own limit (two minutes unless set
otherwise, ten at most). The workstation's shell hook compares the files at that moment and then drops its mark, so a
file the command changes later is neither recorded nor judged. Both weeks run under this setting, so they compare with
each other. Set against an earlier week, fewer edits recorded from shell commands may come from this alone. After week B,
let the hook keep its mark when the tool's response names a background task, and compare again on a later event.

For step 3, [two live sessions](history/2026-12-21-step-3-live-sessions.md) received type
errors from one temporary server. Benjamin chose a permanent ceiling of 2 GiB on DankStation.
Per [Benjamin's 2026-12-15 split-tracks ruling](../../explorations/check-selection/decisions/2026-12-15-split-dec-17-back-pressure-and-dec-22-ci-verdict.md),
steps 0–2 proceed on `2026-12-17` independently of the `~2026-12-22` hosted CI measurement window.

## Step 7, the two shell checks

This step was handed over on December 24 by an audit of slow tool calls on DankStation. The audit reports that Benjamin
chose to have it built in this goal, after the measured weeks. Nothing of it is built before week B ends.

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
chose to have it done. It was agreed that this goal builds it after the measured weeks. Nothing of it is built before
week B ends, because both parts change files behind the hook's version.

It has two purposes. Every edit check starts faster, and the schema hint, which left the edit check for CI because of
its cost, may come back if it then fits the limits. The numbers to improve on are those of the two measured weeks. About
3,192 ms and 333 MiB at the 95th percentile are expected, as read over 386 calls that built no program.

**What was measured on December 25.** A throwaway clone at `76f7f60c0e`, hook version `fcd63ba1d1`, three files, on a
loaded machine (load about 45). Nothing was written to the edit record.

- A whole call in a new process took 1.76 to 3.03 s over nine runs, with a peak of 195 to 360 MiB.
- The same call in a process that was already warm took about 1.1 to 1.6 s in the same conditions. A warm process alone
  saves about 40%, so nobody should plan for ten times.
- One call starts 34 to 36 programs, nearly all of them git. Nine of them list files across the whole repository, at 30
  to 50 ms each. Together they took 300 to 470 ms of a warm call of 620 to 1,210 ms.
- Five of the nine are the same command, `git ls-files -z --cached --others --exclude-standard --deduplicate`, and took
  185 to 325 ms. Listing once should save an estimated 0.15 to 0.25 s per edit. That is an estimate: it was not built.

**Where the five come from**, traced by reading the code at `8b63250f1d`. Each is a `readLedger` that lists every file
to find the parts of one ledger (`ledgerPartsIn` in `Laws/internal/ledger.ts`).

- Four are in the fix stage: `ledgersOf` in `Fix/SafeFixes.service.ts`, once for each safe fix whose law has a ledger.
- One is in the laws stage: `unionsFiles` in `Laws/Unions.check.ts`. When the edited file compares a word by hand, that
  law also lists every code file, so such an edit has one listing more.

**What to build first: list the files once per call.**

1. Read the list once and let the ledgers of that call share it.
2. Read it again after the fix stage has changed which files exist. The part is done when a test fails without that
   second read.

**What to build second: a warm process.**

1. One process a checkout, never shared between checkouts, because each has its own laws and ledgers.
2. Keep today's command as the fallback when the process is missing, does not answer or is older than its sources.
3. Record the server's memory as well as the client's. The edit record measures the calling process only, so a small
   client would otherwise hide a large server.
4. Its memory limit is an [open question for Benjamin](#benjamins), asked in January with measured numbers.

## Benjamin's

- **Step 3’s ceiling.** On December 21 Benjamin chose [2 GiB on DankStation](../../explorations/check-selection/decisions/2026-12-21-limit-the-shared-type-checker-to-two-gib.md)
  after the [initial measurement](history/2026-12-20-step-3-measurement.md) and the [live session results](history/2026-12-21-step-3-live-sessions.md).
- **The memory limit of step 8's process**, asked in January with measured numbers. It is one process a checkout, so
  what counts is the sum over the checkouts in use, beside the 2 GiB of the shared type checker.
- **The ceiling of a call**, answered 2026-12-17: 5 seconds and 1 GiB, each read at the 95th percentile of one hook
  version's calls
  ([decision](../../explorations/check-selection/decisions/2026-12-17-the-edit-call-ceiling-is-read-at-the-95th-percentile.md)).
- **The 90th percentile**, if step 0's counts show it cannot be met under the ceilings
  ([SPEC](SPEC.md), "What ten times requires").

## Open, to settle in the step that meets it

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

**After.** Written by step 6.

The [December 21 plan comparison](history/2026-12-21-plan-comparison.md) matched all 26 partitions.
Preview remains selected but cannot start while the local-only decision holds.
