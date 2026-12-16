---
type: Decision
title: "An organization page for its name and SSO"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: explorations/auth-screens
options:
  - "Name and SSO page"
  - "Name only"
  - "No page"
recommended: "Name and SSO page"
answer: "Name and SSO page"
---

**Decision:** renaming an organization is open ([decision](../explorations/alchemy-domain/decisions/2026-12-15-an-organizations-name-stays-better-auths.md)) and has no screen. SSO setup was left an open question when SSO was built ([decision](../goals/better-auth-plugins/decisions/2026-12-12-step-13-walks-work-account-sign-in.md)). Does an organization get a page?

**Answer:** I chose "Name and SSO page"; the agent recommended the same.

- An organization page where admins rename it and others read the name.
- On stages that serve SSO, admins add a connection and prove its domain: copy the DNS record, then press Verify.

**Why:**
- Both are an admin's tasks with no screen today, and SSO's domain proof needs a person.
- Rejected, the name only: SSO setup stays on the API, which no admin can use.
- Rejected, no page: rename stays unreachable.

**Reverse:** a new decision.
