---
type: Decision
title: "ci-cache step 7: each package writes its own Encoded drift test"
date: 2026-12-03
state: answered
---

Answered 2026-12-03, by dialog with the orchestrator: I chose the first option, each package writes its own drift
test; the agent recommended the same. Build it, merge it through the gate when it is green, merge main often (root-scripts is also changing
`turbo.json` and the package scripts), and count the replays on a change to one package from a real run.

The question, from [ci-cache's step 6 notes](../../../goals/ci-cache/history/2026-12-03-acceptance-readings.md):
every package's `check`, `test` and `build` waited for `//#encoded:write`, one root task that hashes every code file
(goals/merge-conflicts, step 3). A task's hash holds its dependencies' hashes, so any code change anywhere gave all
of them a new hash, and on CI only `lint`, the proofs and `test:slow` replayed from the shared cache (run
47064500912).

The options:

1. **Each package writes its own drift test** (chosen). A package task `encoded:write` runs `laws encoded --write`
   for that package alone, and its `check`, `test` and `build` wait for it. A package's change replays the rest:
   108 to 111 of the check's 114 package tasks for a leaf package, about 90 for the median one, 4 to 11 for a
   foundation package, by the step 6 count.
2. The written file as an input of `check`, `test` and `build`, written by a turbo run before them. As many replays,
   but every caller must write first, and turbo's hashing of a git-ignored input was not verified.
3. As it is: 31 to 43 of 114 replay on any change.

What holds the choice in place: `config-sync`'s `scripts` rule asks every package with a `check` for its
`encoded:write` script, and writes it, so no package goes without the task unseen.
