---
type: Decision
title: "Account settings are one page with sections"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: explorations/auth-screens
options:
  - "One settings page"
  - "Security page, rest dialogs"
  - "Keep dialogs, restyle"
recommended: "One settings page"
answer: "One settings page"
---

**Decision:** every account setting is one of seven dialogs opened from the avatar menu, which holds 15 items with
theme, language and the test accounts. A dialog cannot be linked to, Back does not reach it, and a person in no
organization has no sidebar to open it from
([report 01](../explorations/auth-screens/research/01-our-auth-surface.md),
[report 02](../explorations/auth-screens/research/02-our-screens-seen.md)). Where do account settings live?

**Answer:** I chose one settings page; the agent recommended the same.

- One page holds the person's account settings in sections (for example profile, security, sessions, apps), and the
  section is in the address.
- Theme, language and sign out stay in the avatar menu.
- The page is reachable without an organization.

**Why:**
- A section can be linked to, Back returns to it, and a refresh keeps it.
- Rejected, a security page with the rest as dialogs: two places to look for one person's settings.
- Rejected, restyling the dialogs: they stay unlinkable and out of reach without an organization.

**Reverse:** a new decision that moves a section back to a dialog.
