---
type: Decision
title: "An import whose own write keeps failing for more than an hour says that it cannot be taken back yet"
date: 2026-12-25
state: superseded
chose: benjamin
asked: dialog
options:
  - "Add one line"
  - "Change nothing"
  - "Add the line and mail them"
recommended: "Add one line"
answer: "Add one line"
decides: goals/alchemy-domain-uptake#3
governs:
  - packages/catalog/web/src/Result/ResultWords.rules.ts
  - packages/catalog/web/src/Result/ResultStep.rules.ts
superseded_by:
  - "decisions/2026-12-26-an-import-unfinished-for-an-hour-says-it-is-our-problem"
---

# An import whose own write keeps failing for more than an hour says that it cannot be taken back yet

**Question.** If the app's own write keeps failing for more than an hour, what should the page say then? The items are
in, and the Result step shows their counts. What stays blocked is taking the import back and reviewing it again, and
nothing on the page said why.

**Answer.** Add one line: the items are in, and taking the import back is not possible yet because of a problem on our
side that we are working on. I chose; the agent recommended the same.

**Rationale.** Within the hour the server tries again every minute, and the person has nothing to do. After it they may
want to take the import back and find they cannot, so the page gives the reason. A mail would report a problem they can
do nothing about, on an import whose items are all there.

**How to reverse.** A new decision. The line is worked out when the page is read, so nothing stored changes.
