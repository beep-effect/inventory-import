---
type: Decision
title: "D1 mail reaches previews now and production on release"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: explorations/auth-screens
options:
  - "Previews now, prod on release"
  - "Every D1 stage, prod included"
  - "Previews only"
recommended: "Previews now, prod on release"
answer: "Previews now, prod on release"
---

**Decision:** mail is turned on for D1 stages ([decision](2026-12-16-forgot-password-sends-mail-on-d1-stages.md)), and
production is one of them. Which D1 stages does the auth-screens goal turn it on for?

**Answer:** I chose previews now and production on release; the agent recommended the same.

- The goal serves emailed codes on preview stages.
- The production change ships ready and switched off; production's sender and secrets are set up when I release it.

**Why:**
- Previews prove the flow on D1 before production changes.
- Rejected, every D1 stage at once: production would change when the pull request deploys, not when I release it.
- Rejected, previews only: production would wait for another decision with the work already done.

**Reverse:** a new decision; the production switch stays off until released.
