---
type: Decision
title: "The zero-duplication pull request covers duplication warnings only"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Duplication warnings only"
  - "Every fallow warning"
recommended: "Duplication warnings only"
answer: "Duplication warnings only"
decides: "goals/fallow-burndown#5"
---

# The zero-duplication pull request covers duplication warnings only

Question: "remove all warnings" in Benjamin's request: which fallow warnings does the one pull request cover?
Main at `f55a081d7` also had 483 functions over 7 cyclomatic or 10 cognitive, 188 with estimated CRAP of 30 or more,
and 158 dead-code findings, 134 of them the required `Encoded` companions.

Answer: the duplication warnings: clone groups, `introduced-clone-group` and open similar-code candidates.
Complexity, CRAP and dead code stay in the burndown's own steps, which keeps one pull request reviewable and
mergeable. Benjamin chose this; the agent recommended the same.

Rejected: every fallow warning in the same pull request, which would change thousands more lines and collide with
the burndown pull requests other sessions have open.

Reverse: widen a later pull request's scope by a new decision.
