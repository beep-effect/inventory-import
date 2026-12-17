---
type: Decision
title: "A forgotten password is reset by mail on D1 stages too"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: explorations/auth-screens
options:
  - "Say who to ask"
  - "Wait for PostgreSQL stages"
  - "Turn mail on for D1"
recommended: "Say who to ask"
answer: "Turn mail on for D1"
---

**Decision:** production and previews keep Better Auth on D1, where email codes are turned off, so a person who forgot
their password has no way forward on screen. A reset by an admin or an operator is closed by earlier decisions
([report 09](../explorations/auth-screens/research/09-claims-checked.md)). What does the sign-in page do?

**Answer:** I chose to turn mail on for D1 stages; the agent recommended saying on the sign-in page who to ask.

- Emailed codes, and with them the password reset by code, are served on D1 stages as on the PostgreSQL ones.
- This widens the goal beyond screens: the D1 composition, the mail sender's settings and the stages' secrets change.

**Why:**
- A person who forgot their password gets back in by themselves on every stage.
- Rejected, a sentence naming who to ask: it leaves a person locked out until someone answers.
- Rejected, waiting for PostgreSQL: production and previews stay on D1 by decision.

**Reverse:** a new decision; the route can be closed again on D1 by the composition.
