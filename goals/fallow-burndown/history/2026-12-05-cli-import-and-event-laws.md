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

Compare these two suites and their Istanbul coverage maps on hosted runners before recording a CRAP reduction.
