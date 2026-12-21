---
type: Research
title: Why both kinds of write go through one Effect client
description: The requested libraries, exact trial versions, rollback counterexample and two browser tests of reopening a PGlite database.
---

# Why both kinds of write go through one Effect client

An offline edit must survive with the instruction to send it. A failed edit must leave neither. In five isolated runs, a second transaction manager on the same PGlite instance broke that rule. A single Effect client passed the same check. This is the evidence behind [Benjamin’s choice of ShapeStream](../decisions/2026-12-21-local-writers.md).

## Which parts fit

| Source checked on 2026-12-21 | Application responsibility |
| --- | --- |
| [Alchemy Domain, Offline and local first](https://alchemy.run/domain/local-first/) and the [existing client design](../../alchemy-domain/research/concepts/local-first.md) | Persist what the operator asked for with a stable identity. Replay in order, apply typed refusals and reconcile with the accepted read. The application still owns the local copy, replay and recovery. The [workspace](../../../package.json) pins a patched `2.0.0-beta.88-6f7c0aa`. Check each call against that pin. |
| [PGlite](https://pglite.dev/docs), [filesystems](https://pglite.dev/docs/filesystems) and [multi-tab worker](https://pglite.dev/docs/multi-tab-worker) | Start a single connection in a worker. Use `idb://` and keep `relaxedDurability: false`. Its IndexedDB filesystem loads files into memory and flushes changed files. Measure cost on the largest catalog and workbook. The built-in worker elects an owner for SQL. The application also needs one owner for commands, subscriptions and access checks. |
| [Electric index](https://electric.ax/llms.txt), [TypeScript client](https://electric.ax/docs/sync/api/clients/typescript) and [writes](https://electric.ax/docs/sync/guides/writes) | Subscribe to filtered inventory changes. Process incoming rows using the same client as the draft. Send operator actions through the application. [The live trial](03-inventory-feed.md) tested PostgreSQL, Electric and resumption. |
| [Drizzle connection guide](https://orm.drizzle.team/docs/connect-pglite) and [new-project guide](https://orm.drizzle.team/docs/get-started/pglite-new#get-started-with-drizzle-and-pglite) | The examples show a native client and PostgreSQL tables. The installed `drizzle-orm@1.0.0-rc.6` also exports `drizzle-orm/effect-pglite`. Its `makeWithDefaults` consumes the Effect service. Use that adapter for queries and transactions. Keep Kit and its filesystem-based migration reader out of the browser. |
| [Effect PgliteClient](https://github.com/Effect-TS/effect/blob/b1bedb1a4bf8b9fc31349355517e79d15e6f72ed/packages/sql/pglite/src/PgliteClient.ts) and [PgliteMigrator](https://github.com/Effect-TS/effect/blob/b1bedb1a4bf8b9fc31349355517e79d15e6f72ed/packages/sql/pglite/src/PgliteMigrator.ts) | Read the [requested checkout](../CAPTURE.md) at `b1bedb1a4b`. A supplied `liveClient` stays caller-owned. One permit serializes a given Effect client’s operations. Create its layer once in the owner’s scope. Run bundled `fromRecord` migrations before admitting work. Close the engine when the scope ends. |

The isolated dependency set used Effect and `@effect/sql-pglite` 4.2.1, the workspace Drizzle version, `@electric-sql/client` 1.5.28 and `@electric-sql/pglite` 0.5.17. Effect’s driver declares `^0.5.17`. The optional `@electric-sql/pglite-sync` 0.6.18 comparison used its exact 0.5.17 peer. Plugin 0.7.4 asks for 0.6.3, outside the Effect driver’s range. Do not force two engines into the graph. The selected path has no plugin dependency. These are experiment versions. Recheck ranges and a single installed engine before changing the catalog.

## Reproduce the lost edit boundary

Outside the app, create tables `draft`, `pending` and `cache` with a text primary key and a value. Open PGlite, provide `PgliteClient.layer({ liveClient })` and obtain Drizzle with `makeWithDefaults({ jit: false })`. Verify the adapter’s underlying PGlite is that instance. The driver’s upstream package suite passed 43 tests in seven files.

1. Run a bundled schema migration. Commit a draft and a pending instruction together. In a new transaction change the draft, then provoke a duplicate pending key. Close and reopen a disk-backed engine. The migration runs only once and the first pair remains.
2. On a fresh in-memory instance insert a draft inside a Drizzle transaction. Pause before inserting the pending instruction. Release a second writer that inserts one comparison. Force the draft transaction to fail. Inspect all three tables after both operations settle.
3. Compare a direct PGlite transaction, a real sync plugin consuming a synthetic snapshot and a real `ShapeStream` consuming that same snapshot. For the last case signal that the callback has attempted entry, abort the draft, then await the callback. Waiting for the second transaction to finish inside the first would deadlock.

| Case | Result on each of five runs |
| --- | --- |
| Migration, duplicate rollback and reopen | Passed. The original pair survived. |
| Plugin snapshot alone | Passed. One comparison arrived. A pending instruction stayed intact. |
| Native PGlite transaction between the Effect statements | Failed. The draft survived the reported rollback. |
| Plugin snapshot between the Effect statements | Failed. The comparison and failed draft survived, with no pending instruction. |
| ShapeStream callback using the same Drizzle and Effect client | Passed. The callback entered after the draft aborted. Only the comparison survived. |

Each run had **three passes and two failures**. The synthetic response carried one insert and an `up-to-date` control. The negative cases cover this specific interleaving and these versions. They establish why a shared engine alone is insufficient. Keep the failing schedule as a regression test for the selected path. Never give another writer a raw connection, another Effect client or a separate migration lane while serving requests.

## What the browsers proved

An isolated Vite 8.4.5 production build used ES workers, matching the [app’s worker format](../../../apps/inventory/vite.config.ts). Playwright fulfilled requests from local files with the [static headers](../../../apps/inventory/public/_headers). The fixture contained the engine, Drizzle, Effect, two tiny tables and the ShapeStream export. It had no application session, service worker or live data.

| Check | Chromium 159.0.8154.112 | Playwright WebKit 27.2 |
| --- | --- | --- |
| Existing policy blocks WebAssembly startup | Observed twice | Observed |
| Add `'wasm-unsafe-eval'` only to the database worker response. Save the pair, reject the duplicate, close and read in a second page | Passed twice | Passed |
| Two tabs with an exclusive Web Lock in a worker and a BroadcastChannel. Close the owner mid-transaction and reopen in the waiting worker | Passed twice | Passed twice |
| Bundled Effect migration, failed upgrade, corrected upgrade and a final reopen | Passed | Passed |

For the two-tab case, the second tab asked the first to save 3,846. The owner acknowledged only after committing the value and `press-1`. It then wrote 3,999 inside another transaction and paused before committing. Closing its tab transferred the lock. The next owner found exactly one draft and one pending action, both at 3,846. This test covers tab loss during an open transaction. It does not establish crash safety during an IndexedDB flush, on power loss or during a browser upgrade.

A separate strict TypeScript worker used `PgliteMigrator.fromRecord`. Version 1 created the draft and queue and saved 3,846. A deliberately broken version 2 added a column then violated the existing action’s primary key. After rollback the new column was absent and both records remained. A corrected version 2 added `delivery = unsent`. The next reopen applied zero migrations. The build and isolated type check passed. Concurrent upgrades and real legacy imports still need tests.

WebKit first lacked runtime libraries. Temporary user-space libraries allowed it to run. The test router also had to pass browser-local Blob reads through instead of treating them as HTTP files. These were harness changes. Playwright WebKit is distinct from testing Safari on an operator’s device.

The first fixture emitted approximately 9.12 MB of engine Wasm, 6.24 MB of data, 0.30 MB of initialization Wasm and 1.00 MB of worker JavaScript before compression. Vite warned about a Node module externalization and direct `eval` in the dependency. Neither browser needed general JavaScript evaluation permission. Inspect the actual worker bundle, response headers and chunk policy. Keep this cost off the online-only startup path. A second CSP header cannot relax a stricter one. Check the effective policy on the hashed worker response and its cached copy.

A fresh offline navigation, quota exhaustion, concurrent migrations, session changes across tabs and integration with the application’s full production build remain acceptance work. No dependency, application header or deployment changed in this trial.
