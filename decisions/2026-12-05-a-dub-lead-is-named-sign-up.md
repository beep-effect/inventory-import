---
type: Decision
title: "A Dub lead is named Sign Up"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "\"Sign Up\""
  - "No event name yet"
recommended: "\"Sign Up\""
answer: "\"Sign Up\""
decides: goals/better-auth-plugins#19
governs:
  - packages/access/host/src/DubLead.config.ts#DubLead
---

# A Dub lead is named Sign Up

**Question.** After an admitted email sign-up that came from a Dub link, which event name does the lead sent to Dub carry?

**Answer.** I chose "Sign Up". The agent recommended the same.

**Rationale.** It is the name Dub's own Better Auth plugin uses for a sign-up lead. The lead carries only the click id and the new account's id.

**Reversal.** A later decision can rename the event.
