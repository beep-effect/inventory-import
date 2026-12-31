---
type: Goal
title: Compare an offline import with a verified copy of the stored inventory
description: A prepared browser holds a checked, organization-scoped copy of the item fields Review compares, kept current from D1, so an offline review can say which rows are already stored.
status: done
from: explorations/local-first-import
carriedFrom: goals/offline-import-draft
---

# Compare an offline import with a verified copy of the stored inventory

Benjamin chose [all three local-first goals, in order](../../explorations/local-first-import/decisions/2026-12-29-all-three-local-first-goals-are-built-in-order.md). This is the first. The [plan](PLAN.md) says what each step changes, in which files, and what proves it. Everything runs locally on synthetic data and nothing is deployed.

## Objective

A member's prepared browser holds a verified copy, limited to one organization, of the inventory fields [Review](../../packages/catalog/domain/src/Review/Review.rules.ts) compares. The copy is kept current from D1 through a rebuildable local PostgreSQL copy and an Electric Shape. An offline CSV review then says which rows are already stored, which need a decision and which checks are still pending, with the time the copy was last verified.

## Non-goals

- No draft upload, sharing or Confirm. Those belong to `offline-import-sharing`, the second goal. No XLSX and no offer of offline import in the app itself. Those belong to `offline-import-readiness`, the third.
- The Items page does not read from the copy. The copy carries no aisle label, audit fields, activity, import origins or command receipts.
- No reuse of the authentication database, no move of inventory writes away from D1 and no hosted resource.

## Constraints

- D1 is the only place inventory is written. No remote write happens inside a D1 transaction, and an import never waits for PostgreSQL.
- D1, the PostgreSQL copy and the browser database each have their own migration stream.
- One browser owner and one transaction path, as [decided](../../explorations/local-first-import/decisions/2026-12-21-local-writers.md). No `pglite-sync`.
- The server fixes the organization, table, columns and filter of every Shape request. Every final answer on that path is `private, no-store`, errors and empty polls included.
- A copy counts as verified only when its generation, item count, canonical digest and the authorized D1 cut all match. Equal counts alone prove nothing.
- A refetch replaces only the copy and its checkpoint. Drafts and unsent edits stay.
- Logs and diagnostics hold counts, positions and ages. They never hold a SKU, a cost, a cell value or a person.
- [Commands only](../../docs/standards/commands-only.md), [schema first](../../docs/standards/schema-first.md), pinned versions and synthetic data.

## Acceptance

`bun run beep app journey inventory-comparison-feed` is the journey step 8 adds. Where an item names a test instead, the plan's step names the package that holds it.

- [x] Two organizations that both store SHH-9574 stay apart, also when one browser profile asks for the same address as a member of each in turn. Proved by the journey and the proxy's route tests.
      In each of the [20 runs](history/2026-12-29-twenty-runs-of-the-feed-journey.md#the-20-runs) one browser asked for one address as a member of each in turn and read only that organization's SHH-9574. The [route tests](../../apps/inventory/test/server/ComparisonFeed.test.ts) refuse another organization's handle.
- [x] Create, edit, replace, restore and delete each reach the copy in the order D1 committed them. An edit of the aisle label alone sends nothing. Proved by the catalog host's tests on a migrated database.
      [The trigger tests](../../packages/catalog/host/test/ChangeLogTriggers.slow.test.ts) record all five in the order of one batch, and nothing for an edit of the aisle alone. The relay's tests end with a copy equal to D1.
- [x] A backfill during which stored costs change ends equal to D1. Proved by the relay's tests.
      [The feed's tests](../../packages/catalog/host/test/support/comparisonFeedContract.ts) change items while they are being copied, on D1 and PostgreSQL. The copy ends equal without a second build.
- [x] A crash after the PostgreSQL commit and before the acknowledgment replays without a second effect. An undecodable change, or one that a published copy misses, stops only its own organization. A replaced D1 starts a new generation. Proved by the relay's tests and repeated by the journey.
      [The feed's tests](../../packages/catalog/host/test/support/comparisonFeedContract.ts) hold each case, and all of them are in the [20 runs](history/2026-12-29-twenty-runs-of-the-feed-journey.md#the-20-runs). The journey interrupts the relay's pass and kills no process. It replaces the log's source by hand in the local D1 file.
- [x] While the feed lags, Review keeps the old verified time and marks a row without a comparison "Inventory check pending". Seen on screen in the journey.
      The journey checked both in each of the [20 runs](history/2026-12-29-twenty-runs-of-the-feed-journey.md#the-20-runs). I read them on the pictures of runs 1 and 20.
- [x] A Shape restart, a lost replication slot and a forced refetch each replace only the copy. An unsent edit made before the refetch is still there after it. Proved by the journey.
      Each is a [drill](history/2026-12-29-twenty-runs-of-the-feed-journey.md#what-the-drills-do) in the [20 runs](history/2026-12-29-twenty-runs-of-the-feed-journey.md#the-20-runs). The restart kept the browser's place. The lost slot and the replaced log each refused it, and the browser read again. The quantity typed before them was still there.
- [x] A copy that missed one cost update, with an equal item count, fails its digest check. The verified time does not advance and the copy is rebuilt. Proved by the browser tests and the journey.
      [A browser test](../../packages/catalog/local/test/InventoryReplica.test.ts) finds a dropped cost update with an equal count by its digest. In the [20 runs](history/2026-12-29-twenty-runs-of-the-feed-journey.md#the-20-runs) the refused copy kept the old verified time until the relay rebuilt it.
- [x] With [the 25-row sample](../../apps/inventory/public/samples/items_clean.csv), D1 holding GZN-1338 as the file has it and SHH-9574 at $13.45, and the relay held after GZN-1338, Review reads 24 provisional Ready and 1 Already there, with SHH-9574 pending. After the relay is released and the copy is verified it reads 23 Ready, 1 Needs a decision and 1 Already there, with $12.33 and $13.45 both shown. As a control, a verified copy without SHH-9574 shows no pending label. Seen on screen in the journey.
      Each of the [20 runs](history/2026-12-29-twenty-runs-of-the-feed-journey.md#the-20-runs) read these counts and costs, and I read them on the pictures of runs 1 and 20. With the relay held, the 23 other Ready rows are pending too.
- [x] A removed member and an expired grant are refused. An answer held in a long poll while access was lost is not released. Proved by the proxy's route tests and the journey.
      The [route tests](../../apps/inventory/test/server/ComparisonFeed.test.ts) answer 403 to a removed member and 401 to an ended session, also for an answer that was waiting. The [20 runs](history/2026-12-29-twenty-runs-of-the-feed-journey.md#the-20-runs) show both in the running app, the removal during a held read. The page's own limit of 24 hours is held by [a browser test](../../apps/inventory/test/web/Offline/Access.test.ts), not by the journey.
- [x] An organization that left is gone from the D1 outbox, its scope head and the PostgreSQL copy. Proved by the departure test and the relay's tests.
      [The departure test](../../packages/catalog/host/test/CatalogDeparture.slow.test.ts) finds nothing of it in any of the catalog's D1 tables, the outbox and the scope heads among them. [The feed's tests](../../packages/catalog/host/test/support/comparisonFeedContract.ts) drop its PostgreSQL copy.
- [x] Import time, D1 writes per changed item, outbox size after pruning and the time of a first sync are recorded before and after in this goal's `history/`.
      They are in [what the feed costs an import](history/2026-12-29-what-the-feed-costs-an-import.md). There was no outbox and no first sync before.
- [x] `bun run beep app journey offline-import-draft` still passes and still counts a Shape request as unexpected. `bun run beep app journey import-sample` still reaches its stored Result.
      Both passed on the revision of the [20 runs](history/2026-12-29-twenty-runs-of-the-feed-journey.md#the-20-runs), just before them. [A test](../../apps/inventory/cli/test/Journey.test.ts) counts a Shape request as unexpected where no feed is offered.
- [x] The crash, race and refetch drills pass at least 20 runs back to back on one unchanged revision. The [run count](../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md) replaces any wait for days.
      The [20 runs](history/2026-12-29-twenty-runs-of-the-feed-journey.md#the-20-runs) passed on `0302eebbf6`, with none failed. The loop waited for free memory twice, for 60 and 31 seconds.

## Decisions

- [All three goals, in order](../../explorations/local-first-import/decisions/2026-12-29-all-three-local-first-goals-are-built-in-order.md) and [the confirmed brief](../../explorations/local-first-import/BRIEF.md).
- [A rebuildable PostgreSQL copy](../../explorations/local-first-import/decisions/2026-12-21-postgres-source.md), [a backfill and a transactional outbox](../../explorations/local-first-import/decisions/2026-12-21-inventory-projection-feed.md) and [triggers with their own delivery sequence](../../explorations/local-first-import/decisions/2026-12-21-change-order.md).
- [The Shape is scoped by the application and only a verified copy is published](../../explorations/local-first-import/decisions/2026-12-21-shape-recovery.md).
- [One transaction path](../../explorations/local-first-import/decisions/2026-12-21-local-writers.md), [one owner worker](../../explorations/local-first-import/decisions/2026-12-21-worker-ownership.md) and [the driver and catalog-local packages](../../explorations/ideal-architecture/decisions/2026-12-21-local-import-database-boundary.md).
- [Which fields the browser keeps](../../decisions/2026-12-21-offline-inventory-comparisons.md) and [five provisional outcomes with gaps marked](../../decisions/2026-12-21-offline-provisional-review.md).
- [The permission window](../../decisions/2026-12-21-offline-permission-window.md), [removal](../../decisions/2026-12-21-offline-membership-removal.md) and [role changes](../../decisions/2026-12-21-offline-role-change.md).
- [No deployments until further notice](../../decisions/2026-12-24-no-deployments-until-further-notice.md).
