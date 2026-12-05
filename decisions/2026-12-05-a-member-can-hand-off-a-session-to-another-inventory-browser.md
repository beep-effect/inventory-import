---
type: Decision
title: "A member can hand off a session to another Inventory browser"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Another browser on the same Inventory site"
  - "A specific companion app"
recommended: "Another browser on the same Inventory site"
answer: "Another browser on the same Inventory site"
decides: goals/better-auth-plugins#6
---

# A member can hand off a session to another Inventory browser

**Question.** Where should a signed-in member be able to hand off their session using Better Auth's One-Time Token?

**Answer.** I chose another browser on the same Inventory site. The agent recommended the same. A member explicitly starts the handoff in a signed-in browser. A second browser on the same Inventory site can redeem it once.

**Rationale.** The receiving browser continues as the same account, under that account's session and organization permissions. A handoff belongs to the site that issued it. A second redemption, an expired handoff or a revoked session must be refused.

**Reversal.** A later decision can name a companion app and specify what that app may receive.
