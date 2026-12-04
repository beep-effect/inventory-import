/**
 * Where a table's rows come from: one contract, the query in and the rows it leaves out. The experiment holds the
 * rows and runs its own interpreter over them; a later source compiles the same query for the database.
 *
 * @packageDocumentation
 */
import * as Effect from "effect/Effect"

import type { HeldOptions, TableRows } from "./Interpret.rules.ts"
import { interpret } from "./Interpret.rules.ts"
import type { Metadata } from "./Metadata.ts"
import type { QueryRefused } from "./QueryRefused.ts"
import type { TableQuery } from "./TableQuery.ts"

/**
 * A table's source of rows: the rows a query leaves, in its order, or every reason the query was refused.
 *
 * **Details**
 *
 * The summary of a column, a facet's values with their counts and the coverage row are later slices of the
 * experiment; they are not declared here until they are built.
 *
 * @category models
 */
export interface TableSource<Row> {
  readonly rows: (query: TableQuery) => Effect.Effect<TableRows<Row>, QueryRefused>
}

/**
 * Makes table sources.
 *
 * @category constructors
 */
export const TableSource = {
  /**
   * A source over rows held in memory: each query is run by the experiment's own interpreter when the effect runs,
   * and a refused one fails with `QueryRefused`.
   */
  held: <Row>(rows: ReadonlyArray<Row>, metadata: Metadata<Row>, options: HeldOptions<Row>): TableSource<Row> => ({
    rows: (query) => Effect.suspend(() => Effect.fromResult(interpret(query, rows, metadata, options)))
  })
}
