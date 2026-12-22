---
type: History
title: A lint-settings change ran lint, and also tests it could not reach
description: What the run of PR #2235, which changes only .oxlintrc.json, started on December 21, and the two selections it showed to be too wide.
---

# A lint-settings change ran lint, and also tests it could not reach

[PR #2235](https://github.com/beep-effect/inventory-import/pull/2235) changes one comment in `.oxlintrc.json` and no
other file. [Its run](https://github.com/beep-effect/inventory-import/actions/runs/50923618559) at `c034837a01` is the
live run the open box in [SPEC](../SPEC.md) asks for. It does not meet the box.

| Part of the run | What it ran | As the box asks |
| --- | --- | --- |
| Package jobs, catalog screens included | `lint` only | yes |
| Preview, Fallow audit, similar code, model matrix | skipped | yes |
| The plan of this run | 34 app tests that compare saved callers, 25 in 17 s and 9 in 47 s | no |
| Domain verification | both enrolled domains, with their tests, a proof and mutants, in 149 s | no |

The root laws also replayed the scratchpad's 20 tests from the cache. That is a law, and `.oxlintrc.json` reaches the laws.

## What changes

- Domain verification selected every domain for any file at the root. It will read the root settings table instead.
- The caller tests ran on every pull request by an earlier choice.
  [Benjamin narrowed it](../../../explorations/check-selection/decisions/2026-12-21-caller-tests-run-on-a-pull-request-only-when-the-app-is-reached.md)
  to changes that reach the app.

Both wait until the measured week closes on 2026-12-24. The box stays open until a later run shows no test, build or proof.
