---
type: History
title: Comparing the CI plan with the before week
description: Comparing all 26 CI partitions, the Preview exception and two runs of the refusal report.
---

# Comparing the CI plan with the before week

I used two clean worktrees. One held `063ec3ba28`, the revision of the
[before reading](2026-12-17-step-0-week.md#the-pass). The other held `7da71a1a8e`
on December 21. I installed each with `bun install --frozen-lockfile` and ran the
following command from each root, using separate empty output files.

```sh
GITHUB_EVENT_NAME=pull_request GITHUB_OUTPUT="$(mktemp)" GITHUB_STEP_SUMMARY="$(mktemp)" \
  bun run beep ci plan 751982c6aaddd7e4b780fc90e94b00f1f1ee2388 --github
```

The base was the last first-parent commit on main before December 10 UTC. Both changes
reached every partition because they touched `.github/workflows/auth-integration.yml`.
Both plans allocated 26 of 26 partitions. The two step outputs matched byte for byte,
including the job matrices, task selections and required checks. Their SHA-256 was
`bf73b9d3bc066c2f5e6a67d64f9ee7e3490c79c7549af0a1ab0bd3456d9111d7`.

## What actually runs

Both plans select Preview, the Fallow audit and the similar-code review alongside the
four matrices. The caller in `.github/workflows/ci.yml` was unchanged between these
revisions. In `.github/workflows/fleet-ci.yml`, the Preview condition now begins with
`false &&` under the [December 19 decision](../../../explorations/check-selection/decisions/2026-12-19-preview-and-deploys-are-off-while-the-app-is-local-only.md).
The before week recorded 16 Preview refusals. The job cannot start today even when
the planner selects it. Leave the acceptance item open while that condition holds.

This comparison reads the plan at the end of the before week and again on December 21.
It supplies no after-week timing sample.

## Checking the refusal report

At `7da71a1a8e` I ran both windows in UTC with the text output. The 13 tests in
`packages/tooling/tool/cli/test/Pressure.test.ts` also passed.

```sh
bun run beep check pressure --since 2026-12-10T00:00:00Z --until 2026-12-17T00:00:00Z --budget 150
bun run beep check pressure --since 2026-12-20T00:00:00Z --until 2026-12-21T04:00:00Z --budget 40
```

The first run reproduced the before week's 2,324 late refusals with no known write time.
The report printed `NoUsefulLateReplies`, zero late refusals with both ends and `none` for
each percentile. It made 84 calls and read 2,968 cached runs.

The second run printed `DifferentDuration`. Of 17 late refusals, two had both timestamps.
The two measured lines and the percentiles were:

```text
test-asserts  edit  claude-code  2s 31ms
test-asserts  edit  codex  856ms
late median: 856ms
late 90th: 2s 31ms
```

The command measures from the write to the agent reading the refusal. For the other 15
late refusals the command reported two unknown writes and 13 cases with an unknown write
or read. These 28 hours check the output only. The seven-day comparison remains open.

## Before week by job

All 28 names below first refused in CI in this reading. These are job counts. A job that
runs several steps cannot tell us each step's share, so the step-level list stays open.

| Check | Refusals out of 2,324 |
| --- | ---: |
| The root laws | 321 |
| Fallow similar code review | 306 |
| The root laws, the configs and the schemas | 299 |
| The root laws, the three longest | 235 |
| Check, test and build (all but the two longest) | 199 |
| Fallow audit | 174 |
| The documentation laws | 156 |
| Check, test and build of the CLI and the catalog's domain | 128 |
| Check, test and build of the app and the longest tests | 114 |
| Slow tests and the data grid | 68 |
| The CLI's tests, the second set | 35 |
| The search of the model | 35 |
| Check and test the catalog's screens | 32 |
| Check, test and build (drivers) | 32 |
| The app's slow tests, the first half | 30 |
| The plan of this run | 28 |
| A sample of the models' mutants | 22 |
| The model's proofs | 22 |
| The app's slow tests, the second half | 20 |
| The root laws, the scratchpad's tests | 20 |
| Two reviewers on one draft | 18 |
| Preview | 16 |
| Check, test and build of the documentation site | 4 |
| Domain verification | 3 |
| The reasoner on the vocabulary | 3 |
| The model against the review region | 2 |
| Check, test and build (heaviest modeling) | 1 |
| Check, test and build (modeling) | 1 |
