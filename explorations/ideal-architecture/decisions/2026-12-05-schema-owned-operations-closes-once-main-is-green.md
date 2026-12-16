---
type: Decision
title: "The schema-owned operations goal closes once main is green with its code in it"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/schema-owned-operations#6
options:
  - "After #1368 greens main"
  - "Close now, note the bypass"
  - "Leave it open"
recommended: "After #1368 greens main"
answer: "After #1368 greens main"
---

When does the schema-owned operations goal close, now that its pull request merged by bypass while main was red?

I chose to close it after #1368 makes main green. #1365 merged as `cc83d6349` on my order to bypass-merge every open pull
request, so no CI run has shown its code passing. The acceptance box says the checks and the exact head establish
merge readiness. That box is ticked against the first green run of main with this code in it. Step 6 of the plan and
the specification's status are then marked done in one small pull request, opened once main is green, as the hold on
new pull requests allows.
