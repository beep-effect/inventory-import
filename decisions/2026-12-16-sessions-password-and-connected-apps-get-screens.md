---
type: Decision
title: "Sessions, change password and connected apps get screens"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: explorations/auth-screens
options:
  - "Sessions, password, apps"
  - "Sessions and password"
  - "Those three plus operators"
  - "Only redo existing screens"
recommended: "Sessions, password, apps"
answer: "Sessions, password, apps"
---

**Decision:** the server serves several capabilities that have no screen. Which get one in the auth-screens goal? API
keys, OAuth clients, billing, invitations and an organization's name are already ruled out or held by earlier
decisions, so they were not offered. The sessions list and change password are served on every stage. The consent page
says "You can revoke it later", and nothing lets a person revoke
([report 01](../explorations/auth-screens/research/01-our-auth-surface.md)).

**Answer:** I chose sessions, change password and connected apps; the agent recommended the same.

- A person sees the sessions of their account, with the device each runs on, and signs one out.
- A signed-in person changes their password.
- A person sees the applications they consented to and revokes a consent, which ends that application's access.
- No stored data changes shape.

**Why:**
- The consent page's promise becomes true.
- Rejected, sessions and password only: the consent page's sentence would have to change.
- Rejected, adding an operators area: founding an organization is already the operator's command line, and the
  operators' other acts are rare.
- Rejected, restyling only: the gaps a person meets would stay.

**Reverse:** a new decision that drops a capability from the goal's scope.
