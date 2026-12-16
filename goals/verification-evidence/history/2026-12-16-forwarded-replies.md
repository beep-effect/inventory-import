---
type: History
title: One record for a forwarded edit
description: How two linked worktrees report the first useful reply, what the hosted tests proved and which observations still need ordinary edits.
---

# One record for a forwarded edit

The [first live reading](2026-12-15-diagnostics.md#live-timing-and-forwarded-replies)
showed three timed refusals overlapping three other calls. Both worktrees could append to the
same log, and the checking process could time a reply the caller never delivered. With Cursor,
the caller could also discard the refusal as an advisory on standard output.

[PR 2002](https://github.com/beep-effect/inventory-import/pull/2002) merged at
`11b5d91ab98fc7f7d5137d4423f951c41d2c9754`, tree `a6da91e37868385ef1e1591446af2bc00361d354`.
The checking hook returns its counts to the caller. The caller records one line per file
and times a refusal only when the complete reply reaches the harness output. It retains
the larger process peak. This measures delivery to the harness. Agent reading time remains unknown.

## Hosted regressions

The merge queue executed both tasks on the merged tree with the cache bypassed.

- [The slow test](https://github.com/beep-effect/inventory-import/actions/runs/49752975821/job/153272573604)
  ran in the full slow suite. The caller and checking processes used linked worktrees with
  one Git common directory.
  A long hint separated two refusals. Cursor received the first correction. The second refusal
  still counted, with delivery unknown. Three files produced three records. Reproduce with
  `bun run --cwd packages/tooling/tool/cli test:slow test/ForwardedEdit.slow.test.ts`.
- [The second CLI suite](https://github.com/beep-effect/inventory-import/actions/runs/49752975821/job/153272574049)
  passed all 29 cases in `HookCommand.test.ts`. In the unreadable-record case, the caller still
  returned the refusal text and exit 2. It recorded no delivery time. Reproduce with
  `bun run --cwd packages/tooling/tool/cli test:second test/HookCommand.test.ts`.

## What remains open

[Step 7](../PLAN.md) still needs two [qualifying weeks](2026-12-15-diagnostics.md#which-weeks-can-qualify).
These tests used controlled inputs. No law changed stage. Keep mixed hook versions out of timing
comparisons and preserve unknowns. The [coverage week](2026-12-15-diagnostics.md#first-coverage-week)
includes this change and cannot establish a stable before or after measurement.
