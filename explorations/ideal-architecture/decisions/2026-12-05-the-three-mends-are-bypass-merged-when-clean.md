---
type: Decision
title: "The three mends, #1366, #1367 and #1368, are bypass-merged each when clean"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, each of the three when clean"
  - "Only #1366 now, ask for the others"
  - "No more bypass; gate only"
recommended: "Yes, each of the three when clean"
answer: "Yes, each of the three when clean"
---

Question: are the three mends, #1366, #1367 and #1368, bypass-merged when clean?

Answer: I chose yes, each of the three when clean. The agent recommended the same.

This knowingly departs from [the rule on main has no bypass](2026-12-05-main-has-no-bypass.md) for these three pull
requests only. That decision is not superseded and still holds for every other pull request.

Why: the three mend main, and the gate refuses while main is red, so only a bypass lands them. Each lands by the
method of [bypass-merging mend pull requests](2026-12-05-main-repair-mend-prs-are-bypass-merged-when-clean.md),
pinned to the head its owner reports clean.

Rejected: "Only #1366 now, ask for the others" adds a round of asking for the same answer. "No more bypass; gate
only" leaves main red, since the gate cannot land the mends.

Reverse: record a new decision; any other pull request goes through the gate.
