---
type: Decision
title: "ci-speed: the 420 s box measures a run's longest job, not its span"
date: 2026-12-03
state: answered
---

Answered 2026-12-03, by dialog with the orchestrator: I chose the first option, a run's longest job; the agent
recommended the same. Keep going on the root laws job, the slow job and the sample of the catalog's mutants. The
sample's jump to 355 to 580 s comes from reference-grade's #767, where every mutant of a file now applies:
coordinate with reference-grade before changing the mutants runner.

[ci-speed](../../../goals/ci-speed/SPEC.md) accepts a median pull-request run of at most 420 s. Over 31 green
pull-request runs on 2026-12-03 after steps 15 to 17 (`goals/ci-speed/history/2026-12-03-seen-after-steps-15-to-17.md`),
the median run spans 1,100 s from its first job's start to its last job's end, but its median longest job is 487 s.
From 09:00 runs waited for runners: GitHub runs at most 20 jobs at once for this public repository on a user account,
a run is about nine jobs, and several sessions pushed at once (47071484063 spanned 1,206 s with no job over 257 s).

The agent recommends the first option.

1. **The longest job, not the span** (recommended). The time the jobs take, which this goal can change; the wait
   depends on how many sessions push at once. The goal stays open at 487 s against 420.
2. **The span, with fewer jobs a run**: small jobs folded together, so a run needs fewer of the 20 runners; each
   run's longest job then grows.
3. **The span, read when CI is quiet**: reruns at a quiet hour; the longest-job median still sits above 420.
4. **Close ci-speed as it stands**, unmet, with what sets the time written down.
