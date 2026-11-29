---
type: Brief
title: Brief
description: Seven changes, a pull request each, that stop two unrelated lanes from editing the same lines of a log, a plan, a ledger, a generated test or a root registry, and a protocol for sweeps.
---

# Brief

## Problem

161 of the 461 merges reachable from `main` conflicted, and 99 of those in bookkeeping only: a decision log every
session appends to, a plan cell several lanes rewrite, a ledger for the whole repository, a generated test that
renumbers itself, and three script lines that name every law ([research 01](research/01-conflict-census.md)). Each
costs a session a merge, a re-run of the check and often a second conflict an hour later. GitHub ignores a local
merge driver, so the fix is in the layout of the files, not in git.

## Appetite

Seven pull requests, the first four about half a day each. If a step runs past a day it is reported and the rest
waits.

## Sketch

The rule behind every step: no file that two unrelated lanes must both edit.

1. **Decisions are files.** A packet's decisions are `decisions/<date>-<slug>.md` (frontmatter `type`, `title`, `date`,
   `state`, `reversal`; `status` is the packet's word, by the docs check); verdicts are `verdicts/<row>-<lane>.md`. The eight old logs are frozen by a law.
   `beep decisions list` renders the list; `beep decisions move` moves a branch's own appended entries. `CLAUDE.md`,
   the two READMEs of `explorations/` and `goals/`, and the skills that name `DECISIONS.md` are brought in line.
2. **A plan's status is one word.** `todo`, `doing` or `done`, held by a law; a lane's counts and findings go in
   `history/<date>-<lane>.md`.
3. **`Encoded.types.test.ts` leaves git.** Ignored, written by a turbo task the type-check depends on.
4. **Ledgers move to their packages.** `<package>/ledgers/<law>.json`, sorted, one file a line.
5. **Tiers in the CLI, the rest sorted.** `check` is `beep check run --tier loop`; a law holds `package.json`
   scripts and `turbo.json` tasks in name order.
6. **The sweep standard.** One sweep at a time by a `sweep` label that `beep pr open` checks; the command first, its
   output alone, rerun and never hand-merged.
7. **The census command.** `beep conflicts census`, and the target read from it.

## Rabbit holes

- The freeze meets every open branch that appends to a log: the move command ships in the same pull request.
- Where the counts of files outside any package are kept (step 4): to be settled in that step, as a decision file.
- `beep laws encoded` today both writes and checks; step 3 keeps the check as the type-check alone.
- The goal `commands-only` (pull request 160) is changing `package.json` scripts; step 5 is built after its step
  that touches them, or together with it.

## No-gos

No `.gitattributes` merge driver as the fix. No splitting of the old logs' entries. No committed index of decisions.
No decision numbers. No change to what any law counts.

## Map

| Part | Goal | Exists or new |
| --- | --- | --- |
| Decision and verdict folders, freeze, list, move | `merge-conflicts`, step 1 (the first slice) | NET-NEW; the law joins `packages/tooling/tool/cli/src/commands/Laws` |
| Plan status law, `history/` | step 2 | NET-NEW |
| Type test out of git | step 3 | changes `beep laws encoded` and `turbo.json` |
| Ledgers per package | step 4 | changes the reader and writer of `packages/tooling/tool/cli/ledgers` |
| Tiers, sorted registries | step 5 | changes `beep check run`, `package.json`, `turbo.json` |
| Sweep standard | step 6 | NET-NEW in `docs/standards/`; changes `beep pr open` |
| Census command | step 7 | NET-NEW; the method is research 01's |
