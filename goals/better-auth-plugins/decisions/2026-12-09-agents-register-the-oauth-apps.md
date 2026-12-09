---
type: Decision
title: "An agent registers the Google, Microsoft and Entra apps for the integration stage"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Agent registers them"
  - "You register them"
  - "Move steps out"
recommended: "Agent registers them"
answer: "Agent registers them"
decides: goals/better-auth-plugins#9
---

# An agent registers the Google, Microsoft and Entra apps for the integration stage

**Question.** Steps 9 (Google and Microsoft sign-in, then One Tap) and 13 (SSO) wait on app registrations that
[tonight's proofs](2026-12-09-hosted-proofs-on-main-tonight.md) left out. Who makes them?

**Answer.** In the dialog, Benjamin chose that an agent signs in to the Google Cloud and Microsoft Entra consoles with
1Password and registers the apps for Google sign-in, Microsoft sign-in and Entra SSO, each bound to the integration
stage's callback. The agent stores their secrets in 1Password, then runs the proofs for steps 9 and 13. If a passkey or
a device approval blocks it, the agent stops and names the screen.

I chose; the agent recommended the same.

**Not chosen.** "You register them" would have left the registrations to Benjamin's own time. "Move steps out" would
have closed steps 9 and 13 without hosted evidence.
