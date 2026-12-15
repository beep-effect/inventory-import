---
type: Goal
title: "catalog-boundary-diagnostics"
description: Pilot generated package-local Oxlint import restrictions in catalog domain with deterministic setup/manifest refresh, LSP config notification, and a live editor rename verification.
status: done
from: explorations/architectural-boundaries
---

# `catalog-boundary-diagnostics`

Graduated on 2026-12-15 from the [architectural-boundaries brief](../../explorations/architectural-boundaries/BRIEF.md). Read [report 02](../../explorations/architectural-boundaries/research/02-boundary-checks.md) and [report 03](../../explorations/architectural-boundaries/research/03-generated-override-trial.md) for the trial evidence behind this pilot.

## Objective

Give developers immediate Oxlint diagnostics on the import line inside `@inventory/catalog-domain` by generating package-local restrictions directly from the single authoritative permission table in [Boundaries.check.ts](../../packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts), refreshing automatically at workspace setup and manifest changes with a running language server notification, while proving the full rename-and-recovery cycle in one live editor session.

## Non-goals

- Creating a second permission table or second dependency resolver.
- Rolling out generated package-local Oxlint overrides beyond `@inventory/catalog-domain`.
- Replacing `bun run beep laws boundaries` as CI authority or moving relative-import, export-legality, manifest-only, declaration, or exception checks into Oxlint.

## Constraints

- Share the classification and permission functions from [Repo.service.ts](../../packages/tooling/tool/cli/src/Repo.service.ts) and [Boundaries.check.ts](../../packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts).
- Deterministic idempotent output: sorted denied target package names plus subpath patterns covering source and test TypeScript in [catalog domain](../../packages/catalog/domain/package.json), extending the root Oxlint config; a repeated run with unchanged input leaves the generated file untouched on disk.
- Avoid self-triggering watch loops when writing generated configuration; keep CI `boundaries:check` authoritative even when generated files are absent or stale.
- Do not fabricate LSP notifications or skip capturing real editor, extension, and language server versions plus separate setup/refresh timings.

## Acceptance

- [x] A deterministic generator produces the package-local Oxlint override for `packages/catalog/domain` from the shared boundary table (exact package name + subpath pattern per denied target, sorted, idempotent second run leaving mtime/bytes unchanged).
- [x] Workspace setup and manifest-change triggers (workspace set, package name, or classification changes) recompute the override and notify the running language server when output changes, without self-triggering loops.
- [x] Live verification in one un-restarted editor session is recorded in `history/`: denied package and subpath imports report one diagnostic each (while an allowed neighbor and lookalike stay clear), renaming `usage-domain` to `metering-domain` refreshes diagnostics to the new edge, replacing with a permitted import clears diagnostics, undoing restores the original diagnostic (matching behavior in a test file), and the withheld-refresh control proves `bun run beep laws boundaries` still refuses the forbidden edge while distinguishing missing declarations from denied dependencies.
- [x] `bun run beep laws boundaries` and all repository checks on the final head pass in CI.

## Decisions

- [Pilot generated named-import Oxlint overrides in catalog domain](../../explorations/architectural-boundaries/decisions/2026-12-15-pilot-generated-oxlint-overrides-in-catalog-domain.md)
- [Refresh generated Oxlint overrides at workspace setup and manifest changes with LSP notification](../../explorations/architectural-boundaries/decisions/2026-12-15-refresh-overrides-on-setup-and-manifest-changes-with-lsp-notify.md)
- [Pilot covers denied named package edges from the boundary law table](../../explorations/architectural-boundaries/decisions/2026-12-15-pilot-covers-denied-named-package-edges-only.md)
- [Confirm architectural-boundaries brief, graduate, and start catalog-boundary-diagnostics](../../explorations/architectural-boundaries/decisions/2026-12-15-brief-matches-graduate-catalog-boundary-diagnostics.md)

## Closing

[PR #1827](https://github.com/beep-effect/inventory-import/pull/1827) merged as `8fbe717307` with green CI, delivering the shared-table Oxlint override generator for `@inventory/catalog-domain`, workspace setup and manifest/classification watch triggers, `beep-oxlint` LSP notification on actual override byte changes, and unit/property/integration tests. The un-restarted VS Code `1.150.0` + `oxc.oxc-vscode` `v1.64.2` + `oxlint` `1.95.0` rename verification and withheld-refresh `laws boundaries` control are recorded in [the live editor verification receipt](history/2026-12-15-live-editor-verification.md).
