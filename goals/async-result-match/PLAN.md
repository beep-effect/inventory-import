---
type: Plan
title: AsyncResult.match migration plan
description: The trait lands first, then an audit of every guard site, the migration by package and the check.
---

# AsyncResult.match migration plan

The [goal](SPEC.md) defines acceptance. The base for the audit is `origin/main` at `182f7353f`: 70 guard calls in 30
owned non-test files.

| # | Step | Status |
| --- | --- | --- |
| 1 | Save the trait, register it in TR-3 and the Effect-first skill, and record Benjamin's approval. | done |
| 2 | Audit every guard site in owned non-test source and classify it as a chain or a single-state check. | done |
| 3 | Migrate the chains in `packages/access/web`. | done |
| 4 | Migrate the chains in `packages/catalog/web`, `packages/client` and `apps/inventory`. | done |
| 5 | Check the changed files against the trait, push, read hosted CI and look at the touched screens. | todo |
| 6 | Merge through the gate and close the goal. | todo |

## Current work

Benjamin approved the trait and the scope "Two or more states" by dialog on 2026-12-09. Two Opus lanes migrated 17
chains in 11 files; the [audit](AUDIT.md) lists every site. Nothing was type-checked or tested locally (Benjamin's
compute rule of 2026-12-09): the pull request's hosted CI is the check.
