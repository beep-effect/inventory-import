---
type: Research
title: Calibration of the canonical time trait
description: Two evaluated snapshot runs and a cross-package review of the temporal recommendation.
---

# Canonical time trait calibration

We applied the [trait trial pass bar](../../explorations/traits/decisions/2026-12-03-pass-bar.md) to `temporal-values-stay-canonical`. Four known primitive time leaks from `7165aaad6` were paired with their current migrated source files. Each file occupied one chunk. Expected labels were recorded before sending the files. The MCP request contained neutral paths and the trait name.

| Pair | Old source behavior | Run 1 | Run 2 |
| --- | --- | --- | --- |
| `packages/tooling/tool/cli/src/commands/Docs/Rework.task.ts` | Compared raw epoch seconds to an arithmetically constructed deadline. | Flagged | Flagged |
| `apps/model/src/ConfirmPlanSweep.host.ts` | Computed a retention cutoff with wall-millisecond arithmetic. | Flagged | Flagged |
| `packages/tooling/tool/agent-record/src/SessionTrace.rules.ts` | Converted decoded UTC timestamps to milliseconds and then chose the maximum before OTLP encoding. | Flagged | Flagged |
| `packages/usage/domain/src/Allowance/commands/TakeCall.command.ts` | Compared resolved UTC days as numeric ordinals in command logic. The current migration keeps ordinals only in the wire codec. | Missed | Missed |
| All four current migrations | Use typed comparison or Duration, retaining the consumer's required representation. | No review finding | No review finding |

Both runs found 3 of 4 known violations (75%), with 0 false positives out of 3 violation findings and 0 inconclusives. The eight chunks agreed on the returned review label, 8 of 8. The MCP report suppresses both compliant and not-applicable classifications, so their underlying distinction could not be compared. The observed review-label bar was met at its recall threshold in this small sample. A repeatable false negative remains in the resolved calendar case.

The two runs used separate MCP servers with the worktree's `.mcp.json`, Traits 0.5.17 and the configured `perplexity/pplx-decider-v1.2`. A disposable Git index exposed the fixture files to the tool while leaving the worktree's real index alone. The local MCP database recorded eight decision spans per run, so the repeated result came from new evaluations. End-to-end times including server startup were 2.543 and 2.314 seconds. MCP request times were 1.257 and 1.212 seconds. Provider billing was not measured. The raw reports, original manifests and snapshot copies are in the worktree's ignored `.scratch/temporal-trait-calibration/` directory.

## Cross-package review

A separate call to the same model assessed the temporal trait on 149 explicitly named, project-owned TypeScript files changed in the checkout. Dependencies, build output, doc examples, generated files and fixture directories were omitted. Local transport evidence confirms 149 file spans and 364 decision spans. The call took 31.752 seconds including server startup. Six chunks had findings across five files.

| Location | Tool finding | Source review |
| --- | --- | --- |
| `apps/model/test/ConfirmPlanSweep.test.ts`, chunk 1 | Violation | Confirmed at the snapshot's line 50. Test setup flattened a fixed day to milliseconds before adding test offsets. Reported to the model lane. |
| `packages/foundation/ui-system/ui/src/components/data-table/data-table-filters.ts`, chunk 1 | Inconclusive | Date comparison operates on UTC values in the subsequent chunk. The native local day-boundary call preserves browser DST behavior. |
| `packages/foundation/ui-system/ui/src/components/data-table/data-table-utils.ts`, chunks 1 and 601 | Inconclusive and violation | Confirmed at the snapshot's lines 668–680. Calendar validation used a native Date after initial interpretation. The corrected function keeps UTC and only exposes a native Date through a scoped browser calendar projection. |
| `packages/tooling/tool/cli/src/commands/Alchemy/AlchemyRepin.task.ts`, chunk 401 | Violation | Source review found the intended behavior. `DateTime.removeTime` resolves the local zoned day to UTC midnight and the `Pin` codec subsequently writes date text. |
| `packages/tooling/tool/cli/src/commands/Docs/Okf.check.ts`, chunk 1 | Inconclusive | The CLI owner confirmed that the heading text decodes through `CivilDay`, the order compares UTC values, and output uses `DateTime.formatIsoDateUtc`. |

The review was advisory. It ran against the files present in a shared worktree when the manifest was captured, so revisions and the full file list are retained with its report.

The focused recheck on five final platform source files took 2.947 seconds. No violation was returned. The table filter and table utility each retained a first-chunk inconclusive. The comparison and formatting functions later in those files hold UTC values around the browser calendar and legacy filter encoding adapters. No additional breach was established by source review.

## Pre-commit review of all stored traits

The worktree MCP received all 159 changed project-owned TypeScript paths in five batches, with `traitNames` omitted. Local telemetry confirmed 159 file assessments and 879 decision groups across the batches. File names were selected from the change against `7165aaad6` plus new project-owned files, with dependency, generated, and documentation-example output omitted. The last three files that changed during the calls were rechecked against all stored traits. Their follow-up returned no review findings. Full-file SHA-256 validation then matched all 159 current files against the submitted manifests.

| Batch | Files | Violation labels | Inconclusive labels |
| --- | ---: | ---: | ---: |
| Kernel, usage, patch proof, and selected temporal entry points | 24 | 1 | 0 |
| Other application files | 17 | 0 | 0 |
| Other catalog files | 38 | 2 | 9 |
| Foundation, drivers, agent record, review, and scratchpad | 35 | 63 | 9 |
| CLI | 45 | 14 | 6 |

Source review attributed the review findings to existing whole-file code, external boundaries, or unavailable context within a chunk. In particular:

- The default finding in `CellReading.rules.ts` starts at line 401, a chunk without a time migration. The `Review.rules.ts` finding catches its pre-existing distinction among blank, invalid, and parsed inputs. The new branch carries the parsed day as a UTC value. The catalog reader's new monotonic throttle is effectful orchestration.
- Most UI findings refer to existing TanStack, React and browser-state boundaries. The batch-update default is an existing public table option and now becomes a Duration before use. The dates compared after parsing are UTC values. The repeated first-chunk temporal inconclusives do not show an encoded value reaching those comparisons.
- The CLI's flagged pinned date deliberately resolves the local calendar date to UTC midnight before the pin schema encodes it. The other body, default, and tag findings did not show a new violation in the migrated CLI hunks. The record retains their advisory labels.
- The synchronous locale catalog author now constructs the encoded tagged case using projections of the two decoded case fields. This keeps the catalog string format and avoids an unchecked unwrap. The full defaults law passed on 2,105 files, and locale type, lint and 67 tests passed.

A separate temporal-only recheck covered seven final paths spanning the kernel `Instant` codec and property test, the catalog date readings and their test, the ConfirmPlanSweep host and test, and the CLI time module. The worktree receipt confirms seven assessed files and 13 decision groups. It returned no review findings. All seven source hashes matched after the review. Raw results and file manifests are in the ignored receipt directory named above.
