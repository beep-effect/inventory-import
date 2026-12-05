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
| 3 | Reconcile scan exclusions and coverage inputs, then rank findings by risk and owning package | doing [workspace inventory](history/2026-12-05-workspace-inventory.md) and [merged measurements](history/2026-12-05-merged-main-measurements.md) |
| 4 | Trace inherited dead-code findings and remove confirmed unused code in the agreed scope | doing |
| 5 | Trace clone groups, verify shared behavior and consolidate the confirmed duplicates | doing [CLI law clones](history/2026-12-05-cli-law-clones.md) |
| 6 | Reduce functions above the agreed limits, starting with the highest risk, and exercise the affected paths | doing [CSV byte decoding](history/2026-12-05-csv-encoding.md) |
| 7 | Measure high-CRAP candidates with test coverage, add missing behavior tests, and compare scores | doing [XLSX writer](history/2026-12-05-xlsx-escaping.md) and [CLI and access coverage](history/2026-12-05-cli-and-access-coverage.md) |
| 8 | Verify the agreed PR policy on a passing change and a violating change if enforcement changes | done [gate verification](history/2026-12-05-workspace-inventory.md#pr-gate-verification) |
| 9 | Reconcile the five findings on main, record residuals, merge the closing packet and run the completion check | todo |

Benjamin set the per-function maxima at 7 cyclomatic and 10 cognitive. The scope includes all confirmed findings throughout the workspace. Newly introduced over-limit functions fail the PR audit.
Each cleanup batch records its base and head, findings removed or retained, and tests
in this goal's history.

For CRAP comparisons, produce an Istanbul map or raw V8 coverage at each revision and run Fallow against that
revision's source. Record the suite, source scope, runtime, coverage source and tool version. The GitHub Action
currently runs Fallow 3.51.0 and the local catalog installs 3.53.0. Exercise the PR gate using its actual version.
