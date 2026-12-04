/**
 * Where a table's rows come from: one contract, the query in and the rows it leaves out. The experiment holds the
 * rows and runs its own interpreter over them; a later source compiles the same query for the database.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"

import type { Facet } from "./Facet.ts"
import { FacetRequest } from "./Facet.ts"
import { facetBounds, facetValues } from "./Facet.rules.ts"
import type { HeldOptions, TableRows } from "./Interpret.rules.ts"
import { interpret } from "./Interpret.rules.ts"
import type { Metadata } from "./Metadata.ts"
import { QueryRefused } from "./QueryRefused.ts"
import { summarize } from "./Summary.rules.ts"
import type { TableQuery } from "./TableQuery.ts"
import type { SummaryRequest, TableSummary } from "./Totals.ts"

/**
 * A table's source of rows: the rows a query leaves, in its order, and the facets of its columns, or every reason the
 * query was refused.
 *
 * **Details**
 *
 * A facet counts, for one column, the rows the query's search and its other conditions leave (`facetScope`): its
 * values with their counts and its blank rows, or its lowest and highest value. A summary works out, over the rows the
 * whole query leaves, how many there are, each calculation chosen under a column (held to the port's metrics policy)
 * and, when the coverage line is on, how many rows hold a value in each column.
 *
 * @category models
 */
export interface TableSource<Row> {
  readonly rows: (query: TableQuery) => Effect.Effect<TableRows<Row>, QueryRefused>
  readonly facets: (
    query: TableQuery,
    requests: A.NonEmptyReadonlyArray<FacetRequest>
  ) => Effect.Effect<ReadonlyArray<Facet>, QueryRefused>
  readonly summary: (query: TableQuery, request: SummaryRequest) => Effect.Effect<TableSummary, QueryRefused>
}

/**
 * Makes table sources.
 *
 * @category constructors
 */
export const TableSource = {
  /**
   * A source over rows held in memory: each query is run by the experiment's own interpreter when the effect runs,
   * each facet by its pure rules (`Facet.rules.ts`), each summary by its own (`Summary.rules.ts`), and a refused one
   * fails with `QueryRefused`.
   */
  held: <Row>(rows: ReadonlyArray<Row>, metadata: Metadata<Row>, options: HeldOptions<Row>): TableSource<Row> => ({
    rows: (query) => Effect.suspend(() => Effect.fromResult(interpret(query, rows, metadata, options))),
    facets: (query, requests) =>
      Effect.suspend(() => {
        const results = A.map(
          requests,
          FacetRequest.match({
            Values: (request) => facetValues({ rows, metadata, options }, query, request),
            Bounds: ({ property }) => facetBounds({ rows, metadata, options }, query, property)
          })
        )
        const refused = A.flatten(A.getFailures(results))
        return A.isReadonlyArrayNonEmpty(refused)
          ? Effect.fail(QueryRefused.make({ reasons: refused }))
          : Effect.succeed(A.getSuccesses(results))
      }),
    summary: (query, request) =>
      Effect.suspend(() =>
        Effect.fromResult(
          Result.mapError(summarize({ rows, metadata, options }, query, request), (reasons) =>
            QueryRefused.make({ reasons })
          )
        )
      )
  })
}
