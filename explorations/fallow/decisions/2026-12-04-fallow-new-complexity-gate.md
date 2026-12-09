---
type: Decision
title: "Gate newly introduced complexity"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Gate new complexity"
  - "Keep reports advisory"
  - "Gate new clones too"
recommended: "Gate new complexity"
answer: "Gate new complexity"
decides: "goals/fallow-burndown#8"
superseded_by:
  - "explorations/fallow/decisions/2026-12-05-fallow-gate-clones-and-similar-code#clones stay advisory"
---

# Gate newly introduced complexity

Fail a pull request that introduces an over-limit function. Keep inherited findings in the cleanup. Review clones and coverage-dependent CRAP as advisory findings. Benjamin chose this targeted change to the prior advisory complexity policy. Preserve the existing dead-code and cycle enforcement. Reverse through a later decision and the corresponding rule severities.
