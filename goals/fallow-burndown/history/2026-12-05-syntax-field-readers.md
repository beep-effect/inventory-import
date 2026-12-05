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
