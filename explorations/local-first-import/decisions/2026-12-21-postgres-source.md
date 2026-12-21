---
type: Decision
title: "Publish a rebuildable PostgreSQL copy of inventory for Review"
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Add a rebuildable PostgreSQL copy of the inventory fields Review needs. Electric reads it, and Alchemy with D1 keeps handling writes. This isolates the first rollout but adds sync lag to manage."
  - "Move the catalog’s server storage to PostgreSQL first and keep Alchemy commands. This avoids a permanent second copy, but requires migration and parity checks for existing reads, writes and recovery."
  - "Plan an application-wide PostgreSQL migration before offline import. This unifies server storage but puts access, activity and other features on the critical path."
recommended: "Add a rebuildable PostgreSQL copy of the inventory fields Review needs. Electric reads it, and Alchemy with D1 keeps handling writes. This isolates the first rollout but adds sync lag to manage."
answer: "Add a rebuildable PostgreSQL copy of the inventory fields Review needs. Electric reads it, and Alchemy with D1 keeps handling writes. This isolates the first rollout but adds sync lag to manage."
---

# Publish a rebuildable PostgreSQL copy of inventory for Review

## Question

Electric needs PostgreSQL logical replication. Inventory currently uses Alchemy Domain and Cloudflare D1. The existing PostgreSQL setup is for authentication. How should we introduce PostgreSQL for inventory?

## Answer

Benjamin chose a rebuildable PostgreSQL copy of the fields Review compares. Electric supplies that copy to the browser. The existing Alchemy Domain commands and D1 stores keep their write responsibilities. The agent recommended the same.

## Rationale

[Electric Postgres Sync](https://electric.ax/sync/postgres-sync.md) consumes PostgreSQL logical replication. The [inventory stack](../../../packages/infra/src/Inventory.stack.ts) declares D1 for inventory. Its [PostgreSQL auth integration](../../../packages/infra/src/internal/stagingAuthStore.ts) has a separate purpose and does not own inventory.

A catalog storage migration requires compatibility for existing imports, current projections, older reads and recovery. Migrating the application first adds unrelated features. The narrower copy makes synchronization lag observable and lets us rebuild it without touching confirmed items. The [online check](../../../decisions/2026-12-21-offline-import-scope.md) still uses the authoritative application.

## Reverse

A later storage decision must prove parity, backfill and recovery before transferring write authority. To suspend this rollout, stop new subscriptions, keep unsent drafts recoverable and retain the existing online import path.
