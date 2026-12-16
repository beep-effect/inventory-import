/**
 * Copy a stage's Better Auth tables from D1 into its empty PostgreSQL store, and read both stores back and compare
 * them: every table's count, its rows' stable identifiers and, but for a transient table, every shared value.
 *
 * **Details**
 *
 * D1 is only read table by table over HTTP with no write lock, so a pre-switch readback is a quiet-window
 * observation rather than an atomic cutover gate; the authoritative gate is `readback --bound` after both Workers
 * bind PostgreSQL and stop writing to D1, paired with a sign-in check. The comparison refuses on any difference and
 * names each table that differs, with counts only. What it prints is ids, counts and digests: never an email, a name,
 * a token, a password hash or a key.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as Digest from "effect/crypto/Digest"

import { CommandFailed } from "../../Cli.errors.ts"
import type { StoredRow } from "./AuthStoreCopy.rules.ts"
import { copyColumns, postgresRow, readbackDifferences, readbackLines, readbackParts } from "./AuthStoreCopy.rules.ts"
import type { PostgresColumn } from "./AuthStoreCopy.schema.ts"
import { AuthStoreTable, TableReadback } from "./AuthStoreCopy.schema.ts"
import { AuthStores } from "./AuthStores.service.ts"

const failed = (message: string) => CommandFailed.make({ message })

/** One table's shared columns and its D1 rows. */
const readD1Table = Effect.fn("auth.store.readD1Table")(function* (table: AuthStoreTable): Effect.fn.Return<
  {
    readonly table: AuthStoreTable
    readonly columns: ReadonlyArray<PostgresColumn>
    readonly rows: ReadonlyArray<StoredRow>
  },
  CommandFailed,
  AuthStores
> {
  const stores = yield* AuthStores
  const postgres = yield* stores.postgresColumns(table)
  const d1 = yield* stores.d1Columns(table)
  const columns = yield* Effect.fromResult(copyColumns({ table, d1, postgres })).pipe(Effect.mapError(failed))
  const rows = yield* stores.d1Rows(table)
  return { table, columns, rows }
})

const utf8 = new TextEncoder()

/**
 * What a store holds of one table: its count, its sorted identifiers and SHA-256 digests of those and of every
 * shared column's normalised value.
 *
 * @category programs
 */
export const readbackOf = Effect.fn("auth.store.readbackOf")(function* (input: {
  readonly table: AuthStoreTable
  readonly columns: ReadonlyArray<PostgresColumn>
  readonly rows: ReadonlyArray<StoredRow>
}): Effect.fn.Return<TableReadback, never, Digest.Digest> {
  const digest = yield* Digest.Digest
  const { ids, content } = readbackParts(input)
  const identities = yield* digest.digestHex(Digest.sha256, utf8.encode(A.join(ids, "\n")))
  const values = yield* digest.digestHex(Digest.sha256, utf8.encode(A.join(content, "\n")))
  return TableReadback.make({ table: input.table, count: input.rows.length, identities, content: values, ids })
})

/**
 * Both stores' readbacks of every table, read table by table in copy order without a D1 write lock.
 *
 * @category programs
 */
export const readBothStores = Effect.gen(function* () {
  const stores = yield* AuthStores
  const tables = yield* Effect.forEach(AuthStoreTable.inCopyOrder, readD1Table, { concurrency: 1 })
  const d1 = yield* Effect.forEach(tables, readbackOf, { concurrency: 1 })
  const postgres = yield* Effect.forEach(
    tables,
    ({ table, columns }) =>
      stores.postgresRows({ table, columns }).pipe(Effect.flatMap((rows) => readbackOf({ table, columns, rows }))),
    { concurrency: 1 }
  )
  return { d1, postgres }
}).pipe(Effect.withSpan("auth.store.readBothStores"))

/**
 * Prints both readbacks and refuses on any difference between them (save differing values in transient tables).
 *
 * @category programs
 */
export const compareStores = Effect.gen(function* () {
  const { d1, postgres } = yield* readBothStores
  yield* Effect.forEach(
    [...readbackLines({ store: "D1", tables: d1 }), ...readbackLines({ store: "PostgreSQL", tables: postgres })],
    (line) => Console.log(line),
    { concurrency: 1, discard: true }
  )
  const differences = readbackDifferences({ d1, postgres })
  if (A.isReadonlyArrayNonEmpty(differences)) {
    yield* Effect.forEach(differences, (line) => Console.error(line), { concurrency: 1, discard: true })
    return yield* failed(
      `PostgreSQL differs from D1 in ${differences.length} of ${d1.length} tables. Keep the stage on D1 and read the lines above.`
    )
  }
  const rows = A.reduce(d1, 0, (total, read) => total + read.count)
  yield* Console.log(
    `Same in both stores: ${d1.length} tables, ${rows} rows, every identifier and every value but the transient ${A.join(AuthStoreTable.transient, ", ")} (observed table by table without a D1 write lock).`
  )
}).pipe(Effect.withSpan("auth.store.compareStores"))

/**
 * Copies every table from D1 into the empty PostgreSQL store in one transaction, then observes both stores back and
 * compares; failures after commit keep PostgreSQL populated and tell the operator to retry `readback`.
 *
 * @category programs
 */
export const copyStore = Effect.gen(function* () {
  const stores = yield* AuthStores
  const tables = yield* Effect.forEach(AuthStoreTable.inCopyOrder, readD1Table, { concurrency: 1 })
  const prepared = yield* Effect.forEach(
    tables,
    ({ table, columns, rows }) =>
      Effect.fromResult(Result.all(A.map(rows, (row) => postgresRow({ table, columns, row })))).pipe(
        Effect.mapBoth({ onFailure: failed, onSuccess: (ready) => ({ table, columns, rows: ready }) })
      ),
    { concurrency: 1 }
  )
  yield* stores.copy(prepared)
  yield* Console.log(
    `Copied ${A.reduce(prepared, 0, (total, { rows }) => total + rows.length)} rows of ${prepared.length} tables from D1 into PostgreSQL in one transaction.`
  )
  yield* compareStores.pipe(
    Effect.mapError((error) =>
      failed(
        `The copy committed to PostgreSQL, but post-copy verification failed (${error.message}). Keep the stage on D1 and retry \`bun run beep app auth store readback\` rather than rerunning \`copy\`.`
      )
    )
  )
}).pipe(Effect.withSpan("auth.store.copyStore"))
