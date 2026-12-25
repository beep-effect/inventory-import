---
type: Decision
title: "The staging sign-in database is deleted"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Delete it"
  - "Keep it"
recommended: "Delete it"
answer: "Delete it"
---

# The staging sign-in database is deleted

**Question.** Staging's site is gone, but its sign-in database was still running at Neon. Should it stay?

**Answer.** I chose to delete it. The agent recommended the same. The project and the staging accounts in it are gone,
and no copy was taken first.

**Reversal.** None for the old data. A staging deployment makes a new, empty database, after
[deployments resume](2026-12-24-no-deployments-until-further-notice.md).
