---
type: Research
title: Delivering the comparisons that D1 actually stores
description: A D1 rollback test, an Electric resumption test and a design for the missing relay, authorization and completeness checks.
---

# Delivering the comparisons that D1 actually stores

A colleague raises SHH-9574 from $12.33 to $13.45. A disconnected operator must see when their comparison was made. After reconnecting they need a new comparison from the application before they can import. Three things can be behind independently. D1 may have a change the relay has yet to copy, Electric may have a newer log than the browser, and the local draft may still have edits to deliver.

## The copy starts at the Review read

[DraftStore](../../../packages/catalog/host/src/DraftStore.adapter.ts) calls `imports.items(organizationId)`, then maps [`fieldsOf`](../../../packages/catalog/contract/src/Item/values/StoredItem.value.ts). [The query](../../../packages/catalog/host/src/internal/importReads.ts) reads [`item`](https://github.com/beep-effect/inventory-import/blob/ccbee5715e24b6f9a1b107091f4fd1d8951fe081/packages/catalog/host/src/Item.table.ts), scoped by organization. The inputs to [Review](../../../packages/catalog/domain/src/Review/Review.rules.ts) are [ItemFields](../../../packages/catalog/contract/src/Item/values/ItemFields.value.ts).

| Carry to the comparison copy | Leave with the source |
| --- | --- |
| Stable organization and item identity, canonical SKU lookup, an independent source position and schema generation | Import ID, batch and row origins, creator, last editor, session information, activity and command receipts |
| SKU, name, description, category, unit, exact decimal unit cost, quantity on hand, reorder point, stocking state including discontinuation, lot tracking, tags, first received date, dimensions and vendors | Aisle label, which the importer never compares. A revision used for concurrency belongs to its application contract. It cannot order the feed. |

Preserve the [row decoder’s](https://github.com/beep-effect/inventory-import/blob/ccbee5715e24b6f9a1b107091f4fd1d8951fe081/packages/catalog/host/src/internal/itemRow.ts) compatibility rules for existing tags, flags, optional values and compound fields. Use decimal text through transport and the domain’s own cost parser. `12.3300` and `13.4578` are valid source representations. A two-decimal PostgreSQL column would discard information. Use organization and item ID for updates and deletes. Recompute lookup for an edited SKU using the same rules as Review.

[Confirm](https://github.com/beep-effect/inventory-import/blob/d9b8f44169e73a7d9f116482d8732a7ea4cc652d/packages/catalog/host/src/internal/importConfirm.ts) inserts and replaces. [Take back](https://github.com/beep-effect/inventory-import/blob/d9b8f44169e73a7d9f116482d8732a7ea4cc652d/packages/catalog/host/src/internal/importTakeBack.ts) removes unchanged creations and restores previous copies, including the **earlier revision**. [The row projection](../../../packages/catalog/host/src/ItemRowStore.adapter.ts) can update the compatibility table. Some records predate the model. Replicating only new item events or sorting by item revision misses valid changes. See [Benjamin’s source decision](../decisions/2026-12-21-inventory-projection-feed.md).

## Two independent local trials on 2026-12-21

### D1 in workerd

Start an in-memory Wrangler platform proxy with the [test configuration](../../../packages/drivers/d1/wrangler.d1-test.jsonc), the same [migration procedure](../../../packages/drivers/d1/src/D1.test-layer.ts) and [organization seed](../../../apps/inventory/seeds/organizations.sql) as the app tests. All 50 migration directories applied. The database had seven triggers, matching [ItemSearch](../../../apps/inventory/test/server/ItemSearch.slow.test.ts).

Insert one existing item before starting capture. Add an experimental change table with an auto-incrementing integer key and three `AFTER` triggers on `item`. The reduced payload was organization, ID, operation, decimal text and revision. The update trigger compared old and new cost and revision. The following checks passed on this disposable database.

| Operation | Observation |
| --- | --- |
| Read the pre-existing item, then insert the same ID and SKU in the other organization | The scan found the old row. Capture began at the other organization’s insert, sequence 1. |
| Change the first item, then violate the organization’s unique SKU constraint in the same D1 batch | Both the cost change and the trigger entry rolled back. Only sequence 1 remained. |
| Change cost from 12.3300 to 13.4578, retry the old revision predicate and set cost to itself | Exactly one change, sequence 2 at revision 2. |
| Restore 12.3300 at revision 1 and remove the item | Sequences 3 and 4. The later restore had the smaller revision. Search found only the other organization’s item. |
| Prune the test log and insert again | The next position was 5. |

This used SQL mutations shaped like the application’s writes. It did not run the full Confirm or Take back handlers through a new migration. The [table standard](../../../docs/standards/tables.md) requires named tables, a new migration, a reason for hand-written triggers and tests after table rebuilds. The existing trigger census must be updated deliberately.

### PostgreSQL through Electric into PGlite

A second fixture used PostgreSQL 18.7 with `wal_level=logical`, Electric 1.8.1 (image digest `sha256:efb6fa43859d67cb8c73439e0c8bc0f7a3daa467500fb06f2a924bcb2070c139`), Node 22.23.5 and [the single client](02-one-writer.md). The services shared an isolated network namespace with no published ports. This test used synthetic rows, direct database access and a fixed test filter. It proves protocol behavior. It does not prove application authorization.

1. Put `i1`, SKU SHH-9574, in org A at 12.33 and org B at 44.44 under a composite primary key. Request one Shape with `where: "organization_id = $1"`, parameter 1 set to A and `replica: "full"`. Only A arrived. The insert and `snapshot-end` arrived at `0_0`. A separate `up-to-date` followed at `0_inf`.
2. Close the local database. Update A to 13.45 and B to 55.55. On reopen resume with the stored handle and offset. Force failure after applying A’s new row and before persisting the offset in the same Drizzle transaction. Both the old 12.33 and the old position remained.
3. Reopen again. The same update arrived again and committed once. Resume with an expired test handle. `must-refetch` followed. Clearing just comparison rows and their checkpoint left one private draft and one pending instruction intact.
4. During refetch, the snapshot contained **12.33** again. Its following log entry restored **13.45** at `up-to-date`. Showing the snapshot alone as fresh would have revived the old cost.
5. Delete A’s item upstream. After another reopen the local copy was empty, the draft and pending instruction remained, and B’s 55.55 still existed upstream.

The test passed. The five-column trial table used a two-place numeric cost for these exact example values. A real comparison must also pass the four-place case above. No D1 relay, HTTP proxy, production data or deployed service participated.

## Proposed delivery protocol

1. **Capture before copying.** Supply new D1 tables and triggers for committed changes on the actual read source. Record a scoped after-image or deletion with its old identity. Filter unchanged comparison fields. Handle any key move as removal plus insertion, or enforce immutability. Assign an independent increasing position. Retain each organization’s latest position and each entry’s previous position in that organization. Positions can skip numbers. A missing predecessor signals a gap. The predecessor and retained head are additional design work beyond the trial.
2. **Backfill into a private generation.** Turn capture on first. Record a start position, retain the log and scan D1 in stable organization and ID order. Include rows that never generated events. Replay all changes after the start through a sampled end position, including changes to pages already scanned. Publish only after reconciliation. Concurrent deletes, replacements and retries during the scan must converge. A gap, expired log or source restore forces another generation.
3. **Relay with one advancing cursor per scope.** Use a dedicated catalog PostgreSQL database and restricted roles. In a PostgreSQL transaction, require the expected predecessor, apply a bounded ordered batch and advance the durable position with the rows. Ignore already committed deliveries. A delayed older insert cannot resurrect a deleted row. Acknowledge in D1 after commit. Preserve enough history for recovery, backfill and reconciliation before pruning. Retry transient failures with bounded backoff. Stop that scope on undecodable input or a broken sequence. Never wait on PostgreSQL inside an inventory mutation.
4. **Prove coverage.** Publish a generation marker, expected active count and a versioned content digest with the same scoped Shape as the rows. Derive the digest from the authorized cut, in stable item-key order over canonical comparison values and identities. Compare the relay with D1 at the same cut. Recompute from the persisted browser rows using the same encoding before publishing that cut. Bounded partitions can make this practical. Equal counts can hide a dropped cost update. Only a committed `up-to-date`, matching generation, count and digest, and a matching authorized source position may advance the displayed successful comparison time. Store the last proven cut separately from connection state. A quiet Shape can still lag D1. Handle zero items explicitly. This verification protocol was outside the two trials.
5. **Repair without touching drafts.** On a gap, a new generation, scope change or `must-refetch`, invalidate the affected replica and its continuation together. Keep private work separately. Rebuild behind an incomplete flag. During incremental catch-up avoid exposing partial transactions as a verified cut. Reuse the last fully checked view only if still authorized and clearly dated. Otherwise show comparison pending. Count mismatches, backlogs, blocked positions, refetches and verification age are useful diagnostics. Exclude SKUs, cell values, costs and people from logs.

## Serving the Shape

[Electric’s authorization guide](https://electric.ax/docs/sync/guides/auth) places a proxy before the upstream. Use a same-origin application endpoint and short, cancellable long polls. Authorize each initial, continuation and refetch request with the current member’s read permission. Resolve the organization, permitted rows, table, columns, filter and parameter values on the server. Pass only allowed protocol parameters for the pinned client. Bind continuations to the granted scope and schema. Keep database credentials, upstream authorization and publication configuration server-side. Recheck access before releasing a delayed response. Preserve the [HTTP protocol’s](https://electric.ax/docs/sync/api/http) status, schema, offset, handle and control messages.

Send `Cache-Control: private, no-store` on every Shape response, including empty polls, refetch instructions and errors. Replace upstream caching directives so neither the browser’s HTTP cache nor a shared cache can reuse a previous member’s response. Check the final header after the [API response policy](../../../apps/inventory/src/server/ApiResponse.rules.ts), which currently sets `no-store` on all API responses. Keep Shapes out of the [service worker cache](04-offline-and-reconnect.md). Only the opted-in member’s scoped PGlite database may retain comparison rows for offline use.

The client captures each delivered batch’s handle and offset before awaiting work. Apply schema-checked changes and that checkpoint in a single owner transaction. A subscriber exception alone does not rewind the JavaScript client. Abort and discard the subscription on failure, fence all callbacks from its epoch and resume a new stream from the committed checkpoint. Reject unknown messages and mixed scope. Test invalidation during a long poll, two organizations with the same key, an empty organization, old clients and pause during a backfill. Never use an Electric position as an Alchemy receipt or a Confirm precondition.

[Electric’s PostgreSQL permissions](https://electric.ax/docs/sync/guides/postgres-permissions) include logical replication and publication access. Monitor retained WAL, slot health and lag. Put a bounded local exercise of recovery from a lost slot before any rollout. Keep the existing [Better Auth database](../../../packages/infra/src/internal/stagingAuthStore.ts) isolated. [Deployments remain off](../../check-selection/decisions/2026-12-19-preview-and-deploys-are-off-while-the-app-is-local-only.md).
