---
type: Plan
title: Fallow findings burndown plan
description: Measure the starting point, agree limits and scope, and reduce confirmed findings in behavior-tested batches.
---

# Plan

| # | Step | Status |
| --- | --- | --- |
| 1 | Measure dead code, duplicate groups, cyclomatic and cognitive complexity, and estimated CRAP on a named main commit | done [baseline](history/2026-12-04-baseline.md) |
| 2 | Settle the per-function limits, cleanup scope, coverage evidence and PR enforcement with Benjamin | done |
| 3 | Reconcile scan exclusions and coverage inputs, then rank findings by risk and owning package | done [merged measurements](history/2026-12-05-merged-main-measurements.md) |
| 4 | Trace inherited dead-code findings and remove confirmed unused code in the agreed scope | done [dead-code trace](history/2026-12-10-dead-code-trace.md) |
| 5 | Trace clone groups, verify shared behavior and consolidate the confirmed duplicates | done [zero duplication](history/2026-12-08-zero-duplication.md) |
| 6 | Reduce functions above the agreed limits, starting with the highest risk, and exercise the affected paths | done [the complexity batch](history/2026-12-10-batch-complexity-and-similar-code.md) |
| 7 | Measure high-CRAP candidates with test coverage, add missing behavior tests, and compare scores | done [measured CRAP](history/2026-12-10-measured-crap.md) |
| 8 | Verify the agreed PR policy on a passing change and a violating change if enforcement changes | done [gate verification](history/2026-12-05-workspace-inventory.md#pr-gate-verification) |
| 9 | Reconcile the five findings on main, record residuals, merge the closing packet and run the completion check | done [the closing comparison](history/2026-12-10-closing-comparison.md) |
| 10 | Gate new clones (`bun run check`, CI, `introduced-clone-group` as error) and new unreviewed similar-code candidates (a required pull-request job), in step 5's pull request | done [clone and similar-code gate](history/2026-12-09-clone-and-similar-code-gate.md) |

Benjamin set the per-function maxima at 7 cyclomatic and 10 cognitive. The scope includes all confirmed findings throughout the workspace. Newly introduced over-limit functions fail the PR audit.
Each cleanup batch records its base and head, findings removed or retained, and tests
in this goal's history.

For CRAP comparisons, produce an Istanbul map or raw V8 coverage at each revision and run Fallow against that
revision's source. Record the suite, source scope, runtime, coverage source and tool version. The GitHub Action
currently runs Fallow 3.51.0 and the local catalog installs 3.53.0. Exercise the PR gate using its actual version.

## Closing note

Closed on 2026-12-10. On merged `main` the clone groups are zero, no function is over 7 cyclomatic or 10 cognitive
outside six reasoned overrides, every in-scope function at CRAP 30 or more is tested below it or a workerd runtime gap
with its proof, and the dead-code report holds only what the trace keeps with its contract. The
[closing comparison](history/2026-12-10-closing-comparison.md) sets the five measures beside the opening scan and names
each residual.
