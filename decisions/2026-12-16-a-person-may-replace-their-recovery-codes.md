---
type: Decision
title: "A person may replace their recovery codes"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: explorations/auth-screens
options:
  - "New recovery codes only"
  - "Stay closed"
  - "New codes and turn off"
recommended: "New recovery codes only"
answer: "New recovery codes only"
---

**Decision:** recovery is codes, then an operator ([decision](2026-12-05-a-lost-second-factor-is-recovery-codes-then-an-operator.md)). A person who has used most of their ten codes cannot get new ones, and nobody can turn the authenticator off; both routes are closed on the server. What may a person do?

**Answer:** I chose "New recovery codes only"; the agent recommended the same.

- After a fresh sign-in, a person replaces their recovery codes; the old ones stop working.
- The route that makes new codes is opened; the route that turns the authenticator off stays closed.

**Why:**
- A person running low on codes is not pushed toward an operator.
- Rejected, staying closed: the last codes run out with no step of the person's own.
- Rejected, also turning it off: it weakens the account and the recorded decision does not ask for it.

**Reverse:** a new decision.
