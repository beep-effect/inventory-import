---
type: Decision
title: "A second full-access Resend key reads the email-code check's mail"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "A second full-access key for the CLI step"
  - "Reuse the operator key"
  - "No read key"
recommended: "A second full-access key for the CLI step"
answer: "A second full-access key for the CLI step"
decides: goals/better-auth-plugins#7
---

# A second full-access Resend key reads the email-code check's mail

**Question.** How does `bun run beep app auth trial-email-code` read back the code mail the integration stage sent?

**Answer.** Benjamin delegated the choice to the orchestrator, which chose "A second full-access key for the CLI
step". Resend refuses reading mail with a sending-only key, and its webhooks do not carry the body, so the check needs
a key with full access. It is its own key, kept in 1Password as
`op://beep-dev-secrets/Inventory auth-integration Resend read/password` and set as the auth-integration environment's
secret `RESEND_READ_API_KEY`. Only the workflow step that runs `trial-email-code` is given it, in that step's `env:`;
it is never bound to the Worker, which keeps its sending key.

**Not chosen.** "Reuse the operator key" would put the operator's own key in a workflow and tie its rotation to the
trial. "No read key" leaves step 7's email-code rows unproved on the hosted stage.
