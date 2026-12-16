---
type: Goal
title: Find a public import for a caller
description: Provide bounded text and JSON lookup for public modules and compare agent results against ordinary repository search.
status: active
from: explorations/package-manifests
---

# Find a public import for a caller

## Objective

Given a task, path or symbol and an optional caller, return the usable import, defining file, purpose and
caller restrictions. Join [docs model](../../packages/tooling/tool/cli/src/commands/Docs/DocModel.task.ts)
to the [verified resolver](../package-manifests/SPEC.md) and current boundary checks.

Graduated from the [accepted brief](../../explorations/package-manifests/BRIEF.md) on 2026-12-16. See the [plan](PLAN.md) for sequencing.

## Non-goals

No new runtime exports, committed directory, automatic dependency edits or mandatory agent context files.
Do not claim an agent speedup from documentation extraction time.

## Constraints

Use working-tree exports and source for eligibility. Never execute package initialization during lookup.
Distinguish a missing dependency, forbidden caller and unknown caller. Bound default results and support
expansion. Follow the [paired comparison](../../explorations/package-manifests/research/03-agent-lookup.md).

## Acceptance

- [ ] `bun run beep docs model --package @beep/config-file` and the documented lookup command return `@beep/config-file/ConfigEvent` for config loading events. Show the source path, use case with a lead fallback, importable symbols and caller status. Text and stable JSON agree.

- [ ] `bun run --cwd packages/tooling/tool/cli test` and `bun run --cwd packages/tooling/tool/cli test:second` verify exact matches outrank prose, nested pattern expansion respects denials, and type-only symbols, members and ambiguous names are distinguished. A forbidden caller gets an explanation without an illegal import suggestion.

- [ ] CLI tests change source, exports, dependencies and boundary rules after warming the cache. Deleted keys disappear, new files resolve, an unknown caller gets no false permission and initialization side effects never run.

- [ ] Record the benchmark command or session prompts, fixed revision, model, effort, budgets, repetitions and raw paired results in history. Include every case in the research protocol. Report accuracy, wrong imports, tool calls, files read, tokens and time to first correct import, with cold and warm median and tail timings.

- [ ] `bun run check:changed` and hosted CI pass. Verify zero private or forbidden suggestions and no accuracy loss. Recommend lookup as the default only if median time or tokens also improve. Document the measured outcome even if search remains preferred.

## Decisions

- [Lookup and benchmark](../../explorations/package-manifests/decisions/2026-12-15-lookup.md)
- [Canonical paths](../../explorations/package-manifests/decisions/2026-12-15-direct-paths.md)
- [Verified imports](../../explorations/package-manifests/decisions/2026-12-15-public-module.md)
