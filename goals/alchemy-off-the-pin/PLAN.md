---
type: Plan
title: "alchemy-off-the-pin, plan"
description: The steps of the alchemy-off-the-pin goal, the five of vendor/alchemy/README.md's way out, run after reference-grade's open steps.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. The steps are those of `vendor/alchemy/README.md`, "The way out",
in its order; each is one pull request, or one with the next where the tree does not pass between them.

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 1 | Read the ceiling again on npm's `latest` (`bun run beep vendor alchemy ceiling`), and name the release taken | agent | done [Ceiling reading](history/2026-12-05-step-1-npm-ceiling.md) |
| 2 | Each workspace asks for the release by its npm version; the root's `overrides` lines for the Alchemy and `@distilled.cloud` packages go; `bun install` writes `bun.lock` from npm | agent | done [Npm release](history/2026-12-10-steps-2-3-npm-release.md) |
| 3 | Each patch in `packages/patches` registered for the release, re-made where it no longer applies, or dropped where its test passes without it (`bun run beep patches check`, `bun run beep patches prove`) | agent | done [Npm release](history/2026-12-10-steps-2-3-npm-release.md) |
| 4 | `bun run check:full -- --force`, and each failure answered in the code: the library's change between the pinned `main` build and the release, named here | agent | todo |
| 5 | `vendor/alchemy`, `sources.json`, `alchemy:check`, `alchemy:repin` and their commands go; the ceiling command reads the installed release; `docs/patches.md` updated; the closing note | agent | done [Pin gone](history/2026-12-10-step-5-pin-gone.md) |

Steps 2 to 4 land together if the tree does not pass between them: a pull request never leaves `main` broken.

## Current blocker

The goal runs after reference-grade's open steps (Benjamin, 2026-12-03). Nothing here is his until a deploy on the
new packages, which is not a step of this goal.
