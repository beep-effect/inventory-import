/**
 * Decode every Parquet row through the requested Witness table before returning it.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { DuckDBConnection } from "@duckdb/node-api"
import { DuckDBInstance } from "@duckdb/node-api"

import { TableUnreadable } from "@beep/agent-record-model/AgentRecord"
import type { TableReaderShape } from "@beep/agent-record-model/TableReader"
import { TableReader } from "@beep/agent-record-model/TableReader"
import type { WitnessTable } from "@beep/agent-record-model/Witness"
import { WitnessRow } from "@beep/agent-record-model/Witness"

const query = <T>(args: {
  readonly table: WitnessTable
  readonly run: (connection: DuckDBConnection) => Effect.Effect<T, TableUnreadable>
}) => {
  const failed = unreadable(args.table)
  return Effect.acquireUseRelease(
    Effect.tryPromise({ try: () => DuckDBInstance.create(":memory:", { threads: "1" }), catch: failed }),
    (db) =>
      Effect.acquireUseRelease(Effect.tryPromise({ try: () => db.connect(), catch: failed }), args.run, (c) =>
        Effect.sync(() => c.closeSync())
      ),
    (db) => Effect.sync(() => db.closeSync())
  )
}
const unreadable = (table: WitnessTable) => (error: unknown) => TableUnreadable.make({ table, reason: String(error) })

const decode = S.decodeUnknownEffect(S.fromJsonString(WitnessRow))

/**
 * Read closed UTC day intervals using the Hive partition in the Parquet glob.
 *
 * @category constructors
 */
export const tableReaderLayer = (tables: string) => {
  const rows: TableReaderShape["rows"] = Effect.fn("TableReader.rows")((request) => {
    const directory = pipe(tables, Str.replace(/\[/g, "[[]"), Str.replace(/\?/g, "[?]"), Str.replace(/\*/g, "[*]"))
    const glob = `${directory}/${request.table}/date=*/*.parquet`
    const from = O.match(request.from, { onNone: () => null, onSome: DateTime.formatIsoDateUtc })
    const through = O.match(request.through, { onNone: () => null, onSome: DateTime.formatIsoDateUtc })
    const failed = unreadable(request.table)
    return query({
      table: request.table,
      run: Effect.fnUntraced(function* (connection): Effect.fn.Return<ReadonlyArray<WitnessRow>, TableUnreadable> {
        const matches = yield* Effect.tryPromise({
          try: () => connection.runAndReadAll("SELECT file FROM glob(?) LIMIT 1", [glob]),
          catch: failed
        })
        if (matches.currentRowCount === 0) return []
        const result = yield* Effect.tryPromise({
          try: () =>
            connection.runAndReadAll(
              "SELECT to_json(p)::VARCHAR FROM read_parquet(?, hive_partitioning=true, union_by_name=true, filename=true, file_row_number=true) p WHERE (? IS NULL OR date >= ?::DATE) AND (? IS NULL OR date <= ?::DATE) ORDER BY filename, file_row_number",
              [glob, from, from, through, through]
            ),
          catch: failed
        })
        return yield* Effect.forEach(
          result.getRows(),
          (value) =>
            decode(value[0]).pipe(
              Effect.mapError(() => TableUnreadable.make({ table: request.table, reason: "invalid Witness row" })),
              Effect.filterOrFail(
                (row) => row.kind === request.table,
                () => TableUnreadable.make({ table: request.table, reason: "row belongs to another table" })
              )
            ),
          { concurrency: 1 }
        )
      })
    })
  })
  return Layer.succeed(TableReader)({ rows })
}
