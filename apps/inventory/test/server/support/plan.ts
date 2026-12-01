/**
 * SQLite's own planner, asked about a statement on the real migrations: the steps it would take, joined in order. The
 * slow tests that hold an index (QueryPlans, AuthIndexes) read it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

/** One row of the SQLite query plan. */
class PlanRow extends S.Opaque<PlanRow, { readonly brand: unique symbol }>()(
  S.Struct({ detail: S.String }).annotate({ description: "One row of the SQLite query plan." })
) {}
const decodePlan = S.decodeUnknownEffect(S.Array(PlanRow))

/** The planner's steps for `query`, with its `params`, joined in order with "; ". */
export const planOf: {
  (
    params: ReadonlyArray<string>
  ): (query: string) => Effect.Effect<string, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient>
  (
    query: string,
    params: ReadonlyArray<string>
  ): Effect.Effect<string, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient>
} = dual(
  2,
  Effect.fnUntraced(function* (
    query: string,
    params: ReadonlyArray<string>
  ): Effect.fn.Return<string, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
    const sql = yield* SqlClient.SqlClient
    const rows = yield* sql.unsafe(`EXPLAIN QUERY PLAN ${query}`, params)
    const plan = yield* decodePlan(rows)
    return A.join(
      A.map(plan, (row) => row.detail),
      "; "
    )
  })
)
