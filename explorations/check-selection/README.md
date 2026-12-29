---
type: Exploration
title: Check selection
description: How a change comes to run only the checks it can fail, locally and in CI, so certainty arrives sooner and no runner works on something the change cannot affect.
status: graduated
stage: graduated
next: check-selection is complete; check-relevance and back-pressure each end with a reading over counted runs.
---

# Check selection

Benjamin asked on 2026-12-05 for this repository to run only the checks a change needs, as beep-effect's `yeet verify`,
`yeet publish` and CI do, or better: faster CI, no wasted compute, a shorter time to certainty
([capture](CAPTURE.md)).

| Report | Headline |
| --- | --- |
| [01 How beep-effect selects checks](research/01-how-beep-effect-selects-checks.md) | Five layers (a pattern profile before any runner, label-gated heavy checks, a typed route, turbo `--affected`, a remote cache). The profile and the cache carry the saving; the 28-kind route skips work on 2.4% of heads. Wait for a runner, not the checks, sets its time to certainty. |
| [02 What this repository runs today](research/02-what-this-repository-runs-today.md) | One classifier, asked by each job after it installs. A green pull request takes a median 39.6 minutes to both gates while its longest job takes 8.2. 57% of pull-request compute is runs cancelled by a newer push; the merge that lands is checked three times; the root laws take 7.5 minutes on every change. |

## What the two reports say together

A finer classifier is the smallest of the savings on offer. This repository already skips by job on the workspace
graph, and beep-effect's finer layer found little left to skip. The cost and the wait are elsewhere:

1. **Runs thrown away.** 625 of 994 pull-request runs on 2026-12-05 were cancelled by a newer push after about 38
   job-minutes each. The runner pool was nearly full, so every other run waited: a median 13.4 minutes a job.
2. **One tree, three runs.** The pull request's run, its merge group (every job, no profile) and the push to `main`
   (every job, forced) each check the merge that lands.
3. **The root laws.** They run whole on every change, replay 5% to 15%, and are the critical path of a documents-only
   run: 6 to 12 minutes against a decided target of under 3.
4. **Edges of the classifier.** Merge groups do not ask it; its whole folder, every manifest, the root `decisions/`
   and `.agents/` each run everything; each job takes a runner and installs before it asks.

## Decisions that already bind

The four rounds of "change classification" and the CI speed entries in
`explorations/ideal-architecture/DECISIONS.md` and its `decisions/` folder: relevance by the workspace graph and no
change atoms; a documents-only change runs every root law; `main` runs everything; a manifest, workflow or
classifier change runs everything; each job asks for itself and the required gates never accept `skipped`. Report 02,
section 4, lists each with its path. A proposal here that crosses one is put to Benjamin as a decision that
supersedes it, never assumed.

## Neighbours

- [change-taxonomy](../change-taxonomy/README.md) names the kinds of change and leaves "the change classes
  themselves" open, as the seed of a change ontology that picks checks. This packet decides what does the picking.
- [ci-sharding](../ci-sharding/README.md) graduated to `goals/ci-plan` on the same day and owns CI's layout: the
  census, the forced run at the merge group and the plan job. This packet's goal
  [builds on it](decisions/2026-12-05-check-selection-builds-on-ci-plan.md).
- `goals/check-footprint` is in flight on the cost of each check on the workstation and the runner. This packet
  takes its measurements as given and does not redo its steps.

## Decisions

Sixteen, all answered by Benjamin by dialog on 2026-12-05, each as recommended; `bun run beep decisions list
explorations/check-selection` prints them. The [brief](BRIEF.md) is signed, and the packet graduated to the goal
[check-selection](../../goals/check-selection/SPEC.md) the same day.

Five of them supersede one part each of an earlier decision in `explorations/ideal-architecture/decisions/`: "main
always runs everything" and "every manifest runs everything" (round three), "each job asks for itself, after its
install" (round four), "a documents-only change runs every root law" (round two), and the pre-push hook running
every check CI selects. One changes a line of the frozen log: the merge group writes the shared cache too.

## Left for later

Selection of tasks inside a job by the diff, and the change classes as a closed list
([change-taxonomy](../change-taxonomy/README.md)).

## Trail

- 2026-12-05: packet opened from Benjamin's request. beep-effect read at `aad74bf165be` (report 01); this repository
  read at `f2888a7f0` and 60 green pull-request runs, 60 red, 20 merge groups and the day's 994 runs measured
  (report 02).
- 2026-12-05: fifteen decisions answered in four rounds of dialog, each as recommended. Brief written and signed;
  graduated to the goal `check-selection`, not started.
- 2026-12-05: `ci-sharding` and its goal `ci-plan` were found on `main` when the branch met it. A sixteenth
  decision: this goal builds on ci-plan and keeps only what ci-plan lacks; SPEC, PLAN and the brief's map rewritten.
- 2026-12-09: Benjamin asked what the last 20 merged pull requests ran that their change could not fail
  ([report 05](research/05-what-twenty-merged-pull-requests-ran.md)). Ten decisions by dialog, each as recommended;
  a second goal, [check-relevance](../../goals/check-relevance/SPEC.md), owns the report, tasks by declared inputs
  and the workflows beside `ci.yml`. "Selection of tasks inside a job" is no longer left for later.
- 2026-12-10: Benjamin asked for back pressure ten times faster. The latest 30 failed pull-request runs were read
  ([baseline](../../goals/back-pressure/history/2026-12-10-baseline.md)). Three decisions by dialog, each as
  recommended; a third goal, [back-pressure](../../goals/back-pressure/SPEC.md), owns the time from a mistake being
  written to its refusal being read.
- 2026-12-29: [runs are counted, not days](../ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md). The
  measured weeks and the freeze on the edit checks' files end; the targets stay.
- 2026-12-29: [check-selection](../../goals/check-selection/PLAN.md) closed on 27 code runs and 24 documents runs. The speed targets are
  met; the cost, 178.8 billed minutes per merge against 89.6, is
  [reported with its reasons](../../goals/check-selection/history/2026-12-29-the-verdict.md).
