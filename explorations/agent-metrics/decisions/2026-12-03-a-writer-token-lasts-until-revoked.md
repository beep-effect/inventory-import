---
type: Decision
title: "A machine's writer token works until it is revoked; it does not expire"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "On revocation only"
  - "90 days or revocation"
recommended: "On revocation only"
answer: "On revocation only"
---

Question: when should an enrolled machine's writer token, the credential `bun run beep agents send` uses to append session files through the ingest Worker, stop working? [An ingest Worker is the way in](2026-12-03-an-ingest-worker-is-the-way-in.md) says a token is revocable, not whether it expires.

Answer: on revocation only. A machine keeps sending unattended until an admin revokes its token. "I chose; the agent recommended the same."

Rationale: enrolling stays one command, done once, as [me now, team-shaped](2026-12-03-me-now-team-shaped.md) asks, and a send never stops for a credential nobody revoked. A leaked token is closed by revoking it. Rejected: an expiry after 90 days (bounds a forgotten leak, and the machine must re-enroll while its runs wait in the outbox).

Not settled by this: who may revoke a token besides the admin, and whether a revocation is recorded in the record.
