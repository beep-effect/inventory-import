---
type: History
title: Building and updating dictionaries
description: Verify empty dictionaries, single entries and copy-on-write changes across 379 files and account for nested candidates.
---

# Building and updating dictionaries

This batch follows the [readonly migration](2026-12-15-readonly.md) at
c7c144ec53. The [construction ledger](../construction.tsv) joins back to the
original census by lead ID. It covers 797 singleton writes, 171 empty
constructors and 162 copy-on-write changes. REC-3113 and REC-3115 disappear
inside the two R.set calls in setName. Counting those as separate calls would
overstate the change. The 1,132 leads are disjoint from earlier outcomes.

## Behavior and types

Match object and call nodes by their original source spans and syntax, then
locate the unchanged expression in the new tree. Retain original key and value
expressions, including nested fixture strings. Use R.empty at the allocation
site, including inside defaults. Preserve the outer spread of decision fields
and use a singleton for absent edits in REC-0508 and REC-0509.

A Bun probe against installed Effect 4.2.1 compared prototypes, descriptors,
own key order and identity for seven keys crossed with seven values. Both
singleton forms and the immutable update agreed on all 49 combinations,
including symbols, constructor, __proto__, numeric-looking strings, false,
undefined and reference values. Empty results were distinct. A prior getter
and a value-producing call logged copy then compute in the spread and compute
then copy with R.set. Do not block this rewrite based on syntax alone.

The key-type scan found 19 computed keys inferred as finite unions. An object
holding one member cannot promise every member. Preserve a string dictionary
with an explicit key type or a string-typed route or snapshot key. In the
GitHub deletion fixture keep the empty-string response literal. Preserve the
broad key in the RDF invalid annotation fixture and Json values in the app-map
GraphQL fallback and path update. The reply at REC-2950 is called by the
private synthetic client without observing its inferred function name.

## Verification

Run `bun run --cwd <owner> check` for each package in the ledger and
`bun run beep scratch check` for scratchpad. All 49 owner commands passed
after correcting optional inputs, value inference, the unused Struct import
and the key domains. The proof includes scratchpad experiments and tests.

Prepend the root node_modules/.bin to PATH. From each package run
`vitest run --maxWorkers=2 <files>` for the changed tests. Where a separate
slow config exists pass the slow files with `--config vitest.slow.config.ts`.
Include the Exiftool service, N3 equivalence and Turtle codec, package-json
format and funding, and DataTable component tests for source-only packages.

The original selection passed 4,536 tests in 256 files. After tracing the
synthetic callback, the separate VerifyRetainedStorage run passed all 54 tests.
Together these cover 251 changed tests and the six additional files above.
The nine focused reruns after refining the key and callback types passed
1,121 tests in 64 files. Those reruns overlap the first selection. The final
inferred-key scan found no unannotated singleton key left with a finite union
among the new calls. No cast was added to force a key type.

The first changed-file run flagged mutable property types in two fixtures
and fallback handling in Decision.property.test.ts. Both fixture types now
use readonly fields. The decision tests use O.match over the encoded edits
to distinguish the omitted map from an existing one, as the encoder does.
The two branches perform different operations. The three affected packages
and tests passed again, including the 19 decision properties.
`bun run beep laws defaults` and `bun run beep laws readonly` passed.

Worktree check_traits calls covered the 379 files. They reported 113
violation classifications and 64 inconclusive ones. Rechecked 18 files
after refinements. The review retained existing schema, default, union,
time, casing and traversal choices because these edits preserve the values
supplied at the same boundaries. The newly introduced fallback in the
decision test was removed. No trait suppression was added.

The dual-function law also flagged the extracted fixture helper. It now takes
one object with the encoded flags, key and value. The CLI dual law passed,
the catalog contract type check and 19 tests passed again, and the focused
trait rerun had no findings.
