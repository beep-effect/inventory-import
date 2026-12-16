---
type: Decision
title: "CIMD waits for a Worker transport"
date: 2026-12-05
state: superseded
chose: benjamin
asked: dialog
options:
  - "Wait for a Worker transport"
  - "Design and build it next"
  - "Node fetch on integration only"
  - "Move CIMD out of this goal"
recommended: "Wait for a Worker transport"
answer: "Wait for a Worker transport"
decides: goals/better-auth-plugins#16
superseded_by:
  - "decisions/2026-12-14-move-cimd-out-of-better-auth-plugins"
---

# CIMD waits for a Worker transport

**Question.** Better Auth registers a client from its metadata document only through a Node fetch. What happens to CIMD here?

**Answer.** I chose Wait for a Worker transport. The agent recommended the same.

**Rationale.** The device flow ships without CIMD. A client is admitted from a metadata document only once a Worker transport fetches allowed addresses and refuses redirects; a general fetch from the Worker would not meet that.

**Reversal.** A later decision can design that transport, or move CIMD out of the goal.
