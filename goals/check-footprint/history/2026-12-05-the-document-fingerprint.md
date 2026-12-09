---
type: History
title: The document fingerprint
description: Why the document model's tasks missed the shared cache in the hook's clone, found on the worker machine, and the two changes that make the fingerprint the same for the same commit wherever it is checked out.
date: 2026-12-05
---

# The document fingerprint

Step 15, [decided](../../../explorations/ideal-architecture/decisions/2026-12-05-check-footprint-the-document-fingerprint-is-a-step-of-this-goal.md)
by Benjamin on 2026-12-05. On the worker machine the hook's documentation step, at main `f2888a7f0`, replayed 9 of
its 144 tasks from a cache that `bun run check` had seeded in a worktree of the same commit: 38 `docs:model` tasks
missed, and the 47 `doc-findings` after them. Each package's `.data/docs/model.sha256`, which `doc-inputs` writes,
differed between the worktree and the hook's clone.

## What differed

Found on the worker with the same commit in a worktree under `.claude/worktrees/` and a clone made as the hook makes
it, under `~/.cache/beep/pre-push/`, each installed, and every hashed line printed. The workspace fingerprint was the
same in both, and so was every file inside the root. Two things were not:

- **The compiler's library files.** The compiler serves `lib.*.d.ts` from memory under a folder of its own at the
  top of the disk, `/node_modules/typescript/lib`. Named from the root, that is a run of `../` as long as the root is
  deep: 8 in the worktree, 7 in the clone, with the same content. Every package's hash moved with it.
- **Files above the root.** `events` and `string_decoder` ship no types, so the compiler looks for them in every
  enclosing folder's `node_modules`. From a worktree that reaches the primary clone's (`../../../node_modules/events/package.json`);
  the clone under the cache has none above it.

## The change

In the inputs' hash (`DocExtract.service.ts`): a library file the compiler supplies is named `<typescript-lib>/` and
its file name, and its content is still hashed, so a new TypeScript still moves the hash; a file whose path from the
root leaves it is not hashed, since it is no part of the commit. On the worker, with this change in both checkouts,
`packages/kernel` and `packages/catalog/domain` hashed the same in each, and kernel's hash moved for a line added to
an installed `.d.ts`, to a dependency's source and to its `tsconfig.json`, and came back when each was undone.

Held by a test in `DocExtract.test.ts`: the same fixture repository at two depths, its package importing an untyped
package found only above the root, hashes the same.

## Replayed in the hook

On the worker, at `37d0671f1`, with a shared folder seeded by `bun run check` in a worktree, the hook's documentation
step replayed 94 of 144 tasks, against 59 before the change: all 47 `docs:model` tasks, each hash equal to the seed's,
and all 47 doc-findings tasks. The other 50 are never cached (47 `doc-inputs` and 3 others), so 94 is every task that
can replay. The run is in [the hook reads the cache](2026-12-05-the-hook-reads-the-cache.md#the-rerun-on-a-green-main).

## Not shown

- Nothing ran on the workstation; the worker and CI are the check.
