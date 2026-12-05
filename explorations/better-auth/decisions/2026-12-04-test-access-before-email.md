---
type: Decision
title: "Test access on a dedicated Worker address before email delivery"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Test access first"
  - "Keep one combined trial"
recommended: "Test access first"
answer: "Test access first"
decides: goals/auth-provider-foundations#6
superseded_by:
  - "explorations/better-auth/decisions/2026-12-04-allow-metered-access-trial#zero incremental spend for the access trial"
---

# Test access on a dedicated Worker address before email delivery

I chose to run the access trial first on a dedicated `workers.dev` address. The agent recommended the same. Our preview account showed no DNS zones or verified email destinations. The access trial uses synthetic accounts and the private model Worker. It checks that removing Prairie access stops the next read, write and live update while a separate Northline session still works.

The zero incremental spend limit applies to both parts. I will decide on broader adoption after the access results, a real code delivered and redeemed in the controlled inbox, and the teardown evidence. [Hosted trial decision](2026-12-04-free-capacity-hosted-trial.md)
