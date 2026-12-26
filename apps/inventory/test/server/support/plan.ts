/**
 * SQLite's own planner, asked about a statement on the real migrations: the steps it would take, joined in order. The
 * slow tests that hold an index (QueryPlans, AuthIndexes, SafePress) read it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as Statement from "effect/sql/Statement"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import type { StorageUnavailable } from "@inventory/kernel/Storage"

/** One row of the SQLite query plan. */
class PlanRow extends S.Opaque<PlanRow, { readonly brand: unique symbol }>()(
  S.Struct({ detail: S.String }).annotate({ description: "One row of the SQLite query plan." })
) {
  static readonly Collection = S.Array(PlanRow).pipe(
    withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
  )
}

/** The planner's steps for `query`, with its `params`, joined in order with "; ". */
export const planOf: {
  (
    params: ReadonlyArray<unknown>
  ): (query: string) => Effect.Effect<string, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient>
  (
    query: string,
    params: ReadonlyArray<unknown>
  ): Effect.Effect<string, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient>
} = dual(
  2,
  Effect.fnUntraced(function* (
    query: string,
    params: ReadonlyArray<unknown>
  ): Effect.fn.Return<string, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
    const sql = yield* SqlClient.SqlClient
    const rows = yield* sql.unsafe(`EXPLAIN QUERY PLAN ${query}`, params)
    const plan = yield* PlanRow.Collection.decodeUnknownEffect(rows)
    return A.join(
      A.map(plan, (row) => row.detail),
      "; "
    )
  })
)

/** The plan of each statement `read` sends to D1, asked after it ran with the values it bound. */
export const plansOf = Effect.fnUntraced(function* (
  read: Effect.Effect<unknown, StorageUnavailable>
): Effect.fn.Return<
  ReadonlyArray<string>,
  StorageUnavailable | S.SchemaError | SqlError.SqlError,
  SqlClient.SqlClient
> {
  // The test database has a transformer of its own, which keeps its socket alive: it still runs.
  const installed = yield* Statement.CurrentTransformer
  const before = O.fromUndefinedOr(installed)
  const sent = yield* Ref.make<ReadonlyArray<ReturnType<Statement.Statement<unknown>["compile"]>>>([])
  const recorded: Statement.Transformer = (statement, sql, fiber, span) =>
    Ref.update(sent, A.append(statement.compile())).pipe(
      Effect.andThen(
        O.match(before, {
          onNone: () => Effect.succeed(statement),
          onSome: (transform) => transform(statement, sql, fiber, span)
        })
      )
    )
  yield* read.pipe(Effect.provideService(Statement.CurrentTransformer, recorded))
  const statements = yield* Ref.get(sent)
  return yield* Effect.forEach(statements, ([query, params]) => planOf(query, params), { concurrency: 1 })
})
