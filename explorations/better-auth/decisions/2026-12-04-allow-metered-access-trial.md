---
type: Decision
title: "Use the existing preview subscription for one metered access trial"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep $0 limit"
  - "Use another free account"
  - "Set a trial budget"
recommended: "Keep $0 limit"
answer: "I don't care about budget."
supersedes:
  - "explorations/better-auth/decisions/2026-12-04-free-capacity-hosted-trial#zero incremental spend for the access trial"
  - "explorations/better-auth/decisions/2026-12-04-test-access-before-email#zero incremental spend for the access trial"
decides: goals/auth-provider-foundations#6
---

# Use the existing preview subscription for one metered access trial

Cloudflare's current bill showed the preview account had used its included Durable Object requests and storage writes. I chose to proceed against the recommendation to wait for included capacity. The agent can use the existing preview subscription and free Neon organization for the synthetic access trial and record metered usage. This decision covers one trial, including the repeated apply and the agreed session checks. The separate real-inbox trial and broader adoption decision still follow the [trial order](2026-12-04-test-access-before-email.md).
