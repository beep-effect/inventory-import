---
type: Goal
title: Keep owned package manifests consistent
description: Audit all workspaces, migrate owned manifests in reviewed batches and block regressions in CI.
status: active
from: explorations/package-manifests
---

# Keep owned package manifests consistent

## Objective

Apply the [shared creator policy](../package-manifests/SPEC.md) to existing workspaces through read-only checks,
a preview and scoped repair. Refresh the [original census](../../explorations/package-manifests/research/01-manifests.md)
from the current root workspace patterns. Account for applications, singletons, tools and vendored packages.

Graduated from the [accepted brief](../../explorations/package-manifests/BRIEF.md) on 2026-12-16. See the [plan](PLAN.md) for sequencing.

## Non-goals

No vendor rewrites, inferred public APIs, package publication, Changesets installation or automatic version bumps.

## Constraints

Reuse [config sync](../../packages/tooling/tool/cli/src/commands/ConfigSync/ConfigSync.task.ts) and the existing
boundary and export laws. Keep one writer per derived value. Follow the [release matrix](../../explorations/package-manifests/research/02-release.md)
and [release procedure](../../docs/releasing.md). Treat uncertain moves, key removals and renames as review items
with affected consumers. Preserve comments in surrounding docs, unrelated edits and condition order.

## Acceptance

- [ ] `bun run beep --help` leads to documented check, preview and scoped repair commands. Record their exact invocations and the full workspace inventory in history. Every finding includes path, field, expected and actual values and a remedy. Read-only checks leave the tree untouched.

- [ ] `bun run --cwd packages/tooling/tool/cli test` and `bun run --cwd packages/tooling/tool/cli test:second` exercise wrong names and family metadata, wrong Git URL or relative directory, missing MIT, invalid homepage and blank or placeholder descriptions at first public module or runnable entry. Review authored descriptions and real homepage destinations in each batch.

- [ ] CLI fixtures prove repair preserves bins, scripts owned by other commands, dependencies, optional peers, CSS side effects, custom fields and version ownership. Detect changed public reachability when only source files changed. Show vendor findings separately without writing vendor files.

- [ ] Record each reviewed batch and its before/after totals. The workspace check reports zero owned findings and repeating repair leaves `git diff` unchanged. `bun run beep config-sync --check` agrees with the repaired manifests.

- [ ] Only after the clean baseline, demonstrate a deliberately broken owned fixture fails the CI check and a repaired one passes. `bun run check:changed` and hosted CI pass on the final change. Document how to reproduce the failure and repair.

## Decisions

- [Shared field ownership](../../explorations/package-manifests/decisions/2026-12-15-field-ownership.md)
- [Metadata rules](../../explorations/package-manifests/decisions/2026-12-15-metadata.md)
- [Version writers](../../explorations/package-manifests/decisions/2026-12-15-version-owners.md)
- [Batch rollout](../../explorations/package-manifests/decisions/2026-12-15-enforcement.md)
- [Public paths](../../explorations/package-manifests/decisions/2026-12-15-direct-paths.md)
