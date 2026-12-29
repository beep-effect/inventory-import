# @beep/postgres

Run Effect programs in PostgreSQL transactions from a Node process, with Drizzle's builders and append-only migrations.

## Use

```ts
import { Postgres } from "@beep/postgres/Postgres"
```

`Postgres.layer({ url, ledger, migrations })` opens a pool and applies the missing migrations. `transaction` runs every
query of a program on one connection and gives its result only after the commit. A lost connection, a refused query and
a failed commit are all a `PostgresFailure`, which carries no value that was sent.

Tests get a real cluster from `@beep/postgres/TemporaryPostgres`. `temporaryPostgres` is a pool on a cluster of its own.
`temporaryCluster` lets many tests share one, each on a `fresh` database. The cluster listens on a socket in a
temporary directory and is deleted with its scope.

## Boundaries

- Append a migration step. Never change one that a database may hold: the next start refuses the difference.
- Give each set of tables its own ledger name.
- A transaction is READ COMMITTED. Lock the row that two writers would both change.
- Browser code cannot import this package.

## Verify

Run `bun run check` here to type-check the source and tests. `bun run test:slow` starts a temporary cluster. Put
`TMPDIR=/tmp` before it to keep the data in memory.

## Related docs

- [Entry point](./src/Postgres.service.ts)
- [Table standard](../../../docs/standards/tables.md)
- [Package conventions](../../../docs/standards/new-packages.md)
