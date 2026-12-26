---
type: Research
title: Where to change the application and how to verify each step
description: The dependency rules, migration order, local acceptance tests and boundaries for extending the approach beyond import.
---

# Where to change the application and how to verify each step

The new parts are a local store, an offline entry path, a read feed and a delivery coordinator. The file parser, decision rules, server checks and stored outcomes already exist. Keep one implementation of each business rule. [The brief](../BRIEF.md) orders the work. Everything below describes prospective changes and local tests.

## Changes that must travel together

| Owner | Existing code or rule | Required change |
| --- | --- | --- |
| Workspace and tooling | [ContextLayer](../../../packages/tooling/tool/cli/src/Repo.schema.ts), [generator](../../../packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.schema.ts), [new packages](../../../docs/standards/new-packages.md), [module kinds](../../../packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts) | NET-NEW optional `local` context layer. Today the four layers are contract, domain, host and web. Extend package generation, identity, references, exports, registry and table placement before generating `@inventory/catalog-local`. Keep ordinary contexts valid with no local package. |
| Browser driver | [Boundary checks](../../../packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts), [table rules](../../../docs/standards/tables.md) and [the package decision](../../ideal-architecture/decisions/2026-12-21-local-import-database-boundary.md) | NET-NEW `@beep/pglite` under the drivers family. Own the worker connection, Effect scope, exclusive lock and migration runner. The catalog-local worker owns schema, queries, commands, comparison ingestion and the queue. Use a narrow typed facade for callers. Allow only needed browser-safe engine, Effect adapter, Drizzle Pg and client imports in the exact owners. |
| Negative boundary tests | [Generator tests](../../../packages/tooling/tool/cli/test/CreatePackage.test.ts), [boundary tests](../../../packages/tooling/tool/cli/test/Boundaries.test.ts), [architecture](../../../docs/architecture.md) and [laws](../../../docs/laws.md) | Reject a screen importing SQL, a domain importing local storage, a local package importing the host, D1, Kit or the Node migrator, an undeclared driver subpath and a barrel leaking a raw client. Accept the intended worker graph. Check resolved bundle contents too. Update the standard and its enforcement descriptions with those changes. |
| Local startup | [App runtime](../../../apps/inventory/src/web/Runtime/Inventory.runtime.ts), [session read](../../../packages/access/contract/src/Session/SessionState.read.ts), [static policy](../../../apps/inventory/public/_headers), [Vite](../../../apps/inventory/vite.config.ts) | NET-NEW preparation, grant, navigation fallback and cache manifest. Keep the worker lazy for unprepared profiles. Verify the effective worker policy after building and after offline restart. Preserve strict page policy, isolation headers, hashed assets and ordinary startup. |
| Import and shared review | [Upload](../../../packages/catalog/web/src/Upload/Upload.atoms.ts), [Match](../../../packages/catalog/web/src/Match/MatchControls.atoms.ts), [Live Review](../../../packages/catalog/web/src/Review/LiveReview.atoms.ts) and [model service](../../../apps/inventory/src/server/Models.service.ts) | Add a local staging target and adapter to the existing review inputs. NET-NEW local-to-shared identity binding, mapping dependencies, receipt resolution and comparison refresh. Reuse command and refusal semantics. Test an interrupted switch from local to shared Review. |
| Inventory delivery | [Item](https://github.com/beep-effect/inventory-import/blob/ccbee5715e24b6f9a1b107091f4fd1d8951fe081/packages/catalog/host/src/Item.table.ts), [D1 migrations](../../../apps/inventory/migrations/) and [auth infrastructure](../../../packages/infra/src/internal/stagingAuthStore.ts) | NET-NEW transactional capture, backfill, catalog PostgreSQL schema and migration ledger, relay, reconciliation and Electric proxy. Keep role and replication privileges separate from auth. Exercise in disposable local services. No hosted resources. |

Never use one migration stream for all three stores. D1 changes use the app’s ordered migrations. PostgreSQL owns only the derived comparison tables and relay state. A new PostgreSQL generation can be rebuilt from D1. Browser migrations ship in the worker bundle and preserve private history, files and pending actions. Test from at least the prior schema and with two builds open. Discard only reconstructible comparisons on incompatible replica formats.

## Tests run against the existing importer

[The first report](01-import-today.md) records 84 catalog web Draft tests and 125 catalog domain tests. These additional targeted runs passed. All were local.

| Working directory | Command | Tests |
| --- | --- | --- |
| [Catalog web](../../../packages/catalog/web/package.json) | `bun run test test/Reading/ test/Upload/ test/Match/ test/Review/ItemImport.test.ts test/Review/KeepOrReplaceChoices.test.ts test/Review/ReplacedItems.test.ts` | 180 |
| [Review kit](../../../packages/review/package.json) | `bun run test test/SavedProgress/` | 49 |
| [Catalog host](../../../packages/catalog/host/package.json) | `bun run test:slow test/Uploads.slow.test.ts test/Confirm.slow.test.ts test/DraftStore.slow.test.ts test/TakeBack.slow.test.ts` | 18 |
| [Inventory app](../../../apps/inventory/package.json) | `bun run test:slow test/server/UploadOnTheModel.slow.test.ts test/server/ConfirmReplaceChanged.slow.test.ts test/server/ItemSearch.slow.test.ts test/server/TakeBackBatch.slow.test.ts test/server/Tenancy.slow.test.ts` | 10 |

These 466 existing tests and [43 Effect tests](02-one-writer.md) are separate from the synthetic concurrency comparisons and the [D1 and Electric trials](03-inventory-feed.md). None measures the future end-to-end path.

### A manual match and a missing comparison

An additional isolated check used the [app’s staging helper](../../../packages/catalog/web/test/support/stage.ts) with the public clean CSV and [the domain review function](../../../packages/catalog/domain/src/Review/Review.rules.ts). The original heading matches every required field, so [the upload route](../../../packages/catalog/web/src/Upload/Upload.atoms.ts) skips Match. Changing just `sku` to `Bin X7` left exactly SKU unmatched. A [person’s mapping](../../../packages/catalog/contract/src/Import/values/MappingChoice.value.ts) from column A restored all 25 Ready rows. This gives the offline journey a test that cannot pass by skipping the mapping.

With the original file and only its second item, GZN-1338, supplied as stored, the same check produced 24 Ready and 1 Already there. Supplying SHH-9574 as well, with only the stored unit cost changed to $13.45, produced 23 Ready, 1 Needs a decision and 1 Already there. Cannot import and Left out were zero in both cases. The stored difference was 13.45 against 12.33. The pure function has no coverage input. The offline view must add that information without changing these counts. This passed nine assertions on existing functions. Persistence and the proposed screen wording were outside this check.

## Local acceptance and failure drills

Add the offline case to [the journey command](../../../apps/inventory/cli/src/commands/Journey/Journey.command.ts). Use the real built assets and a prepared profile, disconnect before navigation, count every application request and inspect visible results and persisted rows. An app still open in a warm tab cannot prove offline startup.

| Failure or action | Observable requirement |
| --- | --- |
| No opt-in, missing asset, unsupported worker, storage denial or incomplete upgrade | The normal importer still works online. No offline-ready claim, private rows or partial schema offered. |
| Open [the clean sample](../../../apps/inventory/public/samples/items_clean.csv) and a second copy with only `sku` renamed to `Bin X7` | The original matches automatically. The copy opens Match. Assign column A to SKU, edit row 2 to 3,846, interrupt a second edit and reopen offline. Preserve the mapping, its ordered intent and exactly one pending row edit. No 3,999, duplicate edit or upload. Undo restores 3,845. Reopen and Redo restores 3,846. |
| Only GZN-1338 is available in the partial comparison copy | Show 24 provisional Ready and 1 Already there. SHH-9574 reads “Inventory check pending” with no insert promise or Confirm. After a fresh read containing the $13.45 change, show both costs and the 23, 1 and 1 split measured above. All five counts total 25. |
| Clock reaches either deadline, viewer downgrade, role restored, switch or removal | Exercise the [access matrix](04-offline-and-reconnect.md) in two tabs. Confirmed removal erases one scope. A timeout preserves work. Neither the next member nor a late callback can reopen it. |
| Sign out of A while B’s saved draft belongs to the same account. Block B’s deletion in another tab and restart | Count both organizations’ unsent work and offer to stay. If leaving, lock both immediately, finish cleanup after the block lifts and preserve a different account. Disabling A’s enrollment alone leaves B. |
| Request the same [Shape URL](03-inventory-feed.md#serving-the-shape) as two members with disjoint inventory access in one browser profile. Sign out between requests and leave HTTP caching enabled. | Both requests reach the proxy for authorization. The second member receives none of the first member’s rows or costs. Verify `Cache-Control: private, no-store` on data, empty polls, refetch instructions and errors, and no Shape entries in service worker storage. |
| Two organizations share a SKU, a cost changes during backfill, a relay crashes after commit, a Shape restarts | A’s view never includes B. Old or partial data stays labelled. Re-delivery converges. Take back can remove or restore an item. Refetch preserves private work. |
| Drop one cost update in the local apply while retaining the same item count | Detect unequal canonical contents. Do not advance the verified time. Invalidate the affected comparison generation and rebuild without losing pending work. |
| Lose the replies to begin, piece, finish, mapping, edit and Confirm in separate runs | At most one shared draft for that attempt, one recorded edit, one authoritative result for a real press. No accidental retry of an undone action. Confirm never runs merely because connectivity returns. |
| Transfer ownership during begin, then deliver a delayed second begin after finish | The same attempt resolves to the same accepted draft. Ignore the former owner’s late response. No duplicate shared draft. Reclaim abandoned partial storage separately. |
| Undo before the first send arrives, or after it was accepted but its reply was lost | In the first schedule a missing receipt is inconclusive. A terminal cancellation must preclude late acceptance. In the second, use the accepted server step and its ordinary Undo. An unresolved outcome blocks Confirm. |
| A colleague rematches a column, edits a group, changes a cost or confirms first | Reconcile or explain the conflict. Recheck edited and original SKUs. Name excluded work, show current totals and read the stored result. A stale plan cannot silently replace current inventory. |
| A large XLSX, a multi-sheet choice, a malformed row or a nearly full disk | Respect [reader limits](../../../packages/catalog/domain/src/Reading/Spreadsheet.rules.ts). Bound peak memory and staged chunks. Preserve sheet choice, progress, cancellation and recoverable failures. Test dirty data with [the messy sample](../../../apps/inventory/public/samples/items_messy.csv). |

For each supported browser record build and profile, catalog and file sizes, cold start time, peak memory, durable edit latency, disk growth, replay time and the maximum observed source lag. Measure on representative devices before setting a supported envelope. Keep telemetry to sizes, ages, outcomes and error codes. Keep customer data and credentials out of logs.

## Beyond the importer

The next candidate is [Items](../../../packages/catalog/web/src/Items/Items.atoms.ts) read-only, after proving the comparison copy covers each displayed field, row permission and search behavior. The importer deliberately omits aisle label and audit data. Expand only after those fields have a retention decision. [Item editing](../../../packages/catalog/web/src/Items/ItemEditor.atoms.ts) needs a separate command and conflict policy against [the item aggregate](../../../packages/catalog/domain/src/Item/Item.aggregate.ts). [Activity](../../../apps/inventory/src/web/Activity/ActivityPage.atoms.ts), People and account administration have different sensitivity and freshness requirements. Keep them online.

Reuse browser ownership, migrations, access checks, observability and replay mechanics. Each feature owns what it stores and which operations may wait. A working import would establish no permission to replicate every table, move write authority or deploy the application.
