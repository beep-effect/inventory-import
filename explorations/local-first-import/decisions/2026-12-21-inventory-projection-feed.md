---
type: Decision
title: "Backfill from D1 and relay committed item changes through a transactional outbox"
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Backfill from D1 and record changes in the same D1 transaction as each item write. Relay them to PostgreSQL with retries and reconciliation. This covers older items and interrupted deliveries."
  - "Refresh complete D1 snapshots periodically. This leaves the write path alone, but repeats more work and the offline comparison can be further behind."
  - "Build PostgreSQL directly from Alchemy events. This fits the longer-term model, but requires proving that backfill and compatibility writes cover every item Review can see."
recommended: "Backfill from D1 and record changes in the same D1 transaction as each item write. Relay them to PostgreSQL with retries and reconciliation. This covers older items and interrupted deliveries."
answer: "Backfill from D1 and record changes in the same D1 transaction as each item write. Relay them to PostgreSQL with retries and reconciliation. This covers older items and interrupted deliveries."
---

# Backfill from D1 and relay committed item changes through a transactional outbox

## Question

How should the PostgreSQL copy stay current? Review reads D1’s item records today. Confirm, Take back and item edits can all change them, including records that predate Alchemy’s item events.

## Answer

Benjamin chose an initial copy from D1 and an outbox record in the same atomic D1 write as each inventory change. A relay retries delivery to PostgreSQL and checks the copy against D1. The agent recommended the same.

## Rationale

[The review store](../../../packages/catalog/host/src/DraftStore.adapter.ts) reads the organization’s items through [findItems](../../../packages/catalog/host/src/internal/importReads.ts). [Confirm](https://github.com/beep-effect/inventory-import/blob/d9b8f44169e73a7d9f116482d8732a7ea4cc652d/packages/catalog/host/src/internal/importConfirm.ts), [Take back](https://github.com/beep-effect/inventory-import/blob/d9b8f44169e73a7d9f116482d8732a7ea4cc652d/packages/catalog/host/src/internal/importTakeBack.ts) and [item edits](../../../packages/catalog/host/src/ItemRowStore.adapter.ts) can change those records. Some predate the model. Replaying only model events would require separate proof that all those writes are covered. Repeated full scans as the only update mechanism make freshness depend on a schedule.

The [PostgreSQL copy](2026-12-21-postgres-source.md) can lag. Record only actual changes, including removals and restores, under the same predicates as the source write. Use durable ordering, idempotent delivery, a backfill boundary and explicit reconciliation. A crash after PostgreSQL commit and before acknowledgment must be harmless. Never put a remote write in the D1 transaction.

## Reverse

Compare the replacement feed with D1 through edits, duplicate deliveries, interrupted backfill, Take back and old imports before switching readers. Keep the original delivery position until the replacement catches up.
