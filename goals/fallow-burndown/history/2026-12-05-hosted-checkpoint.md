---
type: History
title: Hosted clone and complexity comparisons
description: Native Fallow results and behavior tests for the CLI failure laws, infrastructure profiles, generated pages and recorded catalog cells.
---

# Hosted clone and complexity comparisons

These Fallow 3.53.0 measurements come from individual pull request revisions.
Coverage came from the named suite on each revision. The repository-wide closing scan is still due.

| Function | Cyclomatic before → after | Cognitive before → after | Measured CRAP before → after | Coverage before → after |
| --- | --- | --- | --- | --- |
| CLI `regeneratePages` | 12 → 6 | 12 → 7 | 12.3 → 6.0 | 87.5% → 93.75% |
| CLI `profileAccountChecked` | 34 → 6 | 38 → 5 | 34.0 → 6.0 | 100% → 100% |
| CLI `profileConnected` | 13 → 5 | 15 → 4 | 13.4 → 5.0 | 87.2% → 95.2% |
| Catalog `recordedRowReason` | 10 → 7 | 9 → 6 | 10.0 → 7.0 | 100% → 100% |
| Catalog `recordedEvidence` | 9 → 6 | 8 → 5 | 9.0 → 6.0 | 100% → 100% |

The full CLI baseline at `e08fa50ba` measured `regeneratePages` at 156.0 CRAP with 0% coverage.
Testing the same implementation with real Git index fixtures at `2532f28ea` brought that score to
12.3. Refactoring at `e883e4701` brought it to 6.0. Both focused revisions passed all eight tests.
[Full CLI baseline](https://github.com/beep-effect/inventory-import/actions/runs/47512552596/artifacts/15929558229) · [Test-only](https://github.com/beep-effect/inventory-import/actions/runs/47515945924/artifacts/15931706066) · [Refactor](https://github.com/beep-effect/inventory-import/actions/runs/47515945924/artifacts/15931611506)

The simulated workstation suite passed all 81 tests on `8f07761fd` and `f81b7e097`.
Every measured function in the revised profile module was within 6 cyclomatic and 6 cognitive.
[Before](https://github.com/beep-effect/inventory-import/actions/runs/47515314730/artifacts/15931540877) · [After](https://github.com/beep-effect/inventory-import/actions/runs/47515314730/artifacts/15930802177)

The catalog contract suite passed all 379 tests on `5b90b85d0` and `7be5e421d`.
The shared cell projection measured 4 cyclomatic, 3 cognitive and 4.0 CRAP at 100% coverage.
[Before](https://github.com/beep-effect/inventory-import/actions/runs/47516282387/artifacts/15931835740) · [After](https://github.com/beep-effect/inventory-import/actions/runs/47516282387/artifacts/15931337448)

The scanner used by CLI failure laws passed all 24 behavior tests on `74b05811b` and `e2633d703`.
Nine clone groups touched `failuresCode.ts` before the refactor and zero touched it afterward.
The full reports counted 248 → 239 groups, 600 → 573 instances and 5,905 → 5,831 duplicated lines.
[Before](https://github.com/beep-effect/inventory-import/actions/runs/47512374348/artifacts/15930141635) · [After](https://github.com/beep-effect/inventory-import/actions/runs/47515544484/artifacts/15930763059)
