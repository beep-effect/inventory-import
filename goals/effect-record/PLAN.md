---
type: Plan
title: Plan for adopting effect/Record
description: Prove a key count, migrate confirmed sites by file owner, then use recorded patterns for typed checks and agent guidance.
---

# Plan for adopting effect/Record

Seeded 2026-12-15 from the [signed brief](../../explorations/effect-record/BRIEF.md).
Launched 2026-12-15. The [specification](SPEC.md)
owns acceptance. Benjamin approved the [read-order trait](../../explorations/traits/decisions/2026-12-15-preserve-dictionary-read-order.md) at step 8.

| # | Step | Status |
| --- | --- | --- |
| 1 | Reconcile the pinned census with the launch revision. Verify export drift and scope, assign each file to one writer and open the [migration and pattern inventories](inventory.md). | done [proof](history/2026-12-15-launch.md) |
| 2 | Prove REC-3554 end to end. Replace the ledger key count with R.size, add regression coverage, verify the inferred count type and record the first migration and pattern. | done [proof](history/2026-12-15-launch.md) |
| 3 | Resolve the 827 reviews and adjudicate new findings with their owners. Read every related row with its lead. Test uncertain assumptions, preserve representative controls and record the separate example review. | done [proof](history/2026-12-15-review.md) |
| 4 | Migrate all confirmed sites in file-disjoint batches, including type-only and isolated changes. Update both inventories with each batch. Recheck callers and package boundaries before merging. | done [proof](history/2026-12-15-traversals.md) |
| 5 | Repeat every export search on current source. Reconcile changed sites, newly introduced opportunities and remaining exceptions. Return new confirmations to step 4. Audit the pattern inventory before implementing a rule. | done [proof](history/2026-12-16-audit.md) |
| 6 | Replay fixtures against existing diagnostics. Probe type-aware Oxlint. Implement and document the new blocking law for proven gaps, using a typed repository check if needed. Measure cost and coverage. | done [proof](history/2026-12-15-enforcement.md) |
| 7 | Integrate the check into local quality commands, change selection and hosted CI. Demonstrate the failing regression and passing restoration in both environments. | done [proof](history/2026-12-15-enforcement.md) |
| 8 | Extend the idiom hook and skills from migrated examples. Ask Benjamin to approve the five-field judgment trait, then save it with its decision and standards entry. Verify positive and silent cases. | done [proof](history/2026-12-15-enforcement.md) |
| 9 | Repeat the final search and quality checks including enforcement code, verify every acceptance item and merge the separate closeout PR. Confirm completion from main. | done [proof](history/2026-12-16-audit.md) |

## First slice

Locate `firstLedger` in [Comments.check.ts](../../packages/tooling/tool/cli/src/commands/Laws/Comments.check.ts)
using REC-3554. Its original line 499 counts files with `A.length(R.keys(ledger))`.
Use `R.size(ledger)` and leave the adjacent sum of place counts intact. Exercise
a ledger whose entry count differs from its sum. Include a negative control for
code that consumes the keys themselves. If the site moved or already changed,
trace its replacement and record the evidence before choosing a remaining count.

Run from the repository root after editing the [Comments tests](../../packages/tooling/tool/cli/test/Comments.test.ts).

```sh
bun run --cwd packages/tooling/tool/cli test test/Comments.test.ts
bun run --cwd packages/tooling/tool/cli check
bun run check:changed
```

## Migration batches

Assign one writer per file across all symbols. Start with a small batch of ordinary
readonly dictionaries and key counts. Separate index signatures with keyof drift,
contextually typed singleton literals and traversals over possible getters for
focused proof. Preserve an operation's caller-visible contract when several
specialists recommend different rewrites. Record each batch in a dated history
file and link its IDs and PR. Add numbered rows for additional batches as needed.

## Enforcement and guidance

Compare [typed profiles](../../packages/tooling/tool/cli/src/commands/Laws/internal/typedRule.ts)
with [idiom checks](../../packages/tooling/tool/cli/src/commands/Laws/IdiomRules.check.ts).
Demonstrate actual type and import resolution with the installed tools. Record
which fixtures existing diagnostics cover, which require the new rule and which
belong to human judgment. Update the [idiom standard](../../docs/standards/idioms.md).

Trace the check from [CLI scripts](../../packages/tooling/tool/cli/package.json)
through [root quality commands](../../package.json), [partitions](../../packages/tooling/tool/cli/src/commands/Check/CiPartitions.data.ts)
and [CI](../../.github/workflows/ci.yml). Keep the intentional violation off main.
Record the exact command and output for the new rule once its implementation is chosen.

Extend the [edit hook](../../packages/tooling/tool/cli/src/commands/Hook/EditHook.task.ts)
using [filter hints](../../packages/tooling/tool/cli/src/commands/Hook/FilterIdioms.rules.ts)
as a precedent. Run `bun run --cwd packages/tooling/tool/cli test:second test/IdiomHook.test.ts`
and the tests owning the new scanner. Use a real ambiguity from the migration for
the trait. Keep approval pending until Benjamin explicitly answers in dialog.

## Closure

Name `goals/effect-record` in every goal PR. Follow the [goal run procedure](../README.md#running-a-goal-with-goal).
Record what changed, what was learned and residual limitations in the closing note
during the separate documentation closeout. Only after that PR merges can
`bun run beep goals done effect-record` establish `goals/effect-record: complete`.

## Closing note

[PR 1968](https://github.com/beep-effect/inventory-import/pull/1968) replaced
the first ledger count. [PR 1996](https://github.com/beep-effect/inventory-import/pull/1996)
extended the migration across the repository and added the typed check,
edit hook and guidance. [PR 2018](https://github.com/beep-effect/inventory-import/pull/2018)
covered a release fixture added during integration. The [audit](history/2026-12-16-audit.md)
reconciles the original 4,564 observations and the later discoveries.

Counting keys needs no value reads. A traversal can change which getters run,
and an update can evaluate the replacement before the original copy. That
distinction explains why the law blocks proven key counts while the hook
asks the author to check read order. A similar type distinction matters for
index signatures. Changing their spelling can remove number from keyof.
The [inventory](inventory.md) preserves these exceptions and their evidence.
