---
type: Decision
title: "Lines copied from an erased session are left out, and counted"
date: 2026-12-25
state: answered
chose: benjamin
asked: dialog
options:
  - "Leave them out and say how many"
  - "Keep them, marked as copied"
  - "Leave them out and name the sessions"
recommended: "Leave them out and say how many"
answer: "Leave them out and say how many"
decides: goals/agent-threads#6
reversal: "Show the copied lines again at the next rebuild; their bytes were never removed."
---

# Lines copied from an erased session are left out, and counted

**Question.** A session that continues or forks another one starts with a copy of its lines. When a session is erased,
what happens to its lines in a session that was not erased?

**Answer.** I chose; the agent recommended the same. They are left out of search and of the other tables at the next
rebuild, and the command says how many there were. The other session stays, without those lines.

**Rationale.** Words that I erased must not turn up in search under another session. The count tells me that copies
exist without listing sessions.

**What follows.** The copied words stay in the stored files until the session that holds the copy is erased too, and
the README says so. A summary that repeats the words, or a copy that does not name its source, cannot be found this way.
