---
type: Decision
title: "The evidence that counts for QR scanning and preview mail"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: explorations/auth-screens
options:
  - "Accept the documented substitutes"
  - "Keep those acceptance items open"
recommended: "Accept the documented substitutes"
answer: "Accept the documented substitutes"
---

**Decision** — Can the [auth screens goal](../goals/auth-screens/SPEC.md) close without a connected phone
or a preview configured to send mail?

**Answer** — I accepted the documented substitutes for these two checks. Keep both live checks explicitly
unverified.

- [Authenticator evidence](../goals/auth-screens/history/2026-12-17-settings.md) includes ZBar decoding the
  rendered QR image at both sizes and real host tests for replacing and refusing recovery codes.
- [Mail evidence](../goals/auth-screens/history/2026-12-17-mail.md) includes a password reset on migrated
  D1 with a synthetic mailbox and four purpose-specific messages captured before delivery.

**Why** — The tests exercise the provisioning data, recovery rules and reset behavior. They leave a
physical phone scan and a hosted preview inbox reset unverified. The [production mail decision](2026-12-16-d1-mail-reaches-previews-now-and-production-on-release.md)
still applies.

**Reverse** — Require a physical phone and a configured preview in a later acceptance decision.
