---
type: Goal
title: Create or adopt a public module
description: Extend create-package to update a module’s public paths and verify the resulting import in two package families.
status: active
from: explorations/package-manifests
---

# Create or adopt a public module

## Objective

Give an agent one command that creates a file or adopts an existing one, changes only the necessary keys and returns
a verified import and source path. Prove it with disposable copies of [config-file](../../packages/foundation/capability/config-file/package.json)
and [access-domain](../../packages/access/domain/package.json).

Graduated from the [accepted brief](../../explorations/package-manifests/BRIEF.md) on 2026-12-16. See the [plan](PLAN.md) for sequencing.

## Non-goals

Leave workspace migration to [manifest-enforcement](../manifest-enforcement/SPEC.md) and search to
[package-lookup](../package-lookup/SPEC.md). No new barrels, blanket wildcard, release changes or live fixture modules.

## Constraints

Share the [creator](../../packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.command.ts) and
[existing public surface rules](../../docs/standards/internals.md). Keep package creation and its first-folder
`--module` option compatible, including a package named `module`. The brief's spelling is illustrative.
Use the [field matrix](../../explorations/package-manifests/research/01-manifests.md) to distinguish a fresh shell
from a mature manifest. Preserve unknown fields, conditional key order and authored aliases. Change `beep.modules`
only in module-folder families. Do not infer permission from a file's presence.

## Acceptance

- [ ] `bun run beep create-package --help` and the [creation guide](../../docs/standards/new-packages.md) show preview, create and adopt. `bun run --cwd packages/tooling/tool/cli test` and `bun run --cwd packages/tooling/tool/cli test:second` prove existing invocations still work and previews make no writes.

- [ ] Under those CLI test commands, creating `ConfigSnapshot` adds exactly `./ConfigSnapshot` → `./src/ConfigSnapshot.ts` to the export map. Adopting `People/Invite.rules.ts` preserves file bytes and uses `./*.rules` unchanged. Repeating adoption leaves no diff.

- [ ] The CLI tests compare preview with actual changes, resolve both reported imports from a permitted consumer, type-check usage and deny a private sibling. Refuse traversal, internal targets, collisions, stale keys, ambiguous aliases and unsupported kinds. Inject a verification failure and compare the tree to its pre-run state, including unrelated edits.

- [ ] The CLI tests enumerate every extra path before widening a pattern, require explicit acceptance of that set and reject stale acceptance after a file change. Never bypass nested denials, forbidden kinds or consumer requirements.

- [ ] `bun run beep laws internals`, `bun run beep laws boundaries`, `bun run beep laws pattern-keys` and `bun run check:changed` pass. Record both fixture transcripts and the tested revision in goal history.

## Decisions

- [Family export rules](../../explorations/package-manifests/decisions/2026-12-15-direct-paths.md)
- [Public module operation](../../explorations/package-manifests/decisions/2026-12-15-public-module.md)
- [Field ownership](../../explorations/package-manifests/decisions/2026-12-15-field-ownership.md)
- [Owned metadata](../../explorations/package-manifests/decisions/2026-12-15-metadata.md)
- [Accepted scope](../../explorations/package-manifests/decisions/2026-12-15-brief.md)
