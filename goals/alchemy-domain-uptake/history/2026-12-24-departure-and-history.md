---
type: History
title: Organization removal and private import history
description: What the operator can remove, how a retry recovers and which new import results staging will record.
---

# Organization removal and private import history

These are source notes and test cases awaiting hosted CI. No deployment, live deletion or hosted Git write took place.

## Organization removal

For ops-01 and ops-02 the [operator command](../../../apps/inventory/cli/src/commands/Admin/Admin.command.ts)
requires the organization ID and exact slug. The [coordinator](../../../apps/model/src/Departure.host.ts)
checks that all four ownership views have applied their history before closing writes. Each view has
an explicit key for each address. The host must insert the address in D1 before accepting the delivery.
The [history cases](../../../apps/model/test/OrganizationRecords.slow.test.ts) interrupt that insert, retry it,
check a committed command independently and inspect the separate keys of 257 rows.

The [recovery decision](../../../explorations/alchemy-domain/decisions/2026-12-24-recover-an-interrupted-departure.md)
gives a retry a fresh claim after ten minutes without renewal. A writer has five minutes per operation.
An hour after admission a lost ticket stops blocking the claim. A durable decision can still be pending.
The host records all its reads before sending it and [probes them](../../../apps/model/src/DepartureSettlement.host.ts)
in order before erasing anything. An import of zero events at expected version −1 must return a version
mismatch. An uncertain result stops removal. A tentative read alone never establishes ownership.

Alchemy selects the least whole `aggregate/id` string as the primary. D1 uses binary order for these
printable ASCII streams. The host refuses other streams. Both [erase passes](../../../apps/model/src/EraseRecords.host.ts)
use that order with distinct rewrite IDs. Each request probes up to eight reads and rewrites up to eight
addresses. D1 retains the acknowledged IDs and pass number so a late delivery cannot reopen an erased row.

- [Order](../../../apps/model/test/DepartureOrder.test.ts) compares the nine decision kits with the host's order.
  [Settlement](../../../apps/model/test/DepartureSettlement.slow.test.ts) uses the two-phase finisher with
  simulated held plans and memory stores. It checks Member before Member and Group before Import.
- [Claims](../../../packages/access/host/test/OrganizationRecords.slow.test.ts) exercise expired and live
  tickets and a stale holder. [Departure](../../../apps/model/test/Departure.slow.test.ts) compares two populated
  organizations sharing an account across an interrupted Git purge and a paged retry.
- [D1](../../../packages/access/host/test/AccessDeparture.slow.test.ts) and the
  [PostgreSQL trial](../../../apps/inventory/test/server/TrialDeparture.slow.test.ts) cover scoped cleanup.
  Sign-in accounts and their operator history remain. The organization's own activity and identifiable
  keys go. A fresh [demo sign-in](../../../docs/auth.md) can open the account without refounding the workspace.

## Private import history

For ops-10 Benjamin chose [staging first](../../../explorations/alchemy-domain/decisions/2026-12-24-start-import-history-on-staging.md)
and [new completions only](../../../explorations/alchemy-domain/decisions/2026-12-24-record-new-import-completions-only.md).
The [confirmation](../../../packages/catalog/domain/test/CreateItems.test.ts) and
[take-back](../../../packages/catalog/domain/test/TakeBackItems.test.ts) cases distinguish a new completion
from replay of an old result. Each attempt releases its ticket before waiting to retry.
The [Git Worker test](../../../packages/infra/test/GitWorker.test.ts) covers redelivery and another organization's
read by hash. The [purge case](../../../packages/infra/test/CataloguePurge.test.ts) fails a blob deletion after
the name is free and retries by saved repository ID.

The [operations guide](../../../docs/operations.md) gives the staging readback steps. Production needs a
separate review. The real Workers' crash timing, large-import costs and staging readback remain unverified.
