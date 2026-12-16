---
type: Goal
title: Fallow findings burndown
description: Reduce confirmed dead code, duplicate implementations and complex functions across Inventory Import, with test evidence for change risk.
status: done
from: explorations/fallow
carriedFrom: goals/fallow
---

# Fallow findings burndown

## Objective

Benjamin opened this goal on 2026-12-04 to identify and reduce duplicates, dead code, high cyclomatic complexity,
high cognitive complexity and high CRAP scores. He asked for industry-informed limits and a decision interview.
The [opening measurements](history/2026-12-04-baseline.md) give the starting point. The [plan](PLAN.md) tracks the work.

## Non-goals

Product changes, production telemetry, and changes to package ownership fall outside this cleanup.

## Constraints

- Preserve observable behavior and declared package APIs. Trace each deletion and each clone family before editing.
  The schema standard requires encoded type companions. Check each candidate against its contract.
- Compare scans on named commits with the same Fallow version, filters, scope and coverage provenance. Keep each
  retained finding visible with its location and the evidence for retaining it.
- Benjamin settles the thresholds, cleanup scope and enforcement through the decision interview.
  Existing audit rules apply until a recorded decision changes them.

## Acceptance

- [x] The decisions returned by `bun run beep docs packet goals/fallow-burndown` name the accepted per-function maxima,
      the cleanup scope, how exceptions are reviewed and what a pull request must pass.
- [x] Comparable `fallow dead-code` reports account for the selected findings. Each removed symbol has a trace and
      passing consumer checks. Each retained public or required symbol has its contract recorded.
      [215 to 206, the rest kept with contracts](history/2026-12-10-dead-code-trace.md)
- [x] `fallow dupes` prints zero clone groups on merged main. Each traced exception is a reasoned entry under
      `duplicates.ignore`, and traces and behavior tests cover each shared implementation.
      [0 groups on `39ca0fe91`](history/2026-12-09-clone-and-similar-code-gate.md#zero-clone-groups-on-merged-main)
- [x] A full `fallow similar-code` scan, run in slices of source files so that no slice stops at fallow's comparison
      limit ([decision](../../explorations/fallow/decisions/2026-12-10-the-full-similar-code-scan-runs-in-slices-and-names-what-fallow-cannot-lift.md)),
      leaves no candidate open: each one is consolidated or recorded as reviewed with its reason. What fallow cannot
      lift (functions truncated at the model's token limit, the 20-neighbour cap, extraction skips) is named with its
      counts in the history.
      [374 verdicts, 21 repeated pairs named, on `daaa034b84`](history/2026-12-10-batch-complexity-and-similar-code.md#the-full-similar-code-scan)
- [x] A pull request that adds a clone group or an unreviewed similar-code candidate fails its checks.
      [The gate](history/2026-12-09-clone-and-similar-code-gate.md)
- [x] `fallow health --complexity` at the agreed limits accounts for every in-scope exceedance of either maximum.
      Focused behavior tests pass for refactored functions.
      [Six exceptions, none other, on `243c19a9dc`](history/2026-12-10-batch-complexity-and-similar-code.md#measured-on-merged-main)
- [x] `fallow health --coverage <path>` records which high-CRAP functions received measured scores, which scores fell
      after changes, and which remain estimates. The closing scan satisfies the agreed risk target.
      [Ten fell, ten runtime gaps proven, six scratchpad estimates](history/2026-12-10-measured-crap.md)
- [x] The closing history compares the five measurements on merged code, names residual findings and records the
      publication checks and PRs. After the closing packet merges, verify with `bun run beep goals done fallow-burndown`.
      [The closing comparison](history/2026-12-10-closing-comparison.md)

## Decisions

The [Fallow adoption decisions](../../explorations/fallow/DECISIONS.md) govern the existing audit, notably decisions
10 and 11 on advisory complexity and duplication and inherited exports. This packet records new rulings in the
[Fallow exploration](../../explorations/fallow/README.md).

Benjamin chose maxima of [7 cyclomatic and 10 cognitive per function](../../explorations/fallow/decisions/2026-12-04-fallow-seven-and-ten.md).
The [cleanup scope](../../explorations/fallow/decisions/2026-12-04-fallow-confirmed-issues.md) includes all confirmed issues across apps, packages, tooling and tests. Each exception requires case-specific evidence.
The [CRAP proof decision](../../explorations/fallow/decisions/2026-12-04-fallow-crap-proof.md) sets the review threshold at 30 and requires targeted coverage or a documented runtime gap with behavior proof.
The [pull-request decision](../../explorations/fallow/decisions/2026-12-04-fallow-new-complexity-gate.md) gates new over-limit functions. Clone groups and CRAP stay advisory in the PR audit.
Benjamin set duplication to [zero clone groups, with traced exceptions as ignores](../../explorations/fallow/decisions/2026-12-05-fallow-zero-clones-exceptions-as-ignores.md),
[every similar-code candidate triaged until none is open](../../explorations/fallow/decisions/2026-12-05-fallow-similar-code-triaged-to-zero-open.md)
and [one pull request for the duplication warnings only](../../explorations/fallow/decisions/2026-12-05-fallow-duplication-warnings-only.md).
He then [gated new clones and new similar code](../../explorations/fallow/decisions/2026-12-05-fallow-gate-clones-and-similar-code.md),
replacing the advisory treatment of clones.
Benjamin [included newly introduced test functions](../../explorations/fallow/decisions/2026-12-05-fallow-test-functions.md) in the same gate after the native audit demoted a test callback at cyclomatic 8.
