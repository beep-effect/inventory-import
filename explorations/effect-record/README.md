---
type: Exploration
title: Using effect/Record across inventory-import
description: Find dictionary operations that can use the installed Effect API and turn proven migrations into checks and agent guidance.
status: active
stage: research
next: Reconcile the specialist reports and review the proposed migration brief with Benjamin.
---

# Using effect/Record across inventory-import

Which operations can be expressed directly with Record while preserving the behavior and types their callers use?

Start with the [export inventory](research/01-exports.md) and [search method](research/02-method.md).
The [scope](decisions/2026-12-15-effect-record-scope.md) and [corpus](decisions/2026-12-15-effect-record-corpus.md)
govern this census. The [brief](BRIEF.md) is a draft.

Run `bun run beep docs links explorations/effect-record` or search goal specifications
for `from: explorations/effect-record` to find subsequent work.

## Trail

- 2026-12-15 — Benjamin requested a specialist for each export and a second inventory of patterns during migration.
- 2026-12-15 — Pinned the source tree and Effect version, including tooling, tests, configs and scratchpad.
