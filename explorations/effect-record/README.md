---
type: Exploration
title: Using effect/Record across inventory-import
description: Find dictionary operations that can use the installed Effect API and turn proven migrations into checks and agent guidance.
status: graduated
stage: graduated
next: Follow the active goals/effect-record plan when launched.
---

# Using effect/Record across inventory-import

The census identifies operations that can use Record while preserving caller behavior and types. The [effect-record goal](../../goals/effect-record/SPEC.md) owns migration and enforcement.

Read the [reconciled census](research/03-census.md) and [site inventory](research/opportunities.tsv).

Start with the [export inventory](research/01-exports.md) and [search method](research/02-method.md).
The [scope](decisions/2026-12-15-effect-record-scope.md), [corpus](decisions/2026-12-15-effect-record-corpus.md),
and [direct equivalence](decisions/2026-12-15-effect-record-equivalence.md) govern this census. Benjamin [signed off](decisions/2026-12-15-effect-record-brief-matches.md) on the [brief](BRIEF.md).

The [enforcement decision](decisions/2026-12-15-effect-record-enforcement.md) limits blocking checks to proven cases.

Run `bun run beep docs links explorations/effect-record` or search goal specifications
for `from: explorations/effect-record` to find subsequent work.

## Trail

- 2026-12-15 — Benjamin requested a specialist for each export and a second inventory of patterns during migration.
- 2026-12-15 — Pinned the source tree and Effect version, including tooling, tests, configs and scratchpad.
- 2026-12-15 — Reconciled 48 specialist reports into 3,429 leads for review and migration.
- 2026-12-15 — Benjamin confirmed the brief and reserved goal creation for a separate step.
- 2026-12-15 — Graduated into [effect-record](../../goals/effect-record/PLAN.md). Implementation has not started.
