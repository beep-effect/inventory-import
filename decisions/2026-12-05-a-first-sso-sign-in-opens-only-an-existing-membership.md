---
type: Decision
title: "A first SSO sign-in opens only an existing membership"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Existing members only"
  - "Accept a pending invitation"
  - "Viewer for the verified domain"
recommended: "Existing members only"
answer: "Existing members only"
decides: goals/better-auth-plugins#13
---

# A first SSO sign-in opens only an existing membership

**Question.** When someone signs in through their organization's identity provider for the first time, does a pending invitation count as an approved membership?

**Answer.** I chose Existing members only. The agent recommended the same.

**Rationale.** People adds the person first. A first SSO sign-in then opens that organization and never writes a role, so Better Auth's default `member` role, which this app does not keep, is never stored. A person with no membership there, invited or not, gets no member and no session in that organization.

**Reversal.** A later decision can let a first SSO sign-in accept a pending invitation with that invitation's role.
