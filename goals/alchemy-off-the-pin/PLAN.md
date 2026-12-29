---
type: Plan
title: "alchemy-off-the-pin, plan"
description: The steps of the alchemy-off-the-pin goal, the five of vendor/alchemy/README.md's way out, and the note that closed it.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. The steps are those of `vendor/alchemy/README.md`, "The way out",
in its order; each is one pull request, or one with the next where the tree does not pass between them.

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 1 | Read the ceiling again on npm's `latest` (`bun run beep vendor alchemy ceiling`), and name the release taken | agent | done [Ceiling reading](history/2026-12-05-step-1-npm-ceiling.md) |
| 2 | Each workspace asks for the release by its npm version; the root's `overrides` lines for the Alchemy and `@distilled.cloud` packages go; `bun install` writes `bun.lock` from npm | agent | dropped |
| 3 | Each patch in `packages/patches` registered for the release, re-made where it no longer applies, or dropped where its test passes without it (`bun run beep patches check`, `bun run beep patches prove`) | agent | dropped |
| 4 | `bun run check:full -- --force`, and each failure answered in the code: the library's change between the pinned `main` build and the release, named here | agent | dropped |
| 5 | `vendor/alchemy`, `sources.json`, `alchemy:check`, `alchemy:repin` and their commands go; the ceiling command reads the installed release; `docs/patches.md` updated; the closing note | agent | dropped |

Steps 2 to 4 land together if the tree does not pass between them: a pull request never leaves `main` broken.

## Current blocker

None: the goal is dropped.

## Closing note

Dropped on 2026-12-29 by [Benjamin's decision](../../explorations/ideal-architecture/decisions/2026-12-29-alchemy-off-the-pin-is-removed.md).

- **What works and stays.** The pin in `vendor/alchemy`, with `alchemy:check` and `alchemy:repin`. Step 1's
  [ceiling reading](history/2026-12-05-step-1-npm-ceiling.md) stays, and `bun run beep vendor alchemy ceiling` reads it
  again on a later release.
- **What stopped.** The move to npm's releases, steps 2 to 5.
- **How to take it up again.** Record a new answered decision and set the SPEC's `status` to `active`. Read the ceiling
  again, since step 1's reading is of an older release, then carry on at step 2.
