---
type: Brief
title: Pilot import diagnostics in catalog domain
description: Draft for confirmation covering generated Oxlint restrictions, automatic refresh and a live editor test through a package rename.
---

# Pilot import diagnostics in catalog domain

## Problem

A developer can type a forbidden cross-context import and learn about it only when a repository check runs.
The [package trial](research/03-generated-override-trial.md) also showed how a renamed dependency can escape
lint while an editor uses stale settings. Writing the new file alone produced no diagnostic in the observation
window. The trial supplied the watched-file event itself.

## Appetite

One package, one real editor session and one rename round trip. Benjamin's three December 15 answers in
PR #1791 set the pilot location, refresh triggers and coverage. This draft awaits confirmation. Stop after
proving the editor path or documenting exactly where it fails.

## Sketch

Use the [workspace inventory](../../packages/tooling/tool/cli/src/Repo.service.ts) and the same classification
and permission functions as the [boundary law](../../packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts).
For [catalog domain](../../packages/catalog/domain/package.json), sort the names of targets the table denies
outright. Emit each exact name and its subpath pattern under one package-local Oxlint restriction for source and
test TypeScript. Extend the root configuration. A second generation with identical input should leave the file
untouched.

Generate at workspace setup. Recompute when a manifest changes the workspace set, a package name or its
classification. When the output changes, notify the running language server about the package configuration.
The law remains the CI authority even when generated files are absent or stale.

| In the same editor, without a restart | Evidence to keep |
| --- | --- |
| Start clean, then import a denied package by name and by subpath in separate trials. | One diagnostic on the import line each time. An allowed neighbor and a lookalike name stay clear. |
| Rename the trial target from usage-domain to metering-domain and edit the import to match. | Record the manifest event, generated pattern change and config notification. The old restriction disappears and exactly one fresh restriction points at the new import. |
| Replace the import with a permitted one, then undo the rename and repeat the original probe. | The diagnostic clears, then the original import produces one error again. Show the same behavior in a test file. |
| Withhold refresh in an isolated control. | Show the law still refuses the forbidden edge. Distinguish a missing declaration from a denied dependency in the evidence. |

## Rabbit holes

A simulated LSP notification can hide a missing editor watcher. Capture the actual editor, extension and server
versions and the diagnostics on the open buffer. Check for a watcher reacting to its own output. Report setup
and refresh time separately from ordinary lint time.

## No-gos

No second permission table, resolver implementation or workspace rollout. Relative paths, export legality,
manifest-only violations, declaration checks and package exceptions stay with the [existing law](research/02-boundary-checks.md).

## Map

Proposed goal `catalog-boundary-diagnostics`. The first slice carries one denied import through setup,
automatic rename refresh and recovery in the open editor.

- Reuse the inventory, law and package linked above. NET-NEW work includes sharing classification with the
  generator, deterministic output, setup and change triggers, editor notification and the regression probes.
- Later, when the live editor evidence is accepted, consider another package only under a separate scope decision.
