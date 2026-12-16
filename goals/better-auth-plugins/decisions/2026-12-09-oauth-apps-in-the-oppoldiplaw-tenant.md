---
type: Decision
title: "The Microsoft sign-in app and the Entra SSO apps live in the OppoldIPLaw tenant"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "OppoldIPLaw tenant"
  - "Another tenant"
recommended: "OppoldIPLaw tenant"
answer: "OppoldIPLaw tenant"
decides: goals/better-auth-plugins#13
---

# The Microsoft sign-in app and the Entra SSO apps live in the OppoldIPLaw tenant

**Question.** In which Entra tenant are the integration stage's Microsoft apps registered?

**Answer.** I chose "OppoldIPLaw tenant"; the agent recommended the same. The Microsoft sign-in app, which accepts any
Entra tenant and personal accounts, and the Entra SSO apps are registered in the OppoldIPLaw tenant. Better Auth's
`tenantId` stays `common`, its default. Personal accounts and OppoldIPLaw accounts sign in; another organization's
work account may meet Entra's admin-consent wall, because the app has no verified publisher.

**Not chosen.** "Another tenant" would need a tenant set up for this alone.
