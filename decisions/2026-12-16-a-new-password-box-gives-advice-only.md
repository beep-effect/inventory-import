---
type: Decision
title: "A new-password box gives strength advice only"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: explorations/auth-screens
options:
  - "Advice only"
  - "Refuse weak passwords"
  - "No hint"
recommended: "Advice only"
answer: "Advice only"
---

**Decision:** should a new-password box show a strength hint? What counts as weak is a threshold.

**Answer:** I chose "Advice only"; the agent recommended the same.

- A hint under the box says how strong the password looks, in the theme's words and colours.
- It refuses nothing; the length rule and the breached-password check decide.

**Why:**
- The person is helped without a threshold the server does not hold.
- Rejected, refusing weak passwords: needs a threshold and a server rule.
- Rejected, no hint: the person learns only after a refusal.

**Reverse:** a new decision.
