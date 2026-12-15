---
type: Decision
title: "No policy ends a removed person's reads"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "No policy"
  - "End their sessions"
recommended: "No policy"
answer: "No policy"
---

Asked as move 6 (people) began.

**Question:** Decision 22 says a removed person's reads end (`access-15`, part 3). Each read's `validate` refuses them, and
the session is judged again within about a minute. Does the `EndReadsOnRemoval` policy get a job beyond that?

**Answer:** I chose no policy; the agent recommended the same. `validate` on every read and the session's re-judging carry
decision 22.

**Why:**
- A removed person keeps their sessions in their other organizations.
- Rejected, end their sessions: it would sign the person out of every other organization they belong to.
