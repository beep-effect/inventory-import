---
type: Decision
title: "The misused-spread law lands with every fix in one pull request"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "One PR"
  - "Fixes by area, law last"
recommended: "One PR"
answer: "One PR"
---

I chose to land the `misused-spread` law and the fix of all 898 findings in one pull request, so `main` never holds the
law red. The agent recommended the same. The diff is large but mechanical; I chose it over five or six pull requests by
area through the merge queue.
