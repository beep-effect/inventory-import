---
type: Decision
title: "Hold authentication adoption for the hosted inbox result"
date: 2026-12-04
state: superseded
chose: benjamin
asked: dialog
options:
  - "Hold for inbox"
  - "Adopt access slice"
  - "Close unmerged"
recommended: "Hold for inbox"
answer: "Hold for inbox"
decides: goals/auth-provider-foundations#8
superseded_by:
  - "explorations/better-auth/decisions/2026-12-04-adopt-tested-auth-foundation"
---

# Hold authentication adoption for the hosted inbox result

Benjamin reviewed the [access receipt](../../../goals/auth-provider-foundations/history/2026-12-05-access-trial-receipt.md) and confirmed the [inbox result was unmeasured](2026-12-04-hosted-inbox-unmeasured.md). Keep PR #1042 open as a draft with the hold label and auto-merge disabled. Bring the adoption decision back after an operator receives a real email and redeems it in the browser under the [approved nonproduction trial terms](2026-12-04-defer-inbox-trial-until-sender-ready.md).
