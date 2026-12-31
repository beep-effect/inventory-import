# @beep/pglite

Open one durable PostgreSQL database inside a browser worker.

## Use

```ts
import type * as Effect from "effect/Effect"
import { Database, type DatabaseFailure } from "@beep/pglite/Database"

const open = (beforeOpen: Effect.Effect<void, DatabaseFailure>) =>
  Database.layer({ dataDir: "idb://example", migrations: [["create table example (id uuid primary key)"]], beforeOpen })
```

Supply a permission check that runs after the worker acquires its lock and before it opens the database.
Provide the layer to the worker for its lifetime. Each call to `transaction` on the acquired service runs
the supplied Drizzle statements on a single Effect SQL connection. The caller hears about success after commit.

## Why it did not open

`DatabaseFailure` names the cause in `during`. The data and the list of versions stay as they were for each one.

| `during` | What was found |
| --- | --- |
| `Open` | The lock or the permission was refused, or PGlite could not start on the files |
| `Newer` | Every migration this build knows is applied, and later ones too. Retrying does not help: a newer build opens it |
| `Upgrade` | A migration failed and was rolled back, the list of versions has a hole or could not be read, or the service could not be made |
| `Transaction` | The database is open, and a statement or a commit failed |
| `ReadOnly` | A change was tried while the database was open for reading only. Open it for writing and try again |

The versions are read before any migration runs.

`because` says what the browser answered when it refused to store the files: `Full` when it had no room left, `Refused`
for every other reason. The browser's own estimate of free space is not asked, because it can be wrong by gigabytes.

## A save the browser refused

PGlite runs a statement in memory and copies the changed files to IndexedDB afterwards. A refused copy does not undo the
statement. From that refusal on, the driver copies nothing more and every transaction fails with the same reason, so
the last saved state stays the last.

A transaction is copied once, after its commit, and answers only when that copy is stored. A disk that fills then, or a
tab that closes, leaves the save before it whole. A statement outside a transaction is copied by itself.

| Call | What it does |
| --- | --- |
| `access` | `Writing`, `Reading`, or none after a refusal or a discard |
| `discard` | Closes the engine and keeps the Web Lock |
| `open("Writing")` | Opens the last saved state again under the same lock. It is refused while the disk is full |
| `keepReserve` | Stores the `reserve` named to the layer unless it is there: random bytes in a database of their own |
| `giveUpReserve` | Deletes the reserve. A full disk then has room for `open("Writing")` |
| `shortenLog` | Writes the changed tables to their own files once more than 1 MB was logged since the last time. Outside any transaction |
| `open("Reading")` | Opens the last saved state without storing anything, so it needs no room. A change is refused |

When the first opening for writing finds the disk full, the service opens for reading instead.

Call `shortenLog` after a change that may have stored a lot. The opening after a refused save repeats the log, and
rewrites every file the log names. With 10 MB of log a reserve of 8 MB was not enough in Chromium.

Give up the reserve only after `discard`. Do not store it again straight after a rescue, because the next change may need
that room.

## Boundaries

Only the [catalog worker](../../catalog/local/src/Database.main.ts) opens this service in application code.
Use a separate location for each authorized membership. The Web Lock covers opening, migrations, writes and close.
Bundle append-only migration steps from trusted source code. The driver supplies neither schema nor user data.

## Verify

Run `bun run test` here for the competing writer, duplicate key, upgrade rollback, corrected migration and
stale writer cases, and for each cause of a database that did not open. Those tests use temporary directories. The full disk tests use
an IndexedDB in memory with a limit a test sets. Browser storage and policy need a built app check.

## Related docs

- [Browser database imports](../../../docs/standards/tables.md#tb-4-drizzle-stays-out-of-contract-domain-kernel-and-web)
- [Why one writer matters](../../../explorations/local-first-import/research/02-one-writer.md)
