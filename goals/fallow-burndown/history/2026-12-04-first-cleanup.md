---
type: History
title: First cleanup and local gate proof
description: A measured D1 schema reader, one range-bound clone group, two traced unused exports and boundary checks for both Fallow versions.
---

# First cleanup

The comparison starts on the [opening revision](2026-12-04-baseline.md). The D1 reader produces a SQLite check
from an Effect schema. It now dispatches on the supported AST tags and explicitly leaves unsupported nodes without
a derived check. The lower and upper bound filters share the same intersection rule, including how an exclusive
bound wins at equal values.

| Measure | Before | After |
| --- | --- | --- |
| D1 reader cyclomatic / cognitive | 12 / 53 | 1 / 0 |
| D1 reader CRAP with measured test coverage | 12.0 | 1.0 |
| Fallow coverage for the reader | 100%, Istanbul input | 100%, Istanbul input |
| Repository clone groups | 265 | 264 |
| Repository duplicated lines | 5,952 | 5,936 |

The original CRAP estimate was 43.1. On each version of the source, the same 43 tests passed under Vitest 5.1.2
with the matching V8 coverage provider, the JSON reporter and a source include for the D1 rule file. Fallow
`health --complexity --max-crap 0.1 --coverage <map-directory>` included the low measured scores in its output.
The complete D1 fast suite also passed (134 tests), as did its source and test type checks. Fallow's clone trace
identified the old lower/upper intersection as `dup:26b4b85b`.

Fallow's symbol traces returned no direct references or re-exports for `AiSettings` in the private Inventory app
and the unused `textFile` in its server test helpers. Under the opening scan scope the dead-code report fell
from 152 to 150. Including the two previously skipped first-party build helpers then exposed another `Encoded`
member, bringing the revised-scope count to 151. The four focused settings and import tests passed.

In a separate Git fixture, both the local Fallow 3.53.0 and the Action's 3.51.0 accepted a new function at
cyclomatic 7 and rejected one at 8. They accepted cognitive 10 and rejected 11. Each run used the repository
configuration and `fallow audit --base HEAD`. Both versions also passed an edit to a neighboring function in a file
that already contained a cyclomatic-9 function. Hosted pull-request proof and the remaining cleanup are outstanding.

## Encoded companions

The revised dead-code scan reports 129 namespace members, all named `Encoded`. Running
`bun run beep laws encoded --write` and matching generated imports back to each exact source path and declaration
found 115 of those types used by a generated `expectTypeOf` assertion. Fallow still reports them. The other 14
are the encoded type of a schema covered by [SF-9](../../../docs/standards/schema-first.md). They are the three
CLI tool errors in `Cli.errors.ts`, the five journey errors in `Journey.errors.ts`, `Expectation` in
`TwoReviewers.rules.ts`, `AuthCallFailed` in the access host test support, the three tagged errors in the catalog
web test helper `promised.ts`, and the `Sent` union in `reviewModelFold.ts`. Retain all 129 under that contract.

## Next package

Fallow's `health --hotspots --targets` identifies 16 direct dependents of the review draft's
`Standing.rules.ts`. The review package's 344 fast tests passed with scoped V8 coverage. Fallow measured
`build` at 46 cyclomatic, 70 cognitive and 46.0 CRAP with 100% coverage. Its sibling `viewRows` measured
14 cyclomatic, 37 cognitive and 14.2 CRAP with 89.2% coverage. Start the next review-domain batch with
`build`: its measured score exceeds 30 even at full coverage, so improving test coverage alone cannot clear it.
