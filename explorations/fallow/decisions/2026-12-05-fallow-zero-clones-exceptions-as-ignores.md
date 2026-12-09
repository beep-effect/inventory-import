---
type: Decision
title: "Zero clone groups, with traced exceptions as configured ignores"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Zero, exceptions as ignores"
  - "Strict zero, no exceptions"
  - "Confirmed only, report not 0"
recommended: "Zero, exceptions as ignores"
answer: "Zero, exceptions as ignores"
decides: "goals/fallow-burndown#5"
---

# Zero clone groups, with traced exceptions as configured ignores

Question: main at `f55a081d7` carried 247 clone groups (598 instances, 5,888 duplicated lines). Ten were retained
under the [confirmed-issues ruling](2026-12-04-fallow-confirmed-issues.md): nine overload signatures in vendored
beep-effect utilities and one test classifier kept independent of `Act.rules.ts`. What does "zero remain" mean?

Answer: `fallow dupes` prints zero clone groups. Every confirmed clone is consolidated into one shared
implementation. A traced exception is no longer a retained finding in the report: it becomes an entry under
`duplicates.ignore` in `.fallowrc.jsonc`, each with a comment giving its reason. The vendored files stay
byte-identical to upstream, and the review test oracle stays independent of the production rule.
Benjamin chose this; the agent recommended the same.

Rejected: strict zero with no ignores, which would patch the vendored files away from upstream and make the test
oracle share the production classifier; and fixing only confirmed clones, which leaves the report above zero.

Reverse: remove the ignore entries and record the groups again as retained findings in the goal's history.
