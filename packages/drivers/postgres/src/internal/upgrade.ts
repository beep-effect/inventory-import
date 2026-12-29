/**
 * Brings a database to the caller's last migration, once, whoever starts first.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as S from "effect/Schema"

import type { PoolClient, QueryConfig } from "pg"
import { escapeIdentifier } from "pg"

import { withStatics } from "@beep/schema/SchemaUtils"

import { PostgresFailure } from "../Postgres.errors.ts"

const Ledger = S.Array(S.Struct({ version: S.Int, statements: S.String })).pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)
const Statements = S.String.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
)

const refused = () => PostgresFailure.make({ during: "Upgrade" })

/**
 * Applies the steps the ledger does not hold, on a client inside a transaction, and answers how many it applied.
 *
 * **Details**
 *
 * The ledger's table is locked before it is read, so two processes that start together apply each step once. Each row
 * keeps the statements it applied. A database that was given other statements, or more steps than the caller knows,
 * is refused and left as it was.
 *
 * @category programs
 */
export const upgrade = Effect.fnUntraced(function* ({
  client,
  ledger,
  migrations
}: {
  readonly client: PoolClient
  readonly ledger: string
  readonly migrations: ReadonlyArray<ReadonlyArray<string>>
}): Effect.fn.Return<number, PostgresFailure> {
  const table = escapeIdentifier(ledger)
  const run = (query: string | QueryConfig) => Effect.tryPromise({ try: () => client.query(query), catch: refused })
  yield* run({ text: "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", values: [ledger] })
  yield* run(`CREATE TABLE IF NOT EXISTS ${table} (version integer PRIMARY KEY, statements text NOT NULL)`)
  const answer = yield* run(`SELECT version, statements FROM ${table} ORDER BY version`)
  const held = yield* Ledger.decodeUnknownEffect(answer.rows).pipe(Effect.mapError(refused))
  const texts = yield* Effect.forEach(migrations, (statements) => Statements.encodeEffect(statements), {
    concurrency: 1
  }).pipe(Effect.mapError(refused))
  const wanted = A.map(texts, (statements, index) => ({ version: index + 1, statements }))
  if (!Eq.equals(held, A.take(wanted, held.length))) return yield* refused()
  const missing = A.drop(migrations, held.length)
  yield* Effect.forEach(A.flatten(missing), (statement) => run(statement), { discard: true, concurrency: 1 })
  yield* Effect.forEach(
    A.drop(wanted, held.length),
    ({ version, statements }) =>
      run({ text: `INSERT INTO ${table} (version, statements) VALUES ($1, $2)`, values: [version, statements] }),
    { discard: true, concurrency: 1 }
  )
  return missing.length
})
