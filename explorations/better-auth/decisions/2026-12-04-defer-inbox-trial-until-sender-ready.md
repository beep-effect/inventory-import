---
type: Decision
title: "Defer the inbox trial until its sender and recipient are ready"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Defer inbox trial"
  - "Use existing test setup"
recommended: "Defer inbox trial"
answer: "Defer inbox trial"
decides: goals/auth-provider-foundations#7
---

# Defer the inbox trial until its sender and recipient are ready

I chose the recommended option after the preview account returned zero visible DNS zones and zero verified email destinations. Keep the [access results and teardown receipt](../../../goals/auth-provider-foundations/history/2026-12-05-access-trial-receipt.md) in draft PR #1042. The inbox trial can resume when an approved nonproduction sender and controlled inbox are available under the existing zero-incremental-cost decision. Broader adoption awaits that evidence.
