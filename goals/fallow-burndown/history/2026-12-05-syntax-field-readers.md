---
type: History
title: Syntax fields in the ontology and idiom laws
description: Trace repeated parser-node reads and check the argument forms accepted by the ontology marks.
---

# Syntax fields in the ontology and idiom laws

The `f5b83a78f` Fallow scan identified clone groups of 73 and 74 tokens involving
the idiom and ontology readers. On `742e49ecc`, each still checked for an array and
filtered its elements with the same `isNode` guard. The shared `tryCode.nodes` reader
already performs that operation. The ontology reader's single-child lookup also matched
`tryCode.child`, including its behavior on absent and scalar fields.
[Native duplicate report](https://github.com/beep-effect/inventory-import/actions/runs/47517238133/artifacts/15932081471)

The ontology's path validator inspects every original array slot. It must reject a hole
even though the generic syntax-tree traversal skips holes. The regression cases at
`321a62255` exercise a sparse path and a third argument to the two-argument
`noTerm("Deferred", reason)` form. The refactor reserves that form for two literal
arguments and keeps the existing one-argument checks for paths and strings.

The paired hosted run exercises the ontology and idiom law suites on both revisions,
scans the workspace for duplicate groups, and measures both changed source files with
their revision's Istanbul map.

## Traversal of marks and imports

The full CLI report on `976d51b54` measured the ontology reader's inner `read` function at 13 cyclomatic,
24 cognitive and 13.0 CRAP with 100% Istanbul coverage. Its body was byte-identical at `1684ae64d`.
The workspace limits are 7 cyclomatic and 10 cognitive.
[Measured CLI artifact](https://github.com/beep-effect/inventory-import/actions/runs/47521210336/artifacts/15934885616)

The traversal keeps an explicit stack. For each node, the reader handles imports and re-exports, emits
findings about helper uses, names and annotations, and returns the children that still need inspection.
A counted helper call excludes its callee from those children. The regression case checks the ordered
import and helper records, including source lines, literal status and the owning declaration. It combines
a renamed re-export, a TypeScript import assignment, a type query, two sibling calls and a namespace
member passed as a value. [Reader fixtures](../../../packages/tooling/tool/cli/test/OntologyTerms.test.ts)

The earlier paired run measures the field-reader change. The updated PR's hosted CLI suite exercises the new
ordering case. The next merged-source complexity scan will measure the traversal and its two node readers.

The initial comparison passed all 54 tests at each revision and reduced the workspace from 213 to
211 groups. A 63-token group, `dup:aac520b0`, remained between the ontology and Effect import
readers. Both use the same two-argument string lookup and return None for a missing or non-string
value. The defaults and Alchemy readers had the same implementation. The latter also accepts nodes
without source offsets. Revision `2b6986ab4` shares the lookup across all four and keeps the
Alchemy input contract. The two new examples exercise an empty string and a numeric value.
[Before the field-reader changes](https://github.com/beep-effect/inventory-import/actions/runs/47522399250/artifacts/15936010317) · [Remaining group](https://github.com/beep-effect/inventory-import/actions/runs/47522399250/artifacts/15935626887)

The follow-up compares `1684ae64d` and `2b6986ab4` using the same ontology ordering fixture,
four consumer suites, and Fallow's full duplicate scan. It collects Istanbul coverage at each
revision so the change in the ontology traversal can also be measured.

All 102 tests passed on both revisions. The workspace went from 211 to 209 clone groups, 474 to
470 instances, and 6,008 to 5,975 duplicated lines. The `dup:aac520b0` fingerprint disappeared.
The shared `stringField` measured 1 cyclomatic, 0 cognitive and 1.0 CRAP at 100% coverage.
The ontology traversal `read` measured 13 cyclomatic, 24 cognitive and 13.0 CRAP before the change,
and 3 cyclomatic, 3 cognitive and 3.0 CRAP afterward, at 100% coverage on both sides.
[Base report](https://github.com/beep-effect/inventory-import/actions/runs/47527960948/artifacts/15936826553)
and [changed report](https://github.com/beep-effect/inventory-import/actions/runs/47527960948/artifacts/15936209211).
