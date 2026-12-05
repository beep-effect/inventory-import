---
type: Exploration
title: Check selection
description: How a change comes to run only the checks it can fail, locally and in CI, so certainty arrives sooner and no runner works on something the change cannot affect.
status: active
stage: research
next: Benjamin's answers to the first round, on what the packet covers, which run owns full certainty, how a run starts and the targets.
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
- `goals/check-footprint` is in flight on the cost of each check on the workstation and the runner. This packet
  takes its measurements as given and does not redo its steps.

## Open questions

- What the packet covers: selection alone, or the whole path from a push to certainty.
- Which of the three runs owns full certainty, and what the other two may leave out.
- How a run starts, so a superseded push costs little.
- The targets, and the one number that says whether this worked.
- Then: the root laws by changed file, a classify step before any install, the always-run list, selection inside a
  job, and what the local commands run.

## Trail

- 2026-12-05: packet opened from Benjamin's request. beep-effect read at `aad74bf165be` (report 01); this repository
  read at `f2888a7f0` and 60 green pull-request runs, 60 red, 20 merge groups and the day's 994 runs measured
  (report 02).
