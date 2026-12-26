---
type: Decision
title: "Gate new clones and new similar code"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Clones and similar both gate"
  - "Clones gate, similar nightly red"
  - "Clones gate only"
recommended: "Clones and similar both gate"
answer: "Clones and similar both gate"
supersedes:
  - "explorations/fallow/decisions/2026-12-04-fallow-new-complexity-gate#clones stay advisory"
decides: "goals/fallow-burndown#5"
superseded_by:
  - "explorations/check-selection/decisions/2026-12-26-similar-code-is-reported-at-night-and-blocks-nothing#a similar-code candidate with no verdict fails the pull request"
---

# Gate new clones and new similar code

Question: once the repository is at zero, what keeps new duplication out? On 2026-12-04 Benjamin rejected "Gate new
clones too" ([complexity gate](2026-12-04-fallow-new-complexity-gate.md)), and decision 6 of the frozen
[adoption log](../DECISIONS.md) said similar-code discovery never gates.

Answer: both gate. `fallow dupes` must print zero clone groups, in `bun run check` and in CI, and
`introduced-clone-group` is an error in the pull-request audit. Similar-code discovery becomes a required pull-request
job, with its model cached and unchanged functions reusing cached vectors, that fails on any candidate not recorded
as reviewed. This replaces the advisory treatment of clones in the complexity-gate decision and the "never gates"
part of decision 6; where the similar-code job runs nightly stays as decision 6 set it. CRAP stays advisory.
Benjamin chose this; the agent recommended the same.

Rejected: a nightly similar-code job that turns red after merge, and a clone gate alone.

Reverse: set `introduced-clone-group` back to `warn`, take the zero-clone check out of `bun run check` and CI, and
make the similar-code pull-request job advisory again.
