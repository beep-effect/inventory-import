---
type: History
title: check-relevance step 1, the record keeps its paths
description: Each local check record now keeps the paths its change covered, and check history shows them; the report's local half is built later on the ci relevance command.
---

The first half of [step 1](../PLAN.md): each local check record holds the paths its change covered, as
[objective 2](../SPEC.md#objective) and the decision
[local runs are reported, with no line yet](../../../explorations/check-selection/decisions/2026-12-09-local-runs-are-reported-with-no-line-yet.md)
ask. The other half, the report printing a week of local runs, waits for `bun run beep ci relevance` (step 0).

## What was built

- **The record.** A run's `Ended` line gains `covered`: the count of every path its change covered and the first
  100 of them in path order, each once. Paths only, never what a file holds. A `check:changed` run keeps the paths
  it compared with its merge base (the working tree's and untracked ones included); a push, from the hook or
  `ci preflight`, keeps the paths its checked merge changes against main. A run over the whole tree keeps none.
  The key is optional when read, so every line written before it still decodes, as one that kept none; `v` stays 1,
  as the schema already did for every key it gained.
- **The bound.** 100 paths, then the count of the rest, the way a turbo note keeps 12 task words and counts the
  rest: 100 paths of about 80 characters is some 8 KB, far under the 8 MiB a host's file rotates at, and most
  changes are kept whole.
- **Why the end line.** The paths are read inside the run, after its `Started` line is written, so they go on the
  `Ended` line, as turbo's counts do. A run killed with `-9` keeps none.
- **History.** `bun run beep check history` has a `Paths` column: the count, ", documents only" when every path was
  kept and each is a document by the change profile's own `isDocument`, ", 100 kept" when the record cut the rest,
  and `-` for a run with none. `--paths <id>` prints one run's paths, then how many it did not keep, or says why it
  has none. `--json` carries the key as written.

## What was checked

- Tests (`CheckRecord.test.ts`, `CheckRecord.property.test.ts`, `CheckRecorder.test.ts`, `CheckHistory.test.ts`): a
  line written before the key decodes with none; the bound holds and a line over it is refused; a `check:changed`
  run in a test repository records its changed and untracked paths; history prints the column and `--paths`. None
  reads this machine's record file.
- On this host: a real `bun run check:changed` on this branch was recorded with its 11 paths; `check history` showed
  `11` in the Paths column and `check history --paths mxg0ak44-xx3tfy` listed them.
- Not checked: a real push recording its paths. The push path runs only in the hook or `ci preflight`, which this
  lane did not run with the change in place.
