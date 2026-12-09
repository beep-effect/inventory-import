---
type: History
title: "check-selection step 5: check:changed and the pre-push hook run the plan's first stage"
description: The first stage is the law partitions CI's plan allocates a change, read from CiPlan by one rule (firstStage); check:changed and the pre-push hook run it and nothing heavier, ci preflight, pr ready and the merge gate keep every check, and the timed documents and code pushes were not taken.
---

# Step 5: the local commands run the first stage

The lane built Benjamin's decision of 2026-12-05,
[local runs the first stage only](../../../explorations/check-selection/decisions/2026-12-05-local-runs-the-first-stage-only.md):
the local commands run what CI's first job runs, the laws the change touches, and tests, proofs and builds are CI's.
CI's own first stage (step 2) is not built; the local side reads the same plan, so step 2 can run the same rule.

## What the first stage is

`firstStage` (`packages/tooling/tool/cli/src/commands/Check/CiPlan.rules.ts`): for one half of the laws, the law
partitions of the partition table that CI's plan of the change allocates, in the table's order. Today every law
partition is reached by every change (`PartitionReach.Every`), so the first stage is the five law partitions
(`laws-ledgers`, `laws-scratch`, `laws-heavy`, `laws-root`, `laws-documentation`), every law, for a documents change
and a code change alike. What differs between the two is what turbo replays: each law is a cached task on the files it
reads (step 3a and 3b), and the seven ledger laws proven by file judge the changed files against main's ledger
(step 3c). A reach rule given to a law partition later changes both commands with no other edit.

## Before and now

| Command | Before | Now |
| --- | --- | --- |
| `bun run check:changed`, documents change | every law, in one turbo run | the same laws, through `check laws --part` with the plan's law partitions (two turbo runs, the three longest apart) |
| `bun run check:changed`, one-file code change | every law, the type-check and lint of the changed packages and their dependents, and the changed packages' `test`, `test:second` and `prove` | the laws alone; the sentence it prints names the rest as CI's |
| pre-push hook, documents change | the two law steps, and "Remaining workstation check tasks": `check`, `lint`, `test`, `test:second` (and `prove` when CI's plan left it out) in every workspace | the two law steps, each given its half's law partitions; `CI ONLY:` names every other step |
| pre-push hook, code change | the two law steps and every step CI's plan selects: the package checks, the catalog's screens, the slow tests and data grid, the journeys, the proofs, search, fold and mutants, the reasoner, Fallow and the preview build | the two law steps; `CI ONLY:` names each of the others |

Nothing is removed from CI: what the local commands no longer run is a job CI's plan allocates on a pull request
when the change reaches it, and every one runs at the merge group, whose plan allocates every partition. The hook's
documents-only "Remaining workstation check tasks" were run nowhere on CI for a documents pull request; they run at
the merge group.

Kept as they were, so no check is loosened:

- `bun run beep check changed --stage reached`: the old selection. The merge gate's check where `main` has no merge
  queue (`MergeCheck.service.ts`) passes it.
- `bun run beep ci preflight <ref>`: every step CI selects (`--stage reached`, the default), to diagnose a failed run;
  `--stage first` runs what the hook runs. `pr ready` runs every step.
- The check baseline's push cases measure the hook's own work, so they now run `ci preflight --stage first <ref>`.

## Timings

**Not measured.** Benjamin ruled at 20:25 UTC on 2026-12-09 that no local check runs while compute is short, and the
warm-up run was stopped. What was measured before that, on tbk-worker:

- `bun run check:changed` on this branch before it merged `main`, a code change to the CLI, so no law's hash was in the
  cache: 1 h 14 min 59 s, 9,150 CPU seconds, 8.4 GiB private at most; 4 + 215 tasks, 0 replayed. Turbo ran one task at
  a time: the host had 30.2 GiB available and no free swap, and the memory gate gives each task about 3 GiB above its
  24 GiB floor. Two laws failed: `misused-spread`, on a test of this lane (fixed after, not run again), and
  `tracked-ignored`, on `main`'s own state at the base (`.fallow/similar-code-verdicts.json`, which `main` has since
  moved).
- Before, from the host's record (`bun run beep check history --summary`, all worktrees, read 2026-12-09):
  `check changed` 13 min 49 s at the median of its finished runs (11 min 37 s to 23 min 49 s; of 58 runs, 15 failed and
  40 interrupted); one hook push that ran to its end took 1 h 25 min 47 s.

The two timings the step asks for, a documents push and a code push with the cache warm, are still to be taken.

## Not checked

- After the merge of `main` and the last test edit: no type check, test, law, lint or Fallow run (Benjamin's rule).
- Before it: the CLI type check passed, and `CheckChanged.property.test.ts`, `PrePushPlan.test.ts`,
  `CheckProfile.test.ts`, `CheckRecorder.test.ts`, `CheckRecord.test.ts`, `CheckBaseline.test.ts`, `CiPlan.test.ts`
  and `RuleFiles.test.ts` passed one at a time; the Fallow audit against `origin/main` passed. Fallow's similar-code
  discovery over the changed files did not finish in 15 minutes and was stopped; CI's Fallow job runs it.
- No hook ran on a real push: the branch was pushed with `--no-verify`.
