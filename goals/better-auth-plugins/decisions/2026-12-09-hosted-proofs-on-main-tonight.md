---
type: Decision
title: "Hosted proofs on main tonight cover the merged plugins only"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "A: hosted proof on main for merged plugins"
  - "B: A plus Google, Microsoft and Entra app registrations"
  - "C: hold until the gate opens"
recommended: "A: hosted proof on main for merged plugins"
answer: "A: hosted proof on main for merged plugins"
decides: goals/better-auth-plugins#4
---

# Hosted proofs on main tonight cover the merged plugins only

**Question.** Which hosted proofs run on 2026-12-09, while the merge gate is frozen?

**Answer.** Benjamin delegated tonight's decisions to the orchestrator, which chose A. Only `main` can use the
`auth-integration` environment, so the proofs dispatch `.github/workflows/auth-integration.yml` from `main` on the
integration stage. They cover steps 2, 5, 6, 7, 8, 11, 12, 14, 15 and 17, where their code is on `main`. Nothing
touches production, and the proofs stay within the free tiers [read on December 5](../history/2026-12-05-hosted-trial-provider-check.md).

**Not chosen.** B would create Google, Microsoft and Entra app registrations, which are identity-provider accounts
that only Benjamin may set up. C would leave the merged plugins without hosted evidence until the gate reopens.

**Waits for Benjamin.** Steps 9 (Google and Microsoft sign-in, then One Tap) and 13 (SSO) need Google, Microsoft and
Entra credentials and wait for him. Steps 16, 18 and 19 are unmerged, and steps 20 and 21 come later.

The run is recorded in [the provider and widget-stage receipt](../history/2026-12-09-hosted-proof-provider-and-widget-stage.md).
