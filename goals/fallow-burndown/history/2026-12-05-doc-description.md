---
type: History
title: JSDoc description parsing and diagnostics
description: Trace the description reader, its recovery rules, and the hosted comparison against identical documentation fixtures.
---

# JSDoc description parsing

The CLI coverage report on `e08fa50ba` measured `descriptionOf` at 40 cyclomatic, 69 cognitive and
42.8 CRAP with 88.0% coverage. The implementation reads the lead paragraph, retains recoverable sections
and examples, and reports errors with ranges that point back into the caller's raw comment.
[Full CLI coverage and Fallow report](https://github.com/beep-effect/inventory-import/actions/runs/47512552596/artifacts/15929558229)

The regression fixture at `ff2a41cd2` supplies a pair of example titles that differ only by case, followed
by two Details sections. It checks both example bodies, retention of the first section, and the diagnostic
codes and source ranges in reading order. Revision `814b6fc53` separates the lead, section spacing,
section order, example title comparison, and recovery from unrecognized passages.

The hosted comparison runs DocBlock, DocExtract and DocLoopReview on each revision with Vitest V8 coverage
of `DocBlock.rules.ts`. Each revision's Fallow report uses the Istanbul map from its own test run.
[Paired measurement](https://github.com/beep-effect/inventory-import/actions/runs/47519411873)

The same 32 tests passed at both revisions. With the focused suite, Fallow measured `descriptionOf` at
40 cyclomatic, 69 cognitive and 43.7 CRAP with 86.75% coverage before the change, and 6 cyclomatic,
8 cognitive and 6.0 CRAP with 96.67% coverage at `814b6fc53`. The subsequent reconciliation with
landed main `976d51b54` keeps its immutable parser state and traversal. Those scores describe the
earlier comparison.
[Before](https://github.com/beep-effect/inventory-import/actions/runs/47519411873/artifacts/15933475101)
[After](https://github.com/beep-effect/inventory-import/actions/runs/47519411873/artifacts/15932851749)
