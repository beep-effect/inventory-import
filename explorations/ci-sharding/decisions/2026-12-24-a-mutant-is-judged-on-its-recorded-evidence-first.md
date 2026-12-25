---
type: Decision
title: "A nightly mutant is judged on its recorded evidence first"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Recorded evidence first"
  - "Run everything, just split"
  - "Exempt the mutants"
recommended: "Recorded evidence first"
answer: "Recorded evidence first"
decides: goals/five-minute-jobs#3
---

# A nightly mutant is judged on its recorded evidence first

## Question

The nightly plants 616 mutants and checks that a test or a proof catches each, in jobs of up to 37 minutes. Each mutant
runs every story file and its whole proof, though its verdict rests on the one that is on record as catching it. How do
these jobs get under five minutes? [The groundwork](../../../goals/five-minute-jobs/history/2026-12-24-where-the-nights-time-goes.md) holds the measurements.

## Answer

Benjamin chose "Recorded evidence first"; the agent recommended the same.

A mutant kept by a rule runs its proof, and one kept by a story runs its recorded story file. Everything else runs only
when that evidence no longer holds the mutant, after the unchanged copy has passed the same files. A small rotating job
still runs a part of the mutants in full each night, those of every package.

The mode is a flag only the nightly passes: the samples on pull requests and merge groups are unchanged. Before it
lands, one full run records the story file of every mutant a story keeps, both modes are compared on every mutant, and
a mutant whose record is wrong is shown to reach the full set. The number of jobs is fixed after one part and the
slowest single mutant are timed on a hosted runner.

## Options

- **Recorded evidence first.** About 20 to 22 jobs, estimated. A mutant that also stops an unrelated test file from loading is seen by the rotation, up to about two months late, and not the same night.
- **Run everything, just split.** Nothing about the check changes. By estimate 57 to 62 jobs, past the limit of about 40 a run and near the account's 60 runners.
- **Exempt the mutants.** They stay at up to 37 minutes a job, as a named exception.

## Reversing it

A new answered decision; the nightly drops the flag and runs every file again.
