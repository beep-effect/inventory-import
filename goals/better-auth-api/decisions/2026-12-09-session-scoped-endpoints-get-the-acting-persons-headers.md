---
type: Decision
title: "A session-scoped Better Auth endpoint is called with the acting person's headers, after our policy allows"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "The acting person's headers, after our policy allows"
  - "Server-only endpoints, keep our own write where none exists"
  - "A service session for the server"
recommended: "The acting person's headers, after our policy allows"
answer: "The acting person's headers, after our policy allows"
decides: goals/better-auth-api#4
---

# Session-scoped endpoints get the acting person's headers

**Question.** `updateMemberRole`, `updateTeam`, `addTeamMember`, `removeTeamMember`, `createOrgRole` and
`updateUser` need a session and run Better Auth's own role check. Whose headers do they get (open question 2 of the
[SPEC](../SPEC.md))?

**Answer.** I chose "The acting person's headers, after our policy allows"; the agent recommended the same.

**Rationale.** The access domain's policy decides first; Better Auth's check then runs on the same person, so both
must pass and Better Auth can never widen access. Rejected: server-only endpoints, which would leave most team and
role writes hand-written; a service session, which would make Better Auth's check pass for everyone and record the
wrong actor.

**Reverse.** A new decision naming another caller for those endpoints.
