---
type: Decision
title: "Use the verified Resend domain for the hosted inbox trial"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Use Resend"
  - "Prove Cloudflare Email"
recommended: "Use Resend"
answer: "Use Resend"
supersedes:
  - "explorations/better-auth/decisions/2026-12-03-neon-and-cloudflare-email#sender for the dedicated inbox trial"
decides: goals/auth-provider-foundations#7
---

# Use the verified Resend domain for the hosted inbox trial

Benjamin chose the existing Resend sender and inbox. Alchemy deploys the trial on Cloudflare. The trial must receive the message, redeem the code through the browser, and check expiry, replay and the response to an unknown address. Cloudflare native sending requires its own provider evidence.
