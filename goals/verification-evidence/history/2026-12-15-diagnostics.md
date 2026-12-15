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
