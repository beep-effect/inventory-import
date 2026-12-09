---
type: Decision
title: "The quiet notice sends from a new Email Sending subdomain of beep-effect.com"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-loop#3
options:
  - "Add sending subdomain"
  - "Leave it off for now"
recommended: "Add sending subdomain"
answer: "Add sending subdomain"
governs:
  - packages/infra/src/AgentRecord.stack.ts
---

I chose to add a Cloudflare Email Sending subdomain on beep-effect.com for
[the quiet notice](2026-12-03-the-quiet-notice-is-an-email.md). The agent recommended the same. Only the new
subdomain's records are added; none of beep-effect.com's existing records changes. Cloudflare keeps no preview of a
sent notice.

The [agent-record stack](../../../packages/infra/src/AgentRecord.stack.ts) declares the subdomain from the sender's
address and the zone it is configured with. The rollout reads back the zone's records before and after, and a test
notice.

Rejected: leaving the notice off. Capture, send and the loop work without it, but a machine that stops sending would
go unnoticed.
