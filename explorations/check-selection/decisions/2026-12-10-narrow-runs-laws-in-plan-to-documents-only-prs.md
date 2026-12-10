---
type: Decision
title: "Narrow runsLawsInPlan to documents-only pull requests"
date: 2026-12-10
state: answered
chose: orchestrator
asked: delegated
options:
  - "Narrow runsLawsInPlan"
  - "Raise plan's timeout"
  - "Split the heavy partitions"
recommended: "Narrow runsLawsInPlan"
answer: "Narrow runsLawsInPlan"
decides: goals/check-selection#2
---

Question: After `#1609` landed, `runsLawsInPlan` ran every root-law partition and the documentation laws sequentially
inside the 15-minute `plan` job for any scoped pull request outside the CLI workspace. On code pull requests (`#1658`,
`#1639`), cold law caches caused `plan` to cancel at ~15m20s and skip every downstream job. How should we fix the
regression?

Answer: Orchestrator chose "Narrow runsLawsInPlan" under Benjamin's delegated authority; the same option was
recommended (delegated, 2026-12-10).

`runsLawsInPlan` now returns true only for documents-only pull requests (`leftOut` non-empty and every left-out
partition is `DocumentsOnly`). Every pull request that changes code goes back to the 5-runner `laws` matrix, while
documents-only pull requests continue to run their laws inline inside `plan` (and pair with `#1655` to run only
`laws-root` under 3 minutes).

Reverse: widen `runsLawsInPlan` in `CiPlan.rules.ts` once code pull request law caches stay reliably warm within the
`plan` timeout.
