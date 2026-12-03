---
type: Decision
title: "ci-speed step 20: the fold and the sample of mutants each on a runner of their own"
date: 2026-12-03
state: answered
---

Answered 2026-12-03, by dialog with the orchestrator: I chose to split them onto two runners, one more job per
pull-request run; the agent recommended the same. Count the jobs against the 20 GitHub runs at once, and give the
job's seconds before and after, with whether a cold fold stays under its 600 s limit.

The job "The model against the review region, and a sample of its mutants" failed on #809 (run 47098286641) and #825
(run 47104794681): two of the fold's properties, in `ReviewModelFoldOnePerson` and `ReviewModelFoldTwoPeople`, passed
their 600 s limit. Both runs ran the fold cold, beside `@inventory/catalog-domain#mutants:sample` (590 and 624 s) on
the job's four cores, with the load at 12 to 14, on runners where every task took 1.5 to 1.9 times as long as on
47092943797. That run did the same work, cold too, and passed: the fold 334 s, its long files 281 to 309 s, the sample
363 s beside it. The work was the same in all three: the same nine catalog mutants, the same commands.

The agent recommended the first option.

1. **Two runners** (recommended): the fold and the sample each a job of the `model` matrix, each with four cores. One
   more job per pull-request run.
2. **One after the other** on the one runner: no more jobs, but the job becomes the fold plus the sample, about 600
   to 900 s cold, which raises the longest-job median.
3. **No change**: a cold fold on a slow runner can fail again and is run again by hand.

Neither changes catalog-web's code nor the sample, which wait on ui-grammar step 12 and reference-grade.
