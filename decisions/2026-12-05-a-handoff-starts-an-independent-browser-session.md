---
type: Decision
title: "A handoff starts an independent browser session"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep the second browser signed in"
  - "Sign both browsers out"
recommended: "Keep the second browser signed in"
answer: "Keep the second browser signed in"
decides: goals/better-auth-plugins#6
---

# A handoff starts an independent browser session

After a member redeems a handoff code on a second browser, signing out on the first browser clears all accounts on that browser. The receiving browser keeps its own session for the same account, with the same permissions and the original expiry.

A code still requires a live issuing session at redemption. Removing the member's access applies to both browsers. Starting a handoff and redeeming it are explicit member actions on the same Inventory site. [Handoff destination](2026-12-05-a-member-can-hand-off-a-session-to-another-inventory-browser.md)
