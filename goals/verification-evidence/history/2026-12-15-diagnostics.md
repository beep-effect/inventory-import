---
type: History
title: Measuring the first correction in an edit reply
description: What counts as useful, how a batch is timed and why earlier refusal counts cannot establish the two weekly measurements.
---

# Measuring the first correction in an edit reply

[Step 7](../PLAN.md) extends [the pressure report](../../back-pressure/PLAN.md) from `a3762a17d7`.
Use `bun run beep check pressure --since <start> --until <end> --json`.

For each refused file the hook records the first law in reply order that identifies a mistake and supplies
a correction. It checks the finding before rendering. A defaults violation over its allowance, a broken shape
with its replacement or a named place with a remedy qualifies. Headings and ledger failures alone do not.
The record holds no path, source text or diagnostic text.

The clock runs from post-edit payload arrival through reply delivery, including other files in the batch.
This misses time before the hook starts and between delivery and the agent's next action. Per-file execution
time and peak remain separate.

The original breakdown counts every refusing law. In `diagnostics` a refused edit contributes once.
Without a correction, its first refusing law identifies the group. A classified reply without a correction
is generic. An older line, forwarded refusal without local findings, invalid clock or unlinked CI failure
is unknown. A CI failure has no trustworthy write time. Passing and skipped calls have no refusal to time.

`useful` summarizes the observations. `byCheck` separates check and harness. `lateUseful` restricts
the measure to late checks. Only measured useful replies enter the nearest-rank median and p90.

## Initial observations

Three focused cases passed with
`bun run --cwd packages/tooling/tool/cli test:second Pressure.test.ts -t 'counts just the first correction|empty window|times an edit refusal'`.
Fixtures cover several refusing laws, generic failures, old records, invalid times, an unreported law,
two harnesses and a partial census. Hosted CI exercises the actual hook.

At `20cee43cbf` the same focused test with `comment-paths` in place of the simulated late check
counted zero of three useful late replies. CI groups those laws under a job name. The report now
also recognizes [the laws checked by file](../../../packages/tooling/tool/cli/src/commands/Check/LawsByFile.schema.ts)
by name. The rerun counted all three and excluded the earlier edit law `unions`. This fixture exercises
classification only. It leaves the edit stage unchanged.

On December 15 the 16:00 to 17:00 UTC window used budgets of 22 and then 25. The first pass left 18 runs.
The second read 20 cached runs and finished the census. It found two local edit calls with p95 of 6,470 ms
and peak of 906,752,000 bytes. All 43 refusals were unclassified, including 17 late ones. There were zero
useful samples. These records predate the new measurement.

This hour cannot establish either weekly result. Start with instrumented coverage and record the harness
and clone scope. Compare the same failures against full checks before and after moving a late check earlier.
Report unknowns, the cost and both seven-day windows.

## Matched failure cases

[The December 15 root law run](https://github.com/beep-effect/inventory-import/actions/runs/49608389883/job/152772060538)
on `d9259c5697` refused two paths in comments and a new assertion in a file with one existing exception.
[The replay tests](../../../packages/tooling/tool/cli/test/LawsByFile.test.ts) reduce those edits to
fixtures. Each compares the named file with the full check on the same tree, requires the original
locations in the reduced example and the proposed correction, then checks the repair with both readers.

Hosted CI runs the cases with `bun run --cwd packages/tooling/tool/cli test:second LawsByFile.test.ts`.
This comparison tests agreement. It does not measure delivery time or activate either law at the edit.

## Reading a week

At `f8a10f5886` the JSON gave no date range. Its `complete` field meant that the census had read
all the completed runs it found. A one-hour window could be complete. The report now keeps the CI
repository, resolved `span` and census start `asOf` alongside that flag. Read `weekly` separately.

- `OpenWindow` means the requested end had not arrived when the census began.
- `DifferentDuration` means the two instants are not seven days apart.
- `PartialCensus` means the budget left runs unread. Repeat the command to continue from the cache.
- `NoUsefulReplies` and `NoUsefulLateReplies` distinguish missing useful observations overall
  from a window where only the existing edit checks supplied useful observations.
- `Measured` means an elapsed week with the listed runs read and at least one useful late observation.
  Compare the median and p90 against 40 and 180 seconds, respectively. Report the excluded counts,
  harness and clone coverage, edit p95 and peak memory. This status alone cannot establish coverage
  or timing targets. Check again after jobs created in the window finish.

At 18:34 UTC two reads of the December 15 hour above with `--budget 5 --json` left one run and then
none. The second read used 41 cached runs and three GitHub calls. It returned `complete: true` and
`weekly: DifferentDuration`, with 43 unknowns and no measured replies. The focused pressure tests
also exercised a future cutoff, a short week, an incomplete census and empty samples.

## First coverage week

[PR 1913](https://github.com/beep-effect/inventory-import/pull/1913) merged at 19:38:36 UTC on
December 15. The [merge queue job](https://github.com/beep-effect/inventory-import/actions/runs/49625871614/job/152834649056)
passed eight pressure tests, eight by-file tests and 27 hook-command tests on
`bbf0b92391b217e4ebc871987e62ba993c969ab3`, tree `51e70e5165cf77cc238c32ba16c04a460abd47c7`.

At 19:40 UTC the DankStation clone's local record held 2,259 calls dated December 15, ending
at 19:36:24 UTC. Claude Code accounted for 375 refusals and Codex for two. None of those
377 refusals contained the new timing fields. A checkout that still runs the previous hook can
add more unknowns after the merge. This reading covers only the worktrees of this clone.

Use the first seven UTC days starting after the merge to measure coverage. Run
`bun run beep check pressure --since 2026-12-16T00:00:00Z --until 2026-12-23T00:00:00Z --json`
after the cutoff and account for runs still in flight. Preserve the counts even if the sample
cannot qualify. The [original back-pressure week](../../back-pressure/PLAN.md) still ends on
December 17 and measures the earlier refusal counts and cost.

[Benjamin's hold](../../../decisions/2026-12-15-hold-back-pressure-commit-record-and-alchemy-off-the-pin.md)
keeps the edit checks in place until that week ends. The
[December 17 decision](../../../explorations/check-selection/decisions/2026-12-15-split-dec-17-back-pressure-and-dec-22-ci-verdict.md)
lets the local work proceed after the reading and ceiling decision, independently of the hosted
CI week. If check placement changes during December 16–23, report coverage on each side of that
change. A week spanning the rollout cannot serve as either comparison window.

Keep the check placement fixed within each comparison week. If the baseline lacks usable observations,
report which measurements are missing. Do not assign zero latency to an unknown CI write,
replace an ordinary edit with a replay or pool the two weeks. Start the comparison week after
the selected check reaches the edit hook and record the revision and harness coverage again.

## Which weeks can qualify

At `c555055522` the 13 [edit laws](../../../packages/tooling/tool/cli/src/commands/Hook/EditStage.data.ts)
include none of the seven by-file laws. A CI job cannot supply the missing edit time. With that
placement, a week can reveal how often existing checks give useful answers, but it cannot yield
a measured late-check baseline. Preserve that result even if the overall median looks good.

After the original week and the [ceiling decision](../../back-pressure/PLAN.md#benjamins),
use the first by-file rollout to establish late observations. Hold its placement for seven full
days of ordinary work. Use the counts to choose another high-delay check, compare its failures
and repairs with the full check, then move it earlier and hold the new placement for seven days.
Keep the common checks separate from newly measurable ones in the comparison. A change in the
mix of checks alone cannot show that the same mistake reached an agent sooner.

[PR 1936](https://github.com/beep-effect/inventory-import/pull/1936) closed a delivery gap.
At `c555055522` Cursor could receive only the first 10,000 characters of a batch, yet all refused
files contributed timings. The regression places a long hint between two refusals. Only the
first refusal should have a delivery time. Count the second as unknown, preserving both refusals.
Exclude earlier Cursor readings from claims about confirmed delivery.

## Hosted delivery regression

[The payload tests](https://github.com/beep-effect/inventory-import/actions/runs/49636819537/job/152876476747)
and [the hook and pressure tests](https://github.com/beep-effect/inventory-import/actions/runs/49636819537/job/152876476552)
checked `35a6911eaf4b46462e1be96ce581ec7034e69e7a`, tree `d0cbe965c7a6501b1ad8e1c4b3e895a5cca36c48`.
That tree matches the head of PR 1936 at `b889339476`.

- `bun run --cwd packages/tooling/tool/cli test EditPayload.test.ts` passed 11 cases. One
  compares an exact fit with a partial answer that produces the same visible text. Only the
  complete answer qualifies. The separator consumes two characters and silent files consume none.
- `bun run --cwd packages/tooling/tool/cli test:second HookCommand.test.ts Pressure.test.ts`
  passed 28 hook cases and eight pressure cases. In the three-file regression the recorded outcomes
  were refused, passed and refused. Only the first record had a diagnostic. The test used the CLI
  with captured output. It cannot establish when a live agent read the message.

## What reached main

The [merge commit](https://github.com/beep-effect/inventory-import/commit/e0a05e6fff9ae0580a730fb5778e837f8c35b44f)
has tree `18343de98f41c718863560e3824fbe34c947b9d0`. The hook sources and both changed tests
match the PR head. The queue ran the tests on the merged tree. The push to main replayed the
same two Turbo tasks from the cache. Count each suite once.

| Cases | Queue execution | Push replay | Task hash |
| --- | --- | --- | --- |
| 11 payload cases | [First CLI group](https://github.com/beep-effect/inventory-import/actions/runs/49650995010/job/152924574144) | [First CLI group on main](https://github.com/beep-effect/inventory-import/actions/runs/49653727529/job/152933733963) | `9655a42d2b22c923` |
| 28 hook and 8 pressure cases | [Second CLI group](https://github.com/beep-effect/inventory-import/actions/runs/49650995010/job/152924574319) | [Second CLI group on main](https://github.com/beep-effect/inventory-import/actions/runs/49653727529/job/152933733981) | `108e69f42ed5e090` |

## Live timing and forwarded replies

On December 16 UTC the DankStation clone at `ef2bec793f` read an interval after the timing
hook landed and before the coverage week. The command was
`bun run beep check pressure --since 2026-12-15T20:10:00Z --until 2026-12-15T20:20:00Z --budget 12 --json`.
The census completed in ten GitHub calls. It reported 41 edit calls, a p95 of 4,096 ms and a peak
of 552,235,008 bytes. The three useful replies had a median of 3,645 ms and a p90 of 3,708 ms.
There were no generic replies and 12 unknowns across all stages.

| Harness | Check | Useful | Unknown | Median (ms) | p90 (ms) |
| --- | --- | --- | --- | --- | --- |
| Claude Code | shapes | 1 | 0 | 2,410 | 2,410 |
| Claude Code | defaults | 2 | 0 | 3,645 | 3,708 |
| Claude Code | edit, no law recorded | 0 | 3 | unknown | unknown |

Each of the three timed refusals overlapped a longer refusal with no law and no fix pass.
The [forwarding path](../../../packages/tooling/tool/cli/src/commands/Hook/EditHook.task.ts)
can launch a second hook in another worktree. Both calls append to the
[same record](../../../packages/tooling/tool/cli/src/commands/Hook/EditRecords.service.ts).
The inner hook can time its own response before the outer hook delivers it. The outer hook
forwards the refusal text without the structured findings. No shared identifier proves that
two overlapping calls represent one edit. Preserve the unknowns and avoid pairing by timestamp.

The report returned `DifferentDuration` and zero useful late replies. Neither the three recorded
timings nor the call count establishes end-to-end delivery for distinct edits. Before using
forwarded replies in a comparison week, exercise a refusal through two worktrees sharing one
record. Require one measured delivery at the outer reply and keep an undelivered reply unknown.
