---
type: Decision
title: "Neon and Cloudflare Email for the first provider proof"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Neon and Cloudflare Email"
  - "Postgres and Amazon SES"
  - "Prove storage first"
recommended: "Neon and Cloudflare Email"
answer: "Neon and Cloudflare Email"
superseded_by:
  - "explorations/better-auth/decisions/2026-12-04-resend-for-hosted-inbox#sender for the dedicated inbox trial"
---

# Neon and Cloudflare Email for the first provider proof

**Question.** Which providers should the implementation target for the isolated auth-store trial and the first delivered code?

**Answer.** Benjamin chose Neon and Cloudflare Email.

**Rationale.** Use the Alchemy Neon branch and Cloudflare Hyperdrive pattern and native Cloudflare Email Sending on a controlled staging identity. This keeps the mail proof alongside the database proof. SES would add another identity and sender setup. A storage-only trial would leave delivery unproved.

**Reversal.** Revisit the mail transport or database provider if a pinned package, capability, pricing or account entitlement blocks the staged proof.
