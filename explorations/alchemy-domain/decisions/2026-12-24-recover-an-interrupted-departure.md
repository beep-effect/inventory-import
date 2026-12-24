---
type: Decision
title: "Recover an interrupted departure under a new claim"
date: 2026-12-24
state: answered
chose: orchestrator
asked: delegated
decides: goals/alchemy-domain-uptake#6
options:
  - "Use a renewable claim and settle interrupted writes"
  - "Require manual repair of interrupted departures"
recommended: "Use a renewable claim and settle interrupted writes"
answer: "Use a renewable claim and settle interrupted writes"
governs:
  - packages/access/host/src/OrganizationRecords.adapter.ts
  - apps/model/src/Departure.host.ts
---

## How does a retry recover the right to finish?

D1 gives each run a fresh token and a ten-minute lease. Renew at page boundaries.
A retry can replace an expired holder. Every checkpoint, repository pin, release and
final sweep checks the token and the D1 deadline. After the list has been filled,
resume from its remaining addresses.

Bound an admitted operation to five minutes. Count a lost single-write ticket as
abandoned after an hour on D1's clock. A failed ticket release cannot change a stored
answer. A decision across instances can leave a durable plan behind. Age alone can
never establish its outcome. Settle its primary before its participants and verify
ownership before erasing any address.
