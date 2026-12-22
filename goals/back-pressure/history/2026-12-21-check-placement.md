---
type: History
title: Where checks first refused in the before week
description: The job shares, the separate check of workflow steps and the decision to retain whole-tree checks in CI.
---

# Where checks first refused in the before week

The [before census](2026-12-21-plan-comparison.md#before-week-by-job) named 28 jobs.
Their counts sum to 2,324. Each first refused in CI. The [late list](../../../packages/tooling/tool/cli/src/commands/Check/LateChecks.data.ts)
keeps those counts as fractions of 2,324. A job that failed during setup contributes one
failure. A job running several commands still contributes only one. The census contains
no evidence for dividing a job's count among its commands.

The [law](../../../packages/tooling/tool/cli/src/commands/Laws/LateChecks.check.ts) checks
the caller and the reusable workflow. It checks refusing step names against the step list
and the edit stage, and checks literal job names and matrix partitions against the job
list and the edit stage. Add a new job with zero before-week refusals if it had none.
Run `bun run beep laws late-checks` and the [pressure fixtures](../../../packages/tooling/tool/cli/test/Pressure.test.ts).
One fixture keeps the edit list intact and introduces an unlisted job and step together.

## Step 4

Keep whole-tree refusals and both Fallow checks in CI. The [inventory](2026-12-17-step-4-inventory.md)
records each law's required inputs and the narrower advice available before push.
A local hint cannot establish tree-wide counts or resolve every peer of a similar function.
The [three-day reading](../../verification-evidence/history/2026-12-21-scheduled-and-pressure.md#first-useful-replies)
also puts every measured version over the memory limit. There is no spare budget demonstrated
for another visitor. No new edit or commit refusal is proposed. The full checks retain their
existing inputs. The comparison week and the Preview exception remain open.
