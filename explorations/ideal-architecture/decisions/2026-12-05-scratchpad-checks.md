---
type: Decision
title: Check scratchpad experiments in stages
date: 2026-12-05
state: superseded
chose: benjamin
asked: dialog
options:
  - Stage green PRs
  - One strict migration
  - Enforcement draft only
recommended: Stage green PRs
answer: Stage green PRs
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-05-the-scratchpad-meets-every-standard-in-one-pull-request"
---

I chose to apply the repository formatter, the shared Effect compiler diagnostics and the applicable repository laws to the scratchpad. Each experiment keeps its tests in its own `test/` folder. The agent recommended the same rollout. Land formatting and test placement first, then fix the existing violations of each group of laws before enabling that group in the repository check.

If the publication gate also fails on untouched main, keep that repair separate and hold the scratchpad pull requests until main passes.
