---
type: History
title: "Step 5: the three checks name no law, and the root registries are in name order"
description: What step 5 of the merge-conflicts goal built, how turbo.json was sorted, and what was checked.
from: goals/merge-conflicts
---

# Step 5, 2026-11-29

Built on the branch `merge-conflicts/step-5-tiers-sorted`, on Benjamin's answer
([no registry of laws](../../../explorations/merge-conflicts/decisions/2026-11-29-no-law-registry.md), which
supersedes the registry clause of
[the tiers in the CLI](../../../explorations/merge-conflicts/decisions/2026-11-29-tiers-in-the-cli-rest-sorted.md)).

- **`beep check run --tier loop|ci|full`** (`packages/tooling/tool/cli/src/commands/Check/`): the package tasks of
  each tier are a three-line table (`CheckTier.schema.ts`), and the root tasks are every `//#` key of `turbo.json`
  (`rootLaws` in `CheckLaws.command.ts`, which `check laws` and `check changed` read too). The words after `--` go to
  turbo, so CI's `bun run check:ci -- --filter=… --summarize` is unchanged. Without `--tier`, `check run -- <command>`
  runs the command as written, as before.
- **The three scripts** are `check run --tier loop --`, `--tier ci --` and `--tier full --`: 52 names each, three
  times, taken out of `package.json`.
- **`config-sync`** no longer compares the three lines with `turbo.json`, since they name no task; it still refuses a
  root task with no script.
- **The sort law**, `beep laws registry-order` (`registry-order:check`, a root task of its own): the root's scripts
  and `turbo.json`'s tasks are in name order, by code unit, so `//#…` sorts before `@beep/…` and both before a
  package task. It names each name that comes after one it sorts before.

## The sort

The root's scripts were already in name order. `turbo.json`'s 67 tasks were not: they were sorted once with a
throwaway script (not committed), each task moving with the comment lines above it, and each comma set again. Four
comments said where another task was ("below", "above"); three were made true for the new order and one now names
the task (`//#deprecated:check`).

## Checked

- `bun run check -- --dry=json`, `check:ci` and `check:full`: each runs its tier's package tasks and every root
  task: the laws of the old lines, which were exactly the `//#` keys of `turbo.json` (52 after main's `//#runs:check`),
  and `//#registry-order:check`.
- The law refused its own script while it stood after `release`, and passes on the sorted files.
- The tests of `config-sync` and of the law (`test/ConfigSync.test.ts`, `test/RegistryOrder.test.ts`).
