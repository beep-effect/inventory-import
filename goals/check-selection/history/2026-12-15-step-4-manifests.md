---
type: History
title: "check-selection step 4: workspace manifests leave the always-run list after a 200-PR replay with the flake rule"
description: "check replay clears skipped reds resolved by a later passing descendant commit whose diff skips the job; --pull 1341 clears #1341@16d0dc84 and --last 200 (#1547 to #1778) reads 0 unresolved skipped reds, so workspace package.json leaves alwaysRun while root package.json stays Install."
---

# Step 4: workspace manifests and the mechanical flake rule

Built on 2026-12-15 on `check-selection/step-4-manifests` to satisfy the two conditions recorded in
[the confirmation on `package.json`](../../../explorations/check-selection/decisions/2026-12-09-the-delegated-choice-on-package-json-is-kept.md)
before dropping workspace `package.json` from `alwaysRun`:

1. The nightly forced run of everything on `main` is active (Step 1, `#1458`).
2. A mechanical rule in `check replay`—not reading by eye—clears `#1341`'s `two-reviewers` timeout on `16d0dc84`, and `bun run beep check replay --last 200` reports 0 unresolved skipped reds.

## The mechanical flake rule (`CheckReplay`)

- **`CheckReplay.schema.ts`:** `ReplayRow` gains optional `resolvedBy`, `ReplayLine` gains `skippedFlake`, `replayLines` separates unresolved skipped reds (`skippedRed`) from cleared flakes (`skippedFlake`), and `replaySentence` appends `; <n> flake(s) cleared by a later pass (...)` when `skippedFlake` is non-empty.
- **`CheckReplay.command.ts` & `Check.command.ts`:** added `--pull <n>` to replay a single merged pull request without spending quota across hundreds of merges. For any skipped red row, `resolveFlakes` looks for another evaluated commit `later` in the same pull request on which the job passed (`success`), verifies `git merge-base --is-ancestor <earlier> <later>`, and verifies that the diff `<earlier>..<later>` (evaluated on `unionPackages` and `lockReach`, or empty diff) also skips that job (`betweenSkips`).
- **`CheckProfile.schema.ts`:** removed `AlwaysRunPath.cases.Named.make({ name: "package.json", kind: "Rules" })` from `alwaysRun`. Root `package.json` remains `Install`; workspace `package.json` edits are classified as code of their workspace on the union of base and head dependency/script graphs; non-workspace `package.json` paths (e.g. `scratchpad/package.json`) remain `Unknown` and run everything.

## Replays

### Single-PR check: `bun run beep check replay --pull 1341`

```text
check:replay: 1 merged pull requests (#1341), 25 commits, 17 with checks; classified with the workspaces of each commit and its base as one graph, and today's turbo inputs.
  rest: 12 runs, 12 red; 0 would be skipped, 0 of them red
  web: 15 runs, 0 red; 15 would be skipped, 0 of them red
  slow: 10 runs, 10 red; 0 would be skipped, 0 of them red
  prove: 15 runs, 0 red; 15 would be skipped, 0 of them red
  verify: 11 runs, 0 red; 11 would be skipped, 0 of them red
  fold: 15 runs, 0 red; 15 would be skipped, 0 of them red
  reason: 12 runs, 0 red; 12 would be skipped, 0 of them red
  two-reviewers: 11 runs, 1 red; 11 would be skipped, 0 of them red; 1 flake cleared by a later pass (#1341@16d0dc84)
  preview: 15 runs, 0 red; 15 would be skipped, 0 of them red
  fallow: 15 runs, 4 red; 0 would be skipped, 0 of them red
check:replay: no job the profile would skip was red.
```

### 200-PR replay: `bun run beep check replay --last 200`

Window: `#1547` to `#1778` (200 merged pull requests, 1,578 commits, 960 with checks), read on 2026-12-15:

```text
check:replay: 200 merged pull requests (#1547 to #1778), 1578 commits, 960 with checks; classified with the workspaces of each commit and its base as one graph, and today's turbo inputs.
  rest: 693 runs, 126 red; 0 would be skipped, 0 of them red
  web: 587 runs, 24 red; 47 would be skipped, 0 of them red
  slow: 656 runs, 18 red; 0 would be skipped, 0 of them red
  prove: 569 runs, 7 red; 56 would be skipped, 0 of them red
  verify: 545 runs, 4 red; 55 would be skipped, 0 of them red
  fold: 587 runs, 0 red; 49 would be skipped, 0 of them red
  reason: 566 runs, 0 red; 61 would be skipped, 0 of them red
  two-reviewers: 576 runs, 9 red; 29 would be skipped, 0 of them red
  preview: 693 runs, 8 red; 48 would be skipped, 0 of them red; 1 flake cleared by a later pass (#1661@bb0621c0)
  fallow: 745 runs, 115 red; 7 would be skipped, 0 of them red
check:replay: no job the profile would skip was red.
```

## Live observations

- **Root `decisions/` as documents:** `#1782` (adding three files under `decisions/` alone) passed `The plan of this run`, `Check, test and build`, `Proofs and search of the model`, `Not held`, and `Remove the preview`, with all 10 matrix/preview/fallow jobs skipped.
- **Rule files run everything:** this PR modifies `CheckProfile.schema.ts` (in `ruleFiles`), so its own hosted CI run tests that a rule-file change runs every job.
- **Single workspace `package.json` PR:** not yet observed on a post-merge PR; left to verify on a live workspace-manifest PR before checking the final Step 4 clause of `SPEC.md`.
