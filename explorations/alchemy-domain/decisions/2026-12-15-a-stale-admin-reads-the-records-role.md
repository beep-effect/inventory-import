---
type: Decision
title: "A person the record no longer holds as admin reads the record's role"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "The record's role"
  - "Today's sentence"
recommended: "The record's role"
answer: "The record's role"
---

Asked in #1929 (move 6, the people model in memory).

**Question:** A person presses a role change or a removal while their session still says admin, but the record says they were
demoted or removed a moment ago. The model refuses. What do they read?

**Answer:** I chose a sentence built from what the record holds now; the agent recommended the same. For example: "You
are now an editor in Prairie Supply. This needs the admin role: ask an admin there."

**Why:**
- It says what is true.
- Rejected, today's sentence filled from the session: it would read "You are an admin in Prairie Supply. This needs
  the admin role", which contradicts itself.
