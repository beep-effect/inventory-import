---
type: Decision
title: "Scratchpad experiments stay outside the CRAP cleanup, named as residuals"
date: 2026-12-10
state: answered
chose: orchestrator
asked: delegated
options:
  - "Out of scope, named as a residual"
  - "In scope, add tests"
  - "Exclude them from health in .fallowrc.jsonc"
recommended: "Out of scope, named as a residual"
answer: "Out of scope, named as a residual"
decides: "goals/fallow-burndown#7"
---

# Scratchpad experiments stay outside the CRAP cleanup, named as residuals

Question: the health run on main of 2026-12-10 (run 48612752755, fallow 3.55.0) lists 17 functions at an estimated
CRAP of 30 or more. Six of them are in `scratchpad/experiments/ontology` (`Lake.ts`, `SqlCompile.ts` three times,
`Evaluate.ts`, `Sql.ts`), an experiment with no tests that nothing in the repository imports. The
[cleanup scope](2026-12-04-fallow-confirmed-issues.md) covers apps, packages, tooling and tests and does not name the
scratchpad. Are the experiments in step 7's scope?

Answer: out of scope, named as a residual. Benjamin, away until 2026-12-14, delegated his decisions to the
orchestrator, which chose this; the agent recommended the same. The closing history lists the six functions with their
estimated scores and the reason: experiment code outside the decided scope, run by no product path, ended by
`scratch:drop` or brought into a package by `scratch:graduate`, where that package's own gate measures it. Tests for code
the scratchpad means to drop cost more than they prove, and excluding the experiments from fallow's health would let a
graduated module bring its risk in unseen.
