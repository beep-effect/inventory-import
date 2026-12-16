---
type: Decision
title: "Linked Google and Microsoft sign-ins are shown read only"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: explorations/auth-screens
options:
  - "Show them, read only"
  - "Show and allow unlink"
  - "No list"
recommended: "Show them, read only"
answer: "Show them, read only"
---

**Decision:** Google and Microsoft sign-ins link to an account by themselves when its address is verified
([decision](2026-12-05-google-and-microsoft-open-a-verified-account-only.md)); nothing records whether a person may
undo it, and the list route is served on D1 stages only. May a person see them, and unlink one?

**Answer:** I chose to show them, read only; the agent recommended the same.

- The settings page lists the account's linked Google and Microsoft sign-ins on stages that serve the list.
- Nothing unlinks.

**Why:**
- The person sees every way into their account.
- Rejected, unlinking: whether a link may be undone was never decided.
- Rejected, no list: the links stay unseen.

**Reverse:** a new decision.
