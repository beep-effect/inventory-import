---
type: Brief
title: Create a public module and return its verified import
description: Share manifest rules across scaffolding, maintenance, lookup and CI while retaining the existing release and import contracts.
---

# Create a public module and return its verified import

## Problem

[Creation](../../docs/standards/new-packages.md) starts with an empty shell. An agent adding the next module must
work out the export spelling, what else a pattern opens, which metadata to maintain and which caller may use it.
The [census](research/01-manifests.md) shows why copying a nearby manifest is unreliable.

## Appetite

One bounded first goal proves creation and adoption in two representative families. Defer the repository migration
and lookup rollout until that proof holds. The [seven decisions](README.md#decisions) govern the work.

## Sketch

Proposed syntax, not installed commands. Keep existing package creation and its first-folder `--module` intact.

```sh
bun run beep create-package module @beep/config-file ConfigSnapshot --public
bun run beep create-package module @inventory/access-domain People/Invite.rules --public --adopt
```

1. Resolve the workspace, ownership, family and intended file kind. Preview file, manifest and public path changes.
   Create a missing file or adopt one without overwriting its contents. Refuse collisions, unsupported kinds,
   internal targets and paths outside the package. Update `beep.modules` only for an actual module-folder family.
2. In the first example propose `"./ConfigSnapshot": "./src/ConfigSnapshot.ts"`. In the second,
   [the existing pattern](../../packages/access/domain/package.json) already covers `People/Invite.rules.ts`.
   Write no redundant key. Preserve approved aliases and reject ambiguous suffix removal.
3. For a new allowed pattern, show the entire newly reachable set before writing. Stop on extra exposure until
   explicitly accepted. Never override a forbidden kind or required consumer evidence. Preserve nested denials.
4. Resolve from a consumer fixture, check types and applicable boundaries, and prove a private sibling fails.
   Return the exact specifier and source. A failed operation leaves no partial edits. Repeat adoption yields no diff.
5. Use the same policy for create, preview, repair and read-only CI. Report path, field, expected value, actual
   value and remedy. Preserve unrelated edits. Flag ambiguous removals, renames and moves with their consumers.

## Rabbit holes

A kind pattern can expose tomorrow's file automatically. Test additions even if the manifest is unchanged.
Keep authored metadata separate from derived values and reuse [config sync](../../packages/tooling/tool/cli/src/commands/ConfigSync/ConfigSync.task.ts).
Defer registry, access and package release groups until there is a published consumer.

## No-gos

No new barrels, global source wildcard, silent API widening, wholesale template rewrites, vendor normalization,
private version churn, production release or mandatory generated context files.

## Map

- **First goal, `package-manifests`.** Extend [CreatePackage](../../packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.command.ts)
  and [its tests](../../packages/tooling/tool/cli/test/CreatePackage.test.ts). NET-NEW shared field policy and public
  module operation. Prove both examples in disposable fixtures, including no-op, collision, extra exposure, stale
  key, nested internal, failed verification and rollback. Check parity with existing laws and creator dry runs.
- **After parity, `manifest-enforcement`.** NET-NEW check and scoped repair using the [field matrix](research/01-manifests.md)
  and [version checks](research/02-release.md). Inventory every workspace, review batches, require a clean second
  pass and zero owned findings before blocking CI. Keep vendor findings visible.
- **After resolution is reliable, `package-lookup`.** NET-NEW query over [docs model](../../packages/tooling/tool/cli/src/commands/Docs/DocModel.task.ts).
  Run the [paired comparison](research/03-agent-lookup.md) before recommending it to agents.
