---
type: Decision
title: "Dub receives its click id and the user id only"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Click id and user id only"
  - "Dub's default fields"
  - "Move Dub out of this goal"
recommended: "Click id and user id only"
answer: "Click id and user id only"
decides: goals/better-auth-plugins#19
---

# Dub receives its click id and the user id only

**Question.** On a sign-up that arrived through a Dub link, which fields may leave Inventory for Dub?

**Answer.** I chose Click id and user id only. The agent recommended the same.

**Rationale.** Dub receives its own click id and Inventory's opaque user id as a lead event. No name, address or picture leaves. The event fires only for accounts `SIGN_UP` admits.

**Reversal.** A later decision can send more fields, or stop the event.
