---
type: History
title: The closing comparison
description: Step 9, the five measures of the opening scan taken again on merged main of 2026-12-10 with fallow 3.55.0, what remains of each and why, and the pull requests of the last round.
---

# The closing comparison

The closing scan is the nightly workflow's `complexity-only` dispatch on `fallow-burndown/close` at `8656698620`
([run 48640005018](https://github.com/beep-effect/inventory-import/actions/runs/48640005018), job "Fallow complexity
report", [artifact `fallow-complexity`](https://github.com/beep-effect/inventory-import/actions/runs/48640005018/artifacts/16452168067)
with `dead-code.json`, `dupes.json` and `complexity.json`), fallow 3.55.0. That head is `main` at `321a1c811` with this
branch's workflow change, its fingerprint and one decision: no source file differs from `main`. It analysed 92,721
functions in 5,064 files.

The opening scan was fallow 3.53.0 on `b2ed32333`, run locally ([opening measurements](2026-12-04-baseline.md)). Fallow's
version and the workspace's size both changed between the two, so the step-by-step comparisons in this goal's history
are the ones on the same version; the table below is the whole distance.

## The five measures

| Measure | Opening, `b2ed32333` | Closing, `8656698620` |
| --- | --- | --- |
| Dead code | 152 findings: 128 `Encoded` namespace members, 6 unused exports, 1 unused type, 1 unused component prop, 13 duplicate export names, 3 duplicate export aliases | 206 findings: 189 `Encoded` namespace members, 15 duplicate export names, 2 duplicate export aliases; no unused file, export, type, member, dependency or override |
| Clone groups | 265 groups, 634 instances, 5,952 lines (1.61%) | 0 groups, 0 lines, of 760,596 in 3,013 files; 30 ignored with reasons |
| Cyclomatic | 251 functions over 10; 521 over 7 or 10 cognitive | 0 over 10; 6 over 7, each under a threshold override at its measured value |
| Cognitive | 159 functions over 15 | 0 over 15; 0 over 10 |
| CRAP | 204 estimates at 30 or more, no coverage | 6 estimates at 30 or more, all in the scratchpad; 10 measured at 30 or more in `apps/model`, runtime gaps with behaviour proof |

The dead-code count grew because the `Encoded` companions grew with the schemas (128 to 189); every other kind fell to
the findings the trace keeps. The health run on `main` of the same morning
([run 48612752755](https://github.com/beep-effect/inventory-import/actions/runs/48612752755), fallow 3.55.0, `1eed4cf27`)
is the like-for-like step: 215 dead-code findings to 206, 17 functions over a limit to 6.

## Residuals

- **Dead code.** The 189 `Encoded` companions, which the schema standard requires; fallow cannot excuse a namespace
  member by name, so they stay at `warn`. The 15 duplicate export names and 2 aliases, each two different things or each
  with its own consumer. Each is traced, with its consumer, in the [dead-code trace](2026-12-10-dead-code-trace.md).
- **Clones.** The 30 clone groups fallow reports as ignored, each matched by a reasoned entry of `duplicates.ignore` in
  `.fallowrc.jsonc`
  ([zero duplication](2026-12-08-zero-duplication.md), [the gate](2026-12-09-clone-and-similar-code-gate.md)).
- **Similar code.** Every candidate of the full scan has its verdict; what fallow cannot lift is named with its counts
  in [the full similar-code scan](2026-12-10-batch-complexity-and-similar-code.md#the-full-similar-code-scan).
  [#1675](https://github.com/beep-effect/inventory-import/pull/1675) (merged as `98f279f24`) keeps one verdict file per
  candidate, so the required review reads each candidate by its own verdict.
- **Cyclomatic.** Six functions under `health.thresholdOverrides`, each at its measured value so any growth fails:
  `deepMerge` (8/10) and `lineBreakWidth` (8/8), vendored byte-identical from beep-effect; and four transition rules
  Verify locks by their text, `ATakeBackIsOfEverythingInForce` (9/2), `AReplaceIsOnlyOfAStoredItemOnTheVersionItNames`
  (8/6), `ARestoreIsOnlyOfAnUnchangedItemAndExact` (8/6) and `NobodyUndoesAnotherPersonsGroup` (8/4). The evidence for
  each is in [the exceptions](2026-12-10-batch-complexity-and-similar-code.md#the-exceptions).
- **Cognitive.** None.
- **CRAP.** Ten functions of `apps/model` that run only in workerd, measured at 30 or 42 at 0%, each proven by a slow
  test in workerd; and the six scratchpad functions, outside the scope by
  [decision](../../../explorations/fallow/decisions/2026-12-10-scratchpad-experiments-stay-outside-the-crap-cleanup.md).
  Both are listed in [measured CRAP](2026-12-10-measured-crap.md).

## The last round's pull requests

Each merged through the gate (`bun run beep pr merge --wait --head`) after its CI run passed on its head.

| Pull request | Merged as | What it did |
| --- | --- | --- |
| [#1618](https://github.com/beep-effect/inventory-import/pull/1618) | `df9589e86` | closed step 6 and gave the full similar-code scan's candidates their verdicts |
| [#1645](https://github.com/beep-effect/inventory-import/pull/1645) | `37a431c2c` | kept the similar-code vectors warm for every merge queue group |
| [#1651](https://github.com/beep-effect/inventory-import/pull/1651) | `0872f5896` | saved fallow's model cache from `main` only |
| [#1668](https://github.com/beep-effect/inventory-import/pull/1668) | `ac573f0a1` | warmed `main`'s similar-code vectors with the scan the queue runs |
| [#1675](https://github.com/beep-effect/inventory-import/pull/1675) | `98f279f24` | one verdict file per candidate, mending `main`'s similar-code review |
| [#1677](https://github.com/beep-effect/inventory-import/pull/1677) | `36d3c2688` | step 4, the dead-code trace and its removals |
| [#1680](https://github.com/beep-effect/inventory-import/pull/1680) | `264e641c3` | the rehearsal Workflow's tests in workerd |
| [#1681](https://github.com/beep-effect/inventory-import/pull/1681) | `321a1c811` | agent-record's tests for its ten high-CRAP functions |

The earlier rounds' pull requests are in their own histories, the complexity batch's in
[#1594 and its lanes](2026-12-10-batch-complexity-and-similar-code.md). The closing packet is two pull requests. [#1688](https://github.com/beep-effect/inventory-import/pull/1688) carries
this file, measured CRAP and the coverage input of the nightly workflow. A Markdown-only pull request after it ticks the
SPEC's boxes, sets it to done and adds the plan's closing note. `bun run beep goals done fallow-burndown` runs after
both merge.
