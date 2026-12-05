/**
 * Where a table's rows come from: one contract, the query in and the rows it leaves out. The experiment holds the
 * rows and runs its own interpreter over them; a later source compiles the same query for the database.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import type { Facet } from "@beep/table-schema/Facet"
import { FacetRequest } from "@beep/table-schema/Facet"
import type { PropertyApiName } from "@beep/table-schema/Identifier"
import { QueryRefused } from "@beep/table-schema/QueryRefused"
import type { TableQuery } from "@beep/table-schema/TableQuery"
import type { SummaryRequest, TableSummary } from "@beep/table-schema/Totals"

import { todayOf } from "./DayOnInstant.rules.ts"
import { facetBounds, facetValues } from "./Facet.rules.ts"
import type { HeldOptions, TableRows } from "./Interpret.rules.ts"
import { interpret } from "./Interpret.rules.ts"
import type { Metadata } from "./Metadata.rules.ts"
import { resolveWithin, withinFilter } from "./RelativeRange.rules.ts"
import { summarize } from "./Summary.rules.ts"

/**
 * A table's source of rows: the rows a query leaves, in its order, and the facets of its columns, or every reason the
 * query was refused.
 *
 * **Details**
 *
 * A facet counts, for one column, the rows the query's search and its other conditions leave (`facetScope`): its
 * values with their counts and its blank rows, or its lowest and highest value. A column kept within a relative range
 * ("Last 30 days") is kept within the days it covers today, read from the clock each time a query runs. A summary
 * works out, over the rows the whole query leaves, how many there are, each calculation chosen under a column (held to the port's metrics policy)
 * and, when the coverage line is on, how many rows hold a value in each column.
 *
 * @category models
 */
export interface TableSource<Row> {
  readonly rows: (query: TableQuery) => Effect.Effect<TableRows<Row>, QueryRefused>
  readonly facets: {
    (
      requests: A.NonEmptyReadonlyArray<FacetRequest>
    ): (query: TableQuery) => Effect.Effect<ReadonlyArray<Facet>, QueryRefused>
    (
      query: TableQuery,
      requests: A.NonEmptyReadonlyArray<FacetRequest>
    ): Effect.Effect<ReadonlyArray<Facet>, QueryRefused>
  }
  readonly summary: {
    (request: SummaryRequest): (query: TableQuery) => Effect.Effect<TableSummary, QueryRefused>
    (query: TableQuery, request: SummaryRequest): Effect.Effect<TableSummary, QueryRefused>
  }
}

const heldSource: {
  <Row>(metadata: Metadata<Row>, options: HeldOptions<Row>): (rows: ReadonlyArray<Row>) => TableSource<Row>
  <Row>(rows: ReadonlyArray<Row>, metadata: Metadata<Row>, options: HeldOptions<Row>): TableSource<Row>
} = dual(3, <Row>(rows: ReadonlyArray<Row>, metadata: Metadata<Row>, options: HeldOptions<Row>): TableSource<Row> => {
  // The query with its relative ranges as days, worked out against today when it runs.
  const resolved = (query: TableQuery) =>
    Effect.map(DateTime.now, (now) => resolveWithin(query, metadata, todayOf(now)))
  return {
    rows: (query) =>
      Effect.flatMap(resolved(query), (found) => Effect.fromResult(interpret(found, rows, metadata, options))),
    // A facet reads the chips' own tree, so the ranges stay out of it: each is ANDed outside, the facet's own
    // column's range left out as its own chips are.
    facets: dual(
      2,
      (
        query: TableQuery,
        requests: A.NonEmptyReadonlyArray<FacetRequest>
      ): Effect.Effect<ReadonlyArray<Facet>, QueryRefused> =>
        Effect.map(DateTime.now, (now) => todayOf(now)).pipe(
          Effect.flatMap((today) => {
            const heldFor = (property: PropertyApiName) => ({
              rows,
              metadata,
              options,
              ...O.match(withinFilter(query, metadata, today, O.some(property)), {
                onNone: () => ({}),
                onSome: (within) => ({ within })
              })
            })
            const results = A.map(
              requests,
              FacetRequest.match({
                Values: (request) => facetValues(heldFor(request.property), query, request),
                Bounds: ({ property }) => facetBounds(heldFor(property), query, property)
              })
            )
            const refused = A.flatten(A.getFailures(results))
            return A.isReadonlyArrayNonEmpty(refused)
              ? Effect.fail(QueryRefused.make({ reasons: refused }))
              : Effect.succeed(A.getSuccesses(results))
          })
        )
    ),
    summary: dual(2, (query: TableQuery, request: SummaryRequest): Effect.Effect<TableSummary, QueryRefused> =>
      Effect.flatMap(resolved(query), (found) =>
        summarize({ rows, metadata, options }, found, request).pipe(
          Result.mapError((reasons) => QueryRefused.make({ reasons })),
          Effect.fromResult
        )
      )
    )
  }
})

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
  held: heldSource
}
