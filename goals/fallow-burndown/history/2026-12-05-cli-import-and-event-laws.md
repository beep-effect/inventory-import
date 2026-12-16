---
type: History
title: Import boundaries and event prop verdicts
description: Preserve the order of import findings and the verdicts for compound event prop types while reducing complexity in two CLI laws.
---

# Import boundaries and event prop verdicts

The workspace inventory identified `ofImport` in the boundaries law at 23 cyclomatic and 22 cognitive, and
`judge` in the event props law at 23 cyclomatic and 34 cognitive. This batch starts from `e08fa50ba`.
The test-only commit `6d2f7a1bf` exercises the original implementation with the same cases as the revised one.

The boundaries law checks paths, Drizzle and browser imports before looking up a package. For a workspace import
it checks the declaration and test-only status before allowing the local stack or Worker entry. Existing boundary
fixtures cover those exceptions and the order of findings. The event props law now selects a reader by syntax node.
The new fixture checks a union and an intersection containing a function, an optional callback, an absence-only
union, and the precedence of an atom in either compound type.

Both hosted suites passed on both revisions, with 69 tests each. The import check measured 7 cyclomatic and
6 cognitive at 100% coverage, with measured CRAP down from 23.0 to 7.0. The event verdict reader measured
2 cyclomatic and 1 cognitive at 66.7% coverage, with measured CRAP down from 23.2 to 2.1.
[Before](https://github.com/beep-effect/inventory-import/actions/runs/47510284154/artifacts/15929006477) · [After](https://github.com/beep-effect/inventory-import/actions/runs/47510284154/artifacts/15928188948)

The props traversal still exceeded the limits at 12 cyclomatic and 13 cognitive. Indexed member lookup measured
8 cyclomatic and 7 cognitive. Both readers now recognize the same member-bearing shapes and unwrap aliases and
parentheses by the same rule. A public law fixture at `0c3bc840d` checks a wrapped local intersection with an
indexed callback and an indexed boolean on the second member type. The callback passes and the boolean is reported.
