---
type: Goal
title: "merge-conflicts"
description: Logs, plans, ledgers, a generated test and the root registries laid out so two unrelated lanes never edit the same lines, a protocol for sweeps, and a census command that proves it.
status: done
from: explorations/merge-conflicts
---

# `merge-conflicts`

Graduated from [the merge-conflicts exploration](../../explorations/merge-conflicts/README.md) on 2026-11-29. The plan
is its [brief](../../explorations/merge-conflicts/BRIEF.md); the research is
[research 01](../../explorations/merge-conflicts/research/01-conflict-census.md).

## Objective

A pull request conflicts with `main` only where two people changed the same code. Recording a decision, moving a
plan forward, adding a law or changing a schema never does.

## Non-goals

The brief's No-gos: a merge driver as the fix, splitting the old logs, a committed index, decision numbers, and any
change to what a law counts. Conflicts between two feature branches in the same source file are not this goal's.

## Constraints

- Each step is its own pull request, and `bun run check` passes on each.
- The eight frozen logs are not changed beyond one first line.
- A file moved by a step (a ledger's counts) holds the same values after the move.

## Acceptance

- [x] A new decision is written as `decisions/<date>-<slug>.md`; an edit to any of the eight old logs fails
      `bun run check` with the line to write (`beep laws` names the file).
- [x] `bun run beep decisions list explorations/merge-conflicts` prints this packet's twelve decisions with title,
      date and state.
- [x] `bun run beep decisions move`, run on a branch that appended an entry to an old log, leaves the log as `main`
      has it and the entry, word for word, in a file.
- [x] A status cell of a `PLAN.md` that holds more than `todo`, `doing`, `done` or `dropped` and a link fails
      `bun run check`.
- [x] `git ls-files '*Encoded.types.test.ts'` prints nothing, and a schema whose written `Encoded` drifts still fails
      `bun run check`.
- [x] `packages/tooling/tool/cli/ledgers` holds no count of another package's file, and every law's total equals its
      total before the move.
- [x] `package.json`'s `check`, `check:full` and `check:ci` name no law; scripts and `turbo.json` tasks out of name
      order fail `bun run check`.
- [x] `docs/standards/` holds the sweep standard, and `bun run beep pr open` refuses a second pull request labelled
      `sweep` while one is open.
- [x] `bun run beep conflicts census` reproduces research 01's counts on the commit it measured, but two: source and
      tests 259 (research 01: 253) and bookkeeping only 98 (99), from the rule that sorts a file into its kind
      ([decision](../../explorations/merge-conflicts/decisions/2026-12-03-census-reproduces-research-01.md)).
- [x] Over the 50 merges after step 7 lands, the census reports no merge that conflicted in a log, plan, ledger,
      generated test or root registry only. Counted after step 13's merge, `eece0638`, through step 14's merge
      driver: `bun run beep conflicts census --after eece0638 --limit 50` passes on main `4e3dd0a7`
      ([notes](history/2026-12-03-merge-driver.md)).

- [x] A local merge commit includes the command and map pages written from its resolved inputs, including a merge finished by hand.

## Decisions

Step 15 records [Benjamin’s answer](decisions/2026-12-03-regenerate-pages.md). Earlier decisions are in [the packet's decisions](../../explorations/merge-conflicts/decisions/), one file each.
