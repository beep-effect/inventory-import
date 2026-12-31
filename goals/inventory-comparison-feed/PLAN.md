---
type: Plan
title: Inventory comparison feed plan
description: Nine steps from schemas to a repeated local journey, each with its files, its proof, what it waits on and the traps found in the code.
---

# Inventory comparison feed plan

The [specification](SPEC.md) says what must be true at the end. This page is enough to start any step from a fresh clone. Its facts were read in the code on 2026-12-29 at `f6e0c539ee`. File names marked *new* are proposals.

## Steps

| # | Work | Proof | Status |
| --- | --- | --- | --- |
| 0 | [Write this packet](#step-0-the-packet) | `bun run beep docs check` passes and `bun run beep docs links explorations/local-first-import` lists the goal | done |
| 1 | [Schemas, canonical encoding and digest](#step-1-schemas) | Property tests in the catalog contract package | done |
| 2 | [Service contracts with in-memory twins](#step-2-contracts) | Relay and backfill programs run on the twins | done |
| 3 | [Capture changes in D1](#step-3-capture-in-d1) | Tests through the real item store on a migrated database ([#2539](https://github.com/beep-effect/inventory-import/pull/2539)), and [what it costs](history/2026-12-29-what-the-change-log-costs.md) | done |
| 4 | [PostgreSQL driver, copy and relay](#step-4-postgresql-and-the-relay) | Slow tests with a real PostgreSQL and a real D1 test database | done |
| 5 | [Local services and the Shape proxy](#step-5-local-services-and-the-proxy) | Route tests through the whole app, then one edit seen in the right Shape | done |
| 6 | [The copy in the browser](#step-6-the-copy-in-the-browser) | Browser tests against a fake Shape server | done |
| 7 | [Review reads the copy](#step-7-the-review-screen) | Component tests, then the counts of acceptance 8 on screen | done |
| 8 | [The journey and the close](#step-8-the-journey-and-the-close) | 20 runs back to back and `bun run beep goals done inventory-comparison-feed` | done |

## Order

Steps 0, 1 and 2 run one after another. Steps 3, 4 and 6 can then run at the same time, and the last test of step 4 needs step 3 merged. Step 5 needs 3 and 4. Step 7 needs 6. Step 8 needs 5 and 7. No step waits for a date.

Current blocker: none.

### Who changes which files

Steps 3, 4 and 6 are built by three sessions at once. A file has one owner here. The two others leave it alone, or change it as the last column says.

| Files | Owner | The others |
| --- | --- | --- |
| `apps/inventory/migrations/`, `CatalogDeparture.adapter.ts`, `ItemSearch.slow.test.ts` and every new `ChangeLog*` and outbox or scope-head file in `packages/catalog/host/` | Step 3 | Never |
| `packages/drivers/postgres/`, the PostgreSQL migration folder, `TemporaryPostgres.resource.ts` and every new `ComparisonCopy*`, `Reconciliation*` and `ShapeScope*` file in `packages/catalog/host/` | Step 4 | Never |
| `packages/catalog/local/` | Step 6 | Never |
| `packages/catalog/domain/src/Comparison/` and the shared tests in `packages/catalog/host/test/support/` | None: step 2 settled them | A contract that cannot be met as written goes to the orchestrator first. It lands as its own pull request from `main` before any of the three relies on it |
| Root `package.json` and `bun.lock` | Step 4 | Step 6 adds only `@electric-sql/client`. Whichever merges second merges `main` and runs `bun install` to write the lock again, never by hand |
| `Boundaries.check.ts` and `Boundaries.test.ts` | Step 4 | Step 6 adds its entries to `catalogPolicy` and `enginePackages` and its own test. It leaves `drizzleDrivers` alone |
| `tables.md` | Step 4: TB-2 and TB-4 | Step 3 changes TB-14 and TB-18. Step 6 adds the browser's tables and changes no numbered rule of the others |
| `CatalogTables.test.ts` | Step 3 | Step 4 leaves it alone, because its tables are not `*.table.ts` files. If the count must still change, it merges `main` with step 3 first |
| `packages/catalog/host/package.json` | Step 3 | Step 4 adds the exports and dependencies of its own files, after merging `main` |
| `FallowGroups.data.ts`, `fleet-fallow.yml` and `PrePushWorkflows.data.ts` | None | Every new source file in `packages/catalog/domain/` needs a group there. The three steps should add none. A contract pull request that adds one puts it in `catalog-28` |

## What drifted since the exploration

- The source table is [`itemRow`](../../packages/catalog/host/src/ItemRow.table.ts). The research of 2026-12-21 read `item`, which a later migration dropped.
- The item revision cannot order the feed. An item removed and imported again starts at revision 1, and a Take back restores an earlier revision.
- Four triggers are live today: three for search and `confirmPlanGeneration`. The research counted seven.
- Every hosted part is out of scope since 2026-12-29.

## Step 0: The packet

This SPEC and PLAN, the goal's link in the [brief's map](../../explorations/local-first-import/BRIEF.md#map) and the `next` line of the [exploration](../../explorations/local-first-import/README.md). Markdown only.

## Step 1: Schemas

**Waits on:** nothing. A branch can name `goals/inventory-comparison-feed#1` once this packet is in `main`.

**Change.** Add the values below to the catalog contract, because the Worker, the relay and the browser all read them.

| Schema | Holds |
| --- | --- |
| Source id | 32 lowercase hexadecimal digits, made at random by the D1 that holds the log |
| Generation | The id of one build of the copy |
| Log position | A whole number. 0 is the place before an organization's first change |
| Comparison record | Organization, position, format number and [`ItemFields`](../../packages/catalog/contract/src/Item/values/ItemFields.value.ts) |
| Change | Upsert with the fields or Delete with the SKU, each with organization, position and the previous position of that organization |
| Scope head | Organization, source id and latest position |
| Source cut | A scope head with the item count and digest at that position |
| Coverage marker | Generation and source cut, published beside the rows |
| Coverage | Never, Behind or Verified. The last two hold the last verified marker and its time |

One function turns an organization's items into a versioned digest, `v1:` and 64 hexadecimal digits.

**Files.** `packages/catalog/contract/src/Comparison/` (*new*), new files in [the package's tests](../../packages/catalog/contract/test/ItemFields.arbitrary.test.ts) folder and the package's `package.json`.

**Proof.** Property tests: each schema round-trips. The digest is the same in any row order and changes when any one compared field changes. `1.005` stays `1.005`. A row stored with old, unnormalized tags has one digest whether it is read in its D1 form or its browser form.

**Traps.**

- Take the digest over decoded `ItemFields`, encoded again. Decoding trims, lowercases and removes repeated tags, so a digest of the stored text would differ between D1 and the browser for older rows.
- Leave position, generation and source id out of the digest. `itemRow` holds none of them, so D1 could never reproduce a digest that did.
- Leave out the aisle label, audit fields, origins and revision. `StoredItem.fieldsOf` already strips an item to `ItemFields`.
- The digest hashes the JSON of `ItemFields.FromJson`, in the order the schema declares the fields. The RFC 8785 text of [`@beep/jsonc`](../../packages/foundation/modeling/jsonc/src/JsoncFingerprint.ts) does not serve: it refuses an unpaired Unicode surrogate, which an item's text may hold, so one such item would keep its organization unverified for good.
- A changed field, or a changed order of the fields, changes every digest. Raise the version from `v1:` in the same change. A test pins the digest of one item and fails until then.
- A SQLite trigger can make a random id only as `lower(hex(randomblob(16)))`, so the source id is not a version 4 UUID.
- The stored item key is `<organization id>/<SKU key>`, as [`itemKeyOf`](../../packages/catalog/domain/src/Item/ItemText.schema.ts) writes it. The schemas leave it out because the organization and SKU give it. The adapters of steps 3, 4 and 6 that read an `item` column refuse a row whose key disagrees with its fields.

## Step 2: Contracts

**Waits on:** step 1.

**Change.** Four `Context.Service` contracts, each with an in-memory twin:

- **Change log:** open an organization's log, read after a position, acknowledge, prune, scan the stored items, read the scope head and take a source cut.
- **Comparison copy:** begin, fill and publish a generation, apply a change given its expected predecessor, drop an organization.
- **Reconciliation:** compare the copy with D1 at one cut.
- **Shape scope:** which organization and generation this member may read.

The relay and the backfill are programs over these contracts, so step 4 supplies adapters and no new logic.

**Files.** `packages/catalog/domain/src/Comparison/` (*new*), its rule test in the package's `test/`, and the shared tests in `packages/catalog/host/test/support/`. They are in the host because no package can import a domain package's test files, and the adapters are built in the host.

**Proof.** On the twins: a duplicate changes nothing. A change that a published copy misses stops only its own organization. A build that was never published and misses one is started once more. Changes made during a backfill end equal to the source. A changed source id starts a new generation.

**Traps.**

- The backfill starts capture first, records its start position, scans in organization and item order, then replays everything after the start. A change to a page already scanned must arrive through the replay.
- The D1 of a local drill is replaced on every start, so positions begin at 1 again. Without the source id, a PostgreSQL copy that survived would drop the new changes as duplicates.
- An organization with no items is a valid verified copy with count 0. It has no log until `open` or `backfill` makes one, so `relayAll` does not find it before that. For an organization that does not exist `open` answers None and makes no log, and `backfill` answers `Dropped`.

## Step 3: Capture in D1

**Waits on:** step 2.

**Change.** One custom migration with an outbox table, a scope-head table and insert, update and delete triggers on `itemRow`. A D1 adapter for the change log, with bounded pruning. It passes `changeLogContract` with its own layer.

**Files.** One new folder in `apps/inventory/migrations/`, new table and adapter files in `packages/catalog/host/src/`, [CatalogDeparture.adapter.ts](../../packages/catalog/host/src/CatalogDeparture.adapter.ts) and its slow test, [ItemSearch.slow.test.ts](../../apps/inventory/test/server/ItemSearch.slow.test.ts), `CatalogTables.test.ts` and [tables.md](../../docs/standards/tables.md) TB-14 and TB-18.

**Proof.** On a migrated database through the real [ItemRowStore](../../packages/catalog/host/src/ItemRowStore.adapter.ts): each kind of write gives one entry, in order. An aisle-only edit gives none. A failed batch gives none. An item imported again after removal gets a later position. A departed organization leaves no row in either table. A rebuilt `itemRow` starts a new generation. `bun run db:make-migrations -- --check` passes. Import time and writes per item are recorded before and after.

**Traps.**

- The shared tests write through `InventoryMemory`. Give them a bench of the same service that writes to the migrated database, including the entry that cannot be decoded and the lost one. Its `depart` must remove the organization's own row too.
- `open` makes a scope head only where the organization's row exists, in one statement. A check before the insert would let an organization that leaves in between come back.
- The update trigger needs `WHEN old.fields IS NOT new.fields`. An edit always sets `fields`, so the search trigger's `AFTER UPDATE OF fields` alone would send a change for every aisle-only edit.
- A create is `INSERT … ON CONFLICT DO UPDATE`, so a create over an existing row fires the update trigger.
- Rebuilding the item projection writes every row again. Rows whose text is unchanged must send nothing.
- Make the outbox position `AUTOINCREMENT`. A plain integer key can reuse a number after pruning.
- `DROP TABLE` fires no delete trigger and removes the table's triggers. TB-14 must say that a rebuild of `itemRow` makes the feed triggers again and gives each scope head a new source id.
- Delete the outbox and the scope head after `itemRow` in `inDeletionOrder`. The delete trigger writes to both while the organization's items go.
- Both tables need an `organizationId` column for the departure, and TB-7 wants a named check on every column.
- `ItemSearch.slow.test.ts` asserts exactly four trigger names. Extend the list and leave the four in place.
- SQLite does not promise an order among triggers on one event. The feed triggers must not depend on the search triggers.
- Never edit an applied migration. The latest folder is `20261226225348_old_import_tables_gone`.

## Step 4: PostgreSQL and the relay

**Waits on:** step 2. The test against a real D1 database needs step 3.

**Change.** A PostgreSQL driver package, made with `bun run beep create-package postgres --family drivers --description "<when to use it>"`. Tables for rows, progress and generations, with their own migration folder and ledger. An adapter that applies a change and advances progress in one PostgreSQL transaction. Bounded retry around the relay. The backfill, the rebuild into a new generation and the removal of organizations D1 no longer holds are already in `Relay.rules.ts`, and `Reconciliation.rules.ts` compares the two sides.

**Files.** `packages/drivers/postgres/` (*new*), new adapter files in `packages/catalog/host/src/`, a PostgreSQL migration folder, `TemporaryPostgres.resource.ts` (moves into `packages/drivers/postgres/`), `Boundaries.check.ts` and its test, the root `package.json`, `bun.lock` and `tables.md`.

**Proof.** `comparisonCopyContract` and `comparisonFeedContract` over the PostgreSQL adapters. Slow tests: a crash after the PostgreSQL commit and before the acknowledgment, a duplicate, a gap, an undecodable entry, a cost change during a backfill, two organizations sharing a SKU, an organization removed and a replaced D1. After each, the copy's digest equals D1's.

**Traps.**

- The D1 migration generator reads `packages/*/host/src/**/*.table.ts`. A PostgreSQL table in such a file would enter the D1 migrations. Give it another name and say so in TB-2.
- `drizzleDrivers` in `Boundaries.check.ts` names the drivers that may import Drizzle, today `@beep/d1` and `@beep/better-auth`. The new driver is refused until the law and TB-4 name it.
- The temporary cluster lives in the app's CLI, which a package's tests cannot import, and the app cannot import the shared tests in the host's `test/support/`. Move the cluster to a shared place. Eleven files import it today: nine slow tests (`TrialOrganization`, `TrialMcp`, `TrialGroups`, `TrialDeparture`, `ScimUpgrade`, `ScimPostgres`, `ScimLifecycle`, `OperatorRecovery` and `AuthStoreCopy`), the tests' `trialApp.ts` and the CLI's `PostgresSchema.task.ts`.
- That cluster listens on a socket only and has no logical replication. It serves the relay's tests. Electric needs the server of step 5.
- The shared tests read the items of each build through `CopyRows`. Supply it over the PostgreSQL tables. A published build keeps its items beside a new one, so the generation is part of a row's key.
- An unreadable change, or one that a published copy misses, stops an organization until `backfill` is called for it. Storage that cannot be reached ends the whole pass. Bounded retry around the pass is this step's work.
- `@effect/sql-pg` is not installed. Prove one transaction with the repository's `pg` 8.23.1 before building on it.
- Keep the cost as text. A `numeric(12,2)` column loses the third and fourth decimal. Compare decoded values and never stored bytes.
- An item's text may hold a NUL or an unpaired surrogate. Such an entry is valid, and the copy gives it back unchanged. Keep the JSON of `ItemFields.FromJson` in a `text` column, where both are escapes. `jsonb` refuses both, and a `text` column cannot hold either unescaped. A SKU can hold neither.
- Never touch the authentication database or its migrations.

## Step 5: Local services and the proxy

**Waits on:** steps 3 and 4.

**Change.**

1. An app command that starts PostgreSQL 18 with `wal_level=logical` and Electric, on allocated loopback ports, one Compose project per checkout. Use a role with the least rights, a publication made by hand, `REPLICA IDENTITY FULL`, a secret held by the server and a bounded slot size.
2. A relay command that uses the D1 change log through a Worker route. It never opens the live SQLite file. It lists D1's organizations and calls `backfill` for each one without a scope head, because `relayAll` finds only those that have one. Only an organization with no items needs this: the migration gave a scope head to each one that held items, and storing an item makes one.
3. A same-origin Shape proxy and an authorized read of the D1 scope head.
4. A setting that says whether the feed is offered.

Pinned images, read from the registries on 2026-12-29:

| Image | Digest |
| --- | --- |
| `electricsql/electric` 1.8.1 | `sha256:efb6fa43859d67cb8c73439e0c8bc0f7a3daa467500fb06f2a924bcb2070c139` |
| `postgres` 18.7 | `sha256:6ffe8a1f493d046f17c6ba72238347d9b9c63bf90d1dd385ecee394942eaf8bc` |

**Files.** `apps/inventory/feed/compose.yaml` (*new*, after [the telemetry one](../../apps/inventory/telemetry/compose.yaml)), `apps/inventory/cli/src/commands/Feed/` (*new*), new route files in `apps/inventory/src/server/`, [App.layer.ts](../../apps/inventory/src/server/App.layer.ts), [WorkerApp.layer.ts](../../apps/inventory/src/server/WorkerApp.layer.ts), [Security.rules.ts](../../apps/inventory/src/server/Security.rules.ts), [env.d.ts](../../apps/inventory/src/server/env.d.ts), [offlineAccess.ts](../../packages/access/host/src/internal/offlineAccess.ts), [inventoryOffline.ts](../../packages/infra/src/internal/inventoryOffline.ts) and the generated `docs/commands.md`.

**Proof.** Route tests through the whole app: a foreign organization, extra parameters, a removed member, an expired grant, access lost during a poll, and the final `Cache-Control` header on data, empty poll, refetch and error answers. A site without the feed's setting serves neither the relay route nor the proxy. Then, with the services running, one edit appears in its own organization's Shape and not in the other's.

**Traps.**

- `withSecurityHeaders` replaces whatever header a handler sets. When this was written only `/api/auth/offline-import` got `private, no-store`. Add the Shape path there and test the final response.
- `offlineHandler` demands an `Origin` header and a JSON body, which a same-origin GET does not send. Split the scope resolution out of it. Check a GET by `Sec-Fetch-Site` and the opaque handles.
- The relay route reads across organizations. It needs three gates: the feed's setting, a loopback address and a secret.
- The browser may send only `live`, `handle`, `offset`, `cursor`, `expired_handle` and the cache buster. The server sets table, columns, organization and `replica=full`. Refuse `log` and every `subset__` parameter. Keep the `electric-*` response headers.
- Check access again before a delayed answer is released.
- A quiet Shape can still lag D1, and two Shapes are not ordered against each other. Publish the coverage marker as a row of the same table as the items, and let the browser read the D1 scope head separately.
- Any production build takes the feed's setting `INVENTORY_FEED`, except one of the authentication trial. The drills run on the ordinary build with that setting and `OFFLINE_IMPORT`.

## Step 6: The copy in the browser

**Waits on:** step 2. It is built against a fake Shape server.

**Change.** A third browser migration with tables for rows, checkpoint and coverage. A `ShapeStream` fiber in the one owner worker, started only when the server offers the feed. A versioned reply that gives the comparisons for a draft's SKU keys with the verified time.

**Files.** In `packages/catalog/local/`: [migrations.ts](../../packages/catalog/local/src/internal/migrations.ts), [draftStore.ts](../../packages/catalog/local/src/internal/draftStore.ts), [Database.main.ts](../../packages/catalog/local/src/Database.main.ts), [Draft.schema.ts](../../packages/catalog/local/src/Draft.schema.ts), new files, tests and `package.json`. Also `Boundaries.check.ts` and its test, `tables.md`, the root `package.json` and `bun.lock`.

**Proof.** Browser tests: a failed apply, then a resume. A refetch that keeps an unsent edit. A dropped cost update with an equal count is found. An upgrade from both earlier database versions. A second tab reads through the owner. No request at all when the feed is not offered. Boundary tests refuse the client's import anywhere else.

**Traps.**

- Rows and checkpoint commit together through the owner's one transaction path, with its permission guard before, during and after. Keep network reads outside every transaction.
- An exception in a subscriber does not rewind the Electric client. Abort it, fence the callbacks of that epoch and start again from the committed checkpoint.
- A refetch first replays old values. In the [trial](../../explorations/local-first-import/research/03-inventory-feed.md) 12.33 came back before 13.45. Nothing is verified until the marker, count, digest and D1 cut match.
- `migrations.ts` is a list of steps, and its position is the version. Append the third and change neither of the first two.
- Add `@electric-sql/client` 1.5.28 to `catalogPolicy.privateEntries` and `runtime`, and to `enginePackages` so that no other package can import it. The package's exports are fixed to `./Draft` and `./Workspace`.
- Keep Shape answers out of the service worker's cache. [Its worker](../../apps/inventory/src/web/Offline/Shell.main.ts) serves only the static paths of the build.

## Step 7: The review screen

**Waits on:** step 6.

**Change.** The offline review gets its stored items from the copy. It shows the last verified time, or that inventory has never synced. "Inventory check pending" appears only where the copy is not verified and holds no comparison for the SKU. `Review.rules.ts` stays as it is.

**Files.** [OfflineReview.screen.tsx](../../packages/catalog/web/src/Review/OfflineReview.screen.tsx) and [its test](../../packages/catalog/web/test/Review/OfflineReview.test.ts), [LocalDraft.component.tsx](../../apps/inventory/src/web/Offline/LocalDraft.component.tsx) and [Permission.browser.ts](../../apps/inventory/src/web/Offline/Permission.browser.ts).

**Proof.** Component tests for never synced, verified, lagging and refetching. Then the three readings of acceptance 8, seen on screen.

**Traps.**

- Today the screen passes `storedItems: []` and prints the pending pill on every row. Its test and [OfflineScreens.task.ts](../../apps/inventory/cli/src/commands/Journey/OfflineScreens.task.ts) count those pills. With the feed not offered, the screen must read exactly as it does now.
- A complete copy knows that a SKU is absent. The pending case therefore needs a partial copy, with the relay held after GZN-1338.
- An offline comparison never promises an insert and never replaces a stored item. The [online check](../../decisions/2026-12-21-offline-import-scope.md) still decides.

## Step 8: The journey and the close

**Waits on:** steps 5 and 7.

**Change.** `bun run beep app journey inventory-comparison-feed`, built on the offline launcher. It runs every drill of the SPEC's acceptance. Record the measurements in `history/`, then close the plan in a Markdown-only pull request.

**Files.** New files in `apps/inventory/cli/src/commands/Journey/`, its [Journey.command.ts](../../apps/inventory/cli/src/commands/Journey/Journey.command.ts), [OfflineBrowser.task.ts](../../apps/inventory/cli/src/commands/Journey/OfflineBrowser.task.ts), [OfflineApp.task.ts](../../apps/inventory/cli/src/commands/Journey/OfflineApp.task.ts), [CiPartitions.check.ts](../../packages/tooling/tool/cli/src/commands/Laws/CiPartitions.check.ts), this packet and its `history/`.

**Proof.** At least 20 runs back to back on one unchanged revision. `offline-import-draft` and `import-sample` still pass. `bun run beep goals done inventory-comparison-feed` prints `goals/inventory-comparison-feed: complete`.

**Traps.**

- The traffic monitor counts any request that is neither a static file nor the permission check as unexpected. Count Shape requests for the new journey only, so that `offline-import-draft` still reports one as unexpected.
- A journey that CI does not run must be named in `localOnlyJourneys` with its reason.

## Closing note

All nine steps are done. [The 20 runs](history/2026-12-29-twenty-runs-of-the-feed-journey.md#the-20-runs) passed back to back on
`0302eebbf6`, and [the costs](history/2026-12-29-what-the-feed-costs-an-import.md) are recorded. What step 5 left open has [an
answer for each case](history/2026-12-29-what-step-5-leaves-for-step-8.md#how-each-ended).

What nobody has shown is in the journey's [limits](history/2026-12-29-twenty-runs-of-the-feed-journey.md#limits). One
matters most to the next goals: Electric was never made late on purpose.

## What the design leaves unproved

This list was written before step 1. The runs have since shown publishing by hand, the refetch after a lost slot, the headers
behind the proxy, the relay route, the coverage marker and the scope-head read. The cost of the triggers is measured. The last
line is still true.

- Electric's behaviour here rests on its documentation and [one trial](../../explorations/local-first-import/research/03-inventory-feed.md). Publishing by hand, the refetch after a lost slot and the headers behind a proxy are for step 5 to show.
- The time and write cost of three more triggers on every import is unmeasured.
- The relay route, the coverage marker row and the scope-head read are designs.
- The Electric client's size in the browser, and Firefox and Safari, have not been looked at.
