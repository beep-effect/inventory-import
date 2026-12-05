---
type: History
title: Documentation review queue scope and coverage
description: Trace the measured risk in docsStale and exercise its package selection and reporting directly.
---

# Documentation review queue scope and coverage

The full CLI run on `976d51b54` measured `docsStale` at 9 cyclomatic, 8 cognitive and 90.0 CRAP,
with 0% Istanbul coverage. The same function body was present on the change's base, `742e49ecc`.
The queue already had end-to-end coverage of changes, acknowledgments, renames and concurrent writers.
Those tests launch the CLI in a child process. The coverage map used for the score came from the Vitest process.
[Full CLI artifact](https://github.com/beep-effect/inventory-import/actions/runs/47521210336/artifacts/15934885616)

Package selection now returns all packages for a workspace read or exactly one package for a selector. The queue
task validates write options before package lookup. The added in-process tests use the real package extractor
and a temporary repository with two packages. They check missing-ledger reports, seeding by package name, reading
by relative directory, and acknowledging one changed export by absolute directory. They also check the refusal
of an unknown or ambiguous package and all three invalid combinations of write options.
[Queue implementation](../../../packages/tooling/tool/cli/src/commands/Docs/DocStale.task.ts) and
[task and CLI fixtures](../../../packages/tooling/tool/cli/test/DocStale.test.ts).

The hosted comparison runs the complete `DocStale.test.ts` from `db743000a` against both `742e49ecc`
and `db743000a`. It collects the queue implementation with Vitest V8 5.1.2 and passes each revision's
Istanbul map to Fallow 3.53.0. Using the same tests on both sides distinguishes the effect of instrumenting
the existing behavior from the effect of simplifying package selection.
[Paired hosted comparison](https://github.com/beep-effect/inventory-import/actions/runs/47524591662)

All 13 fixtures passed on each revision. At 100% measured coverage on both, the queue entry point moved
from 9 to 7 cyclomatic, 8 to 6 cognitive and 9.0 to 7.0 CRAP. Its package selector measured 3 cyclomatic,
2 cognitive and 3.0 CRAP. The history walker still measured 12 cyclomatic, 19 cognitive and 156.0 CRAP
at 0% in-process coverage on both revisions. The rename and second-parent fixtures now also call the
production task in their Git trees. They compare its output with the CLI expectations at a staged rename,
a committed rename, a reviewed rename and a merge that obtained its documentation from the second parent.
The walker resolves staged paths and traverses committed renames separately.
[Base artifact](https://github.com/beep-effect/inventory-import/actions/runs/47524591662/artifacts/15935554780)
and [revised artifact](https://github.com/beep-effect/inventory-import/actions/runs/47524591662/artifacts/15935609375).

With the rename and merge assertions running in process on both sources, all 13 tests passed at each
revision. The history walker on `db743000a` measured 12 cyclomatic, 19 cognitive, 91.89% coverage and
12.1 CRAP. On `396673aae` it measured 8 cyclomatic, 13 cognitive, 93.55% coverage and 8.0 CRAP.
Resolving the staged path measured 2/1 with 100% coverage. Resolving a committed rename measured 2/1
with 83.33% coverage. Both scored 2.0 CRAP. The walker remains above both complexity limits.
The separate queue reader still measures 20 cyclomatic and 16 cognitive at 96.77% coverage.
[Base with the same fixtures](https://github.com/beep-effect/inventory-import/actions/runs/47529074771/artifacts/15936374165)
and [changed history walker](https://github.com/beep-effect/inventory-import/actions/runs/47529074771/artifacts/15936742739).

## The queue reader

The queue reader measured 20 cyclomatic and 16 cognitive on `396673aae`, and its source is unchanged on
`f2888a7f0`. It now opens the ledger, computes one row per export, refuses unknown acknowledgments and saves
the next ledger text in separate steps. The reader measures 5 cyclomatic and 4 cognitive, and no step it calls
exceeds 6 or 3. Seeding still requires a missing ledger and every other mode an existing one. A preview still
reports the update without writing it. All 13 `DocStale.test.ts` tests passed. These are static scores from
Fallow 3.53.0 run locally; the hosted CRAP comparison has not run.
