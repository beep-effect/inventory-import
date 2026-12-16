---
type: Decision
title: "Adopt the tested authentication foundation"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Adopt and merge"
  - "Revise before adoption"
  - "Close unmerged"
recommended: "Adopt and merge"
answer: "Adopt and merge"
supersedes:
  - "explorations/better-auth/decisions/2026-12-04-hold-adoption-for-inbox"
decides: goals/auth-provider-foundations#8
---

# Adopt the tested authentication foundation

Benjamin chose **Adopt and merge** after the dedicated inbox received the sign-in code, Dana redeemed it in the browser, and the operator verified cleanup. The recommendation was to merge #1042 when its final hosted checks pass. PostgreSQL can own the trial's Better Auth and directory state alongside Inventory's D1 membership and product records. Future work can build on that foundation. A production migration, provider enrollment and further plugins each need their own scope and decision.

Prairie removal closed the existing session's next read, Confirm and live update while the Northline session continued. Inbox redemption opened Dana’s established Prairie membership. Reuse and expiry were refused. The dedicated resources were removed after each trial. The operator could measure email usage and route timings; Cloudflare reported billing at account level. [Access receipt](../../../goals/auth-provider-foundations/history/2026-12-05-access-trial-receipt.md) · [Inbox receipt and teardown](../../../goals/auth-provider-foundations/history/2026-12-05-inbox-trial-receipt.md)
