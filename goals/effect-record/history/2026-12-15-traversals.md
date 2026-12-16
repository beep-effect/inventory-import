---
type: History
title: Traversals, remaining dictionary types and examples
description: Reconcile the remaining 789 accepted or reviewed leads, 167 related proposals and 68 documentation observations.
---

# Traversals, remaining dictionary types and examples

[PR 1968](https://github.com/beep-effect/inventory-import/pull/1968) merged the
launch, review and first migrations as abf0aa402f. The next two commits are
c7c144ec53 for [readonly declarations](2026-12-15-readonly.md) and 530ea902b9
for [construction](2026-12-15-construction.md). The [traversal ledger](../traversals.tsv)
continues from the latter tree. Each row identifies the original observation,
its lead, the file and owner, the outcome, the API and its evidence. The
[pattern inventory](../inventory.md) records the preconditions.

| Original observations | Migrated | Covered by another edit | Excluded | Updated example | Kept example |
| --- | ---: | ---: | ---: | ---: | ---: |
| Remaining leads | 766 | 6 | 17 | 0 | 0 |
| Related proposals | 18 | 111 | 38 | 0 | 0 |
| Examples | 0 | 0 | 0 | 34 | 34 |

The 413 changed TypeScript files include tests, tooling and scratchpad.
REC-0691 belongs to the construction ledger under REC-0692. Related
proposals can be independent wins even where the lead was rejected.

## Parity checks

- The CLI uses R.partition with a Result callback. Successes are retaken
  paths, failures are renames. The initial boolean callback failed both
  typing and a schema assertion in LawsByFile. Both passed after correction.
- In the CLI, finite KindEnding keys stopped assigning to the existing wider
  guide and kind dictionaries. Keep the two mapped declarations. In table
  metadata, finite-key callers similarly disprove three broader bounds.
- The JSONL and tsconfig tests distinguish defining an own property from
  invoking an inherited setter. The QuickBooks parser keeps the original
  snapshot before reading nested fields. A getter can delete a later group.
  The catalog import guard accepts inherited totals and keeps its indexed
  comparison. The list-card callback still receives its original receiver.
- Return an Option from the pnpm package lookup. Omit absent metadata with
  O.getSomesStruct. The six local graph counters use R.set and Num.increment
  because every key is initialized. Unwrapping R.modify would add a fallback.
  Retain the MCP null sentinel and the optional header spread. The defaults
  law refused the proposed unwrap and empty fallback. Header copying also
  precedes routing metadata reads.
- The [review-table guide](../../../docs/review-table.md) has two additional
  TSX snippets. REC-4565 maps fixed header values to cells. REC-4566 uses a
  readonly spelling dictionary and readonly cell input. REC-4567 looks up
  units by own key. These use PROJECT-01,
  TYPE-01 and LOOKUP-01 respectively. The inline Bun comparison covered
  ordinary, missing, constructor and prototype names and three spreadsheet
  rows. It exercised the expressions independently of the surrounding UI.
- The same Bun probe compared partition direction, duplicate positional
  arguments, short rows, undefined and inherited values. All 19 comparisons
  passed on Effect 4.2.1. Runtime probes in the file groups also covered
  symbols, null prototypes, descriptor changes and getter order.

## Verification

Use Node 22.23.4 and Bun 1.4.4. Run `bun run --cwd <owner> check` for each
changed package and `bun run beep scratch check` for scratchpad. All 62
commands passed. For focused tests prepend the root node_modules/.bin to
PATH. From the owner run `vitest run --maxWorkers=2 <files>` with the
tests named in the ledger, using the package's slow configuration for
slow suites. The counts below overlap on repeated checks and examples.

| File group | Passing checks |
| --- | --- |
| Apps, access and drivers | 742 tests across 52 files |
| Catalog and review | 869 tests across 59 files including 19 fold tests |
| Package manifests and lockfiles | 605 tests |
| Model formats | 6,241 tests |
| Other codecs | 5,512 tests across 264 files |
| UI and table schema | 698 package tests and 14 focused tests |
| Tooling | 64 Agent Record tests, 235 App Map tests and 42 browser tests, 624 CLI tests |
| CLI commands | 46 of 47 files on first pass, all eight LawsByFile tests passed on rerun |
| Laws, capabilities, other models, kernel, infra and ontology | 2,654 tests in 19 packages |
| Follow-up after law fixes | 2,503 tests including Internals and LawsByFile |

For the examples run `bun run beep docs examples --write --package <owner>`,
then the owner check and `vitest run --maxWorkers=1 <generated tests>` from
each package. Select the corresponding test/doc-examples path for each
updated source. All 127 tests in 15 generated files passed across epistemics,
jsonc, managed-section, table-schema, yaml and the CLI. REC-1555 initially
kept Struct.keys. The example reports a count, so it now uses R.size and
still reports seven. The generated files remain ignored.

## Source ownership and law feedback

The offline QuickBooks drift check caught the generator still emitting the
old type spelling for REC-1286, REC-1287 and REC-1321. Update the source
templates and their imports. Run `bun run beep quickbooks-online generate`,
then `bun run beep quickbooks-online check-drift` and
`bun run beep quickbooks-online check-coverage`. Regeneration yielded the
same three migrated declarations. All 240 operations across 76 resources
reconciled. The driver, CLI QuickBooks and libpff checks passed with 107
tests passing and two libpff tests skipped.

The first changed check found three removed assertions and a native Set.
Lower the UI assertion counts from three to two and ten to eight. Use a
local MutableHashSet in the Outlook first-header generator. The email and passkey flows now reuse the session cookie predicate in TrialSite. The clone check and 14 auth tests passed. The dual,
readonly and defaults laws passed after inlining the single-use export
predicate, using A.empty for local mutable buckets and removing unwraps.

Ran check_traits in batches against 413 changed TypeScript files, matching
the latest reports by content hash. There were 247 violation classifications
and 128 inconclusive classifications. The positional argument collector now
uses an indexed A.filterMap before R.fromEntries. This removed its collection
finding. The NLP package passed its check and 176 tests again. Other reports
include existing schema ownership, absence handling, case, traversal and
time choices. Retain boundary-specific handling such as the XLSX numeric
format fallback and the UI parser's distinction between absent and present
undefined. No trait was suppressed.

## Inventory audit

Compare the sorted accepted and review IDs with the initial table, the
readonly and construction lead columns, traversal lead outcomes and the
excluded reviews. `comm -3` produced no differences. No lead repeated.
The 3,429 leads comprise 2,971 migrated, eight subsumed and 450 excluded.
The 168 related rows, 68 examples and 899 controls complete the 4,564 IDs.
Every related lead exists and all 20 pattern IDs join in both directions.
