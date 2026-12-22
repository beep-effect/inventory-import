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

## Boundaries

Only the [catalog worker](../../catalog/local/src/Database.main.ts) opens this service in application code.
Use a separate location for each authorized membership. The Web Lock covers opening, migrations, writes and close.
Bundle append-only migration steps from trusted source code. The driver supplies neither schema nor user data.

## Verify

Run `bun run test` here for the competing writer, duplicate key, upgrade rollback, corrected migration and
stale writer cases. The disk test uses a temporary directory. Browser storage and policy need a built app check.

## Related docs

- [Browser database imports](../../../docs/standards/tables.md#tb-4-drizzle-stays-out-of-contract-domain-kernel-and-web)
- [Why one writer matters](../../../explorations/local-first-import/research/02-one-writer.md)
