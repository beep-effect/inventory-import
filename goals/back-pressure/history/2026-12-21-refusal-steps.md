---
type: History
title: Matching the before week's failed jobs to workflow steps
description: How to recover the steps behind 2,324 late refusals and distinguish a planned job from a job that can run.
---

# Matching the before week's failed jobs to workflow steps

## The plan after the relevance timeout change

On clean main at `fd11af8f56` I repeated the [full plan comparison](2026-12-21-plan-comparison.md#comparing-the-ci-plan-with-the-before-week)
with the same base, pull request event and fresh output files. The plan allocated 26 of 26 partitions.
The output still had SHA-256 `bf73b9d3bc066c2f5e6a67d64f9ee7e3490c79c7549af0a1ab0bd3456d9111d7`.
The relevance command now has a timeout. The Preview job remains in the plan with a
[condition that prevents it starting](../../../explorations/check-selection/decisions/2026-12-19-preview-and-deploys-are-off-while-the-app-is-local-only.md).
The before week recorded 16 Preview refusals.

I compared `063ec3ba28` with `fd11af8f56` directly. The caller in `ci.yml` and the partition
definitions in `CiPartition.schema.ts` were unchanged. Outside Preview the only change in
`fleet-ci.yml` was the time limit around the same weekly relevance command with the same
800-call budget. No other job or task was removed or switched off.
[Benjamin's exception](../../../explorations/check-selection/decisions/2026-12-21-count-preview-separately-while-local-only.md)
covers only Preview and keeps all 16 failures in the count.

## Recovering the original steps

The [before week by job](2026-12-21-plan-comparison.md#before-week-by-job) gives 28 names.
I selected cached attempts whose earliest job creation fell from December 10 at 00:00 UTC
up to December 17 at 00:00 UTC. I counted completed jobs with a failure or timeout, removing
the `Fleet / ` prefix for comparison. All 28 counts matched, with 2,324 refusals across
970 attempts.

The [census record](../../../packages/tooling/tool/cli/src/commands/Ci/Census.schema.ts)
keeps the job name, conclusion and three timestamps. To recover the steps, read the
jobs of each original attempt and match on the full job name, conclusion and completion
time. Check that each job ID occurs once. Keep failed installation and deployment steps
separate from the commands they prevented from running. Count each failed job once even
if several steps failed.
