---
type: History
title: "What a documents-only change costs"
description: "Two ways to spend fewer billed minutes on a change to documents, measured from recorded runs and not built, and what the relevance report counted wrongly."
---

# What a documents-only change costs

Two savings were measured from recorded runs. Neither is built: the first breaks the ceiling, and the second changes a
decision that is Benjamin's.

## The laws and the domain check inside the plan's job

A documents-only merge group or push starts a runner for the laws and one for the domain check. Both could run in the
job that works out the plan. Read from 29 merge groups and 29 pushes of 24 to 29 December, by adding up the steps:

| What moves into the plan's job | Event | Median, s | p95, s | Runs over 300 s |
| --- | --- | --- | --- | --- |
| The laws and the domain check | merge group | 322 | 381 | 18 of 29 |
| The laws and the domain check | push | 267 | 312 | 3 of 29 |
| The laws alone | merge group | 186 | 223 | 0 |
| The laws alone | push | 179 | 212 | 0 |

The laws alone would save about 1.5 billed minutes in a merge group and 1.3 on a push. A merge group would wait longer
for its answer, 359 seconds at the median against 247, and its plan job would need the whole history again. Both jobs
keep their runners, as agreed with the orchestrator on 29 December.

## Fallow on a push that changes only Markdown

Of the last 100 pushes to `main` (25 December 09:01Z to 29 December 10:41Z), 21 changed only Markdown. Fallow's two
jobs billed about 63 minutes for them: 21 for the badge and about 42 for the similar-code vectors.

The badge each of the 21 wrote is byte for byte the one it replaced: the commits on the `badges` branch before and after
hold the same tree, `9a02face`. That proves less than it seems: all 42 commits hold it, so the pushes of code between
them left the badge where it was too. The reason to expect it is that Fallow's health score reads code and no Markdown.

A push that changes only Markdown still runs both. [Decision 7](../../../explorations/fallow/DECISIONS.md) says a push
to `main` writes the badge, so leaving it out is Benjamin's to choose.

## What the relevance report counted wrongly

The report called a task irrelevant when it ran only because of `transit`, a task that has no script. Turbo leaves such
a task out of its summary, so nothing said the change had reached it. The report now asks the plan's own rule. It also
read the first hundred paths of a pull request that changes code, and now reads them all.

On one merged pull request (#2467, run 52467852242) the irrelevant share fell from 28.8% to 21.0%. A second share stands
beside it: a job's time outside its tasks counts as irrelevant only when none of its tasks was relevant. That one read
19.5%. The line of 10% is read on the first. The documentation pass now names the files it loads, which by arithmetic
brings the first share of that run to about 17.6%. No run has measured that yet.
