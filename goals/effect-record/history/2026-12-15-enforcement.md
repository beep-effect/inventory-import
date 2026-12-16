---
type: History
title: Proven key counts and advisory read order
description: Compare the installed diagnostics, exercise the new typed law, and record the hook and trait checks.
---

# Proven key counts and advisory read order

The [rescan](2026-12-15-rescan.md) landed locally as fa70b48e02. All 55
rescan IDs matched their paths and pattern families. Use COUNT-01 as the
blocking case. COUNT-02 can change type narrowing, SET-01 can change the
order of reads and BUILD-01 depends on array density.

## Tool probe

With Effect 4.2.1 and Oxlint 1.95.0, run `tsrs -p tsconfig.json` in a
fixture extending the repository config. Enable effecttsgo/prefer-effect-record
and run `oxlint --type-aware --no-ignore -c typed.json sample.ts`.
Both report the same five native calls on a string dictionary. The compiler
reports TS377143 for Object.keys, values, entries, fromEntries and hasOwn.
Neither reports the top three count shapes in
[RecordCounts.test.ts](../../../packages/tooling/tool/cli/test/RecordCounts.test.ts).
A JS rule in the same type-aware run exposed getScope but no parser services,
getTypeChecker or ESTree to TypeScript node map. Use the typed CLI instead.

## Local proof

Run `bun run beep laws record-counts`. The initial run took 3.97 seconds.
The syntax prefilter avoids loading a compiler project for files with no
candidate. The checker resolves both the lexical binding and the installed
declaration with ts-morph. A project remapping the import to a fake module
is a negative fixture. Keys consumed by the caller, entry reads, assertions,
writes and sites already reported by empty-checks stay out.

Restoring `A.length(R.keys(ledger))` in REC-3554 and running
`bun run beep laws record-counts packages/tooling/tool/cli/src/commands/Laws/Comments.check.ts`
exited 1 with `Comments.check.ts:501  Use R.size(ledger) from effect/Record to count keys directly.`
Restoring R.size made the same command exit 0.

Run `bun run --cwd packages/tooling/tool/cli check`. Run these from the
CLI workspace on Node 22.23.4.

- `vitest run --project second test/RecordCounts.test.ts test/IdiomHook.test.ts test/HookCommand.test.ts` passed 66 tests.
- `vitest run --project first test/CiPlan.test.ts` passed 40 tests, including
  allocation of record-counts:check to laws-heavy for scratchpad and tooling.
- `bun run beep ci plan origin/main` from the root selected laws-heavy.
  The root check tiers discover the CLI law script. The first stage of
  changed checks uses the CI partition table. Its Turbo inputs include
  TypeScript, package and project settings, ignore files and vendor manifests.

## Advisory review

The [approved trait](../../../explorations/traits/decisions/2026-12-15-preserve-dictionary-read-order.md)
covers the distinction between a snapshot and a traversal with interleaved
reads. The focused check_traits run on TakeBack.command.ts,
ReviewTableOptions.component.tsx and QuickBooksOnline.rules.ts returned
no findings or unassessed chunks. The hook tests exercise snapshot
and spread advice, compliant operations, unrelated bindings and protected
files. The Effect-first and Crispen skills give concrete examples.

The earlier integration and rescan reviews raised existing questions about
schema ownership, absence and collection building. Keep the Git config
parser's external optional data and the app map's token numbering before
discarding absent tokens. Numbering after filtering would close gaps.
The collections law passed again after removing a draft checker from
the test overlay. The checker uses Effect collections for its caches.

## Hosted failure on December 16

The draft of [PR 1996](https://github.com/beep-effect/inventory-import/pull/1996)
restored `A.length(R.keys(ledger))` at REC-3554 on d0cda1ab91.
The [hosted laws job](https://github.com/beep-effect/inventory-import/actions/runs/49734780450/job/153209975471)
selected the full laws-heavy partition against 0a9229dc97. Turbo missed
the cache for b034d88f4eec3aa2 and ran `bun src/bin.main.ts laws record-counts`.
The task exited 1 with this diagnostic.

```text
packages/tooling/tool/cli/src/commands/Laws/Comments.check.ts:501  Use R.size(ledger) from effect/Record to count keys directly.
```

Commit c8bf42cad9 restored the direct count. It also excluded nested
worktrees and dependencies from the task hash, repaired the mutant that
removes the edits guard, and split recognition of calls from checks on
their bindings. The law now uses the existing folderOf helper. The other
eleven similarity findings have separate verdicts for their different
contracts. Merge 11a00c4d87 kept the import-sample test for both modes.

## Hosted count after restoration

On 6d1799156d against 2017511caf, the [same hosted partition](https://github.com/beep-effect/inventory-import/actions/runs/49738588307/job/153222514313)
ran the count law after a cache miss for 041ed1353ab355c6 and printed
`record-counts:check OK`. Eleven of twelve tasks passed. Only configs:check
failed. Its diagnostics called for a concise arrow body and Num.between.
The inclusive assignment range from 64 through 79 gave the same answer
as the original comparisons for all 359 syntax kinds in the installed compiler.
