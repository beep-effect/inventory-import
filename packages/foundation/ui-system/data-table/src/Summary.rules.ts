/**
 * What a held source sums up over the rows a query leaves, pure: the rows its filter and search keep, in the order they
 * are held (a sort never changes a total), each chosen calculation held first to the port's metrics policy, then worked
 * out by `Calculate.rules.ts`, each column's coverage asked for, and the groups asked for with their subtotals
 * (`Group.rules.ts`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { Aggregation, PropertyMetricKind } from "@beep/table-schema/Aggregation"
import { AggregateRequest } from "@beep/table-schema/Aggregation"
import { avg, exactDistinct, filled, max, median, min, sum } from "@beep/table-schema/AggregationBehavior"
import {
  AggregationViolation,
  MetricNotAllowed,
  allowedMetrics,
  checkAggregation
} from "@beep/table-schema/AggregationPolicy"
import { UnknownProperty } from "@beep/table-schema/FilterPolicy"
import type { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertyByName } from "@beep/table-schema/Property"
import type { Refusal } from "@beep/table-schema/QueryRefused"
import { TableQuery } from "@beep/table-schema/TableQuery"
import type { SummaryRequest, TotalRequest } from "@beep/table-schema/Totals"
import { Calculation, ColumnCoverage, ColumnTotal, TableSummary } from "@beep/table-schema/Totals"

import type { TotalCell } from "./Calculate.rules.ts"
import { calculate, coverageOf } from "./Calculate.rules.ts"
import type { Held } from "./Facet.rules.ts"
import { groupTree, levelReader } from "./Group.rules.ts"
import { interpret } from "./Interpret.rules.ts"
import type { PropertyReader } from "./Metadata.rules.ts"

type Summed<A> = Result.Result<A, A.NonEmptyReadonlyArray<Refusal>>

const readerOf: {
  (name: string): <Row>(held: Held<Row>) => O.Option<PropertyReader<Row, unknown>>
  <Row>(held: Held<Row>, name: string): O.Option<PropertyReader<Row, unknown>>
} = dual(2, <Row>(held: Held<Row>, name: string): O.Option<PropertyReader<Row, unknown>> =>
  A.findFirst(held.metadata.ordered, (reader) => reader.name === name)
)

const unknownProperty = (property: PropertyApiName): A.NonEmptyReadonlyArray<Refusal> =>
  A.of(UnknownProperty.make({ property: PropertyByName.make({ apiName: property }), operator: "IsNull" }))

// The port's metric a calculation is held to; Count reads no property and is always offered.
const metricOf: {
  (property: PropertyApiName): (calculation: Calculation) => O.Option<Aggregation>
  (calculation: Calculation, property: PropertyApiName): O.Option<Aggregation>
} = dual(2, (calculation: Calculation, property: PropertyApiName): O.Option<Aggregation> =>
  Calculation.match(calculation, {
    Count: () => O.none(),
    Sum: () => O.some(sum(property)),
    Avg: () => O.some(avg(property)),
    Min: () => O.some(min(property)),
    Max: () => O.some(max(property)),
    ExactDistinct: () => O.some(exactDistinct(property)),
    Filled: () => O.some(filled(property)),
    Median: () => O.some(median(property))
  })
)

// A sibling's text, as a format reads a unit: a present text that is not empty.
const textOf = (value: O.Option<unknown>): O.Option<string> =>
  O.flatMap(value, (found) => (P.isString(found) ? O.liftPredicate(found, Str.isNonEmpty) : O.none()))

const totalOf: {
  <Row>(rows: ReadonlyArray<Row>, request: TotalRequest): (held: Held<Row>) => Summed<ColumnTotal>
  <Row>(held: Held<Row>, rows: ReadonlyArray<Row>, request: TotalRequest): Summed<ColumnTotal>
} = dual(3, <Row>(held: Held<Row>, rows: ReadonlyArray<Row>, request: TotalRequest): Summed<ColumnTotal> =>
  O.match(readerOf(held, request.property), {
    onNone: () => Result.fail(unknownProperty(request.property)),
    onSome: (reader) => {
      const type = reader.definition.dataType
      const refused = O.match(metricOf(request.calculation, request.property), {
        onNone: A.empty<Refusal>,
        onSome: (metric) => {
          const checked = A.map(
            checkAggregation(AggregateRequest.make({ aggregations: [metric] }), held.metadata.objectType.properties),
            (violation): Refusal =>
              AggregationViolation.guards.MetricNotAllowed(violation) ? violation : unknownProperty(request.property)[0]
          )
          // The port's check reads a list by its element (a list of numbers admits Sum); a column's calculation is
          // held to the policy row of the column's own type, as a grouping is, so a list admits Filled and Distinct.
          const allowed: ReadonlyArray<PropertyMetricKind> = allowedMetrics[type.type]
          const kind = metric.type
          return A.isReadonlyArrayNonEmpty(checked) || kind === "Count" || A.contains(allowed, kind)
            ? checked
            : A.of<Refusal>(
                MetricNotAllowed.make({
                  metric: kind,
                  property: PropertyByName.make({ apiName: request.property }),
                  propertyType: type.type,
                  allowed
                })
              )
        }
      })
      const unitReader = O.flatMap(request.unit, (unit) => readerOf(held, unit))
      if (A.isReadonlyArrayNonEmpty(refused)) return Result.fail(refused)
      if (O.isSome(request.unit) && O.isNone(unitReader)) return Result.fail(unknownProperty(request.unit.value))
      const cells = A.map(rows, (row): TotalCell => ({
        value: reader.value(row),
        unit: O.flatMap(unitReader, (sibling) => textOf(sibling.value(row)))
      }))
      const result = calculate(
        cells,
        { type, readsUnit: O.isSome(unitReader), locale: held.options.locale },
        request.calculation
      )
      return Result.succeed(ColumnTotal.make({ property: request.property, calculation: request.calculation, result }))
    }
  })
)

const coverageFor: {
  <Row>(rows: ReadonlyArray<Row>, property: PropertyApiName): (held: Held<Row>) => Summed<ColumnCoverage>
  <Row>(held: Held<Row>, rows: ReadonlyArray<Row>, property: PropertyApiName): Summed<ColumnCoverage>
} = dual(3, <Row>(held: Held<Row>, rows: ReadonlyArray<Row>, property: PropertyApiName): Summed<ColumnCoverage> =>
  O.match(readerOf(held, property), {
    onNone: () => Result.fail(unknownProperty(property)),
    onSome: (reader) =>
      Result.succeed(
        ColumnCoverage.make({
          property,
          filled: coverageOf(
            A.map(rows, (row): TotalCell => ({ value: reader.value(row), unit: O.none() })),
            reader.definition.dataType
          )
        })
      )
  })
)

const collect = <A>(results: ReadonlyArray<Summed<A>>): Summed<ReadonlyArray<A>> => {
  const refused = A.flatten(A.getFailures(results))
  return A.isReadonlyArrayNonEmpty(refused) ? Result.fail(refused) : Result.succeed(A.getSuccesses(results))
}

const refusalsOf = <A>(summed: Summed<A>): ReadonlyArray<Refusal> =>
  Result.match(summed, { onFailure: (refused): ReadonlyArray<Refusal> => refused, onSuccess: A.empty })

/**
 * The summary of the rows a query leaves: how many, each chosen calculation, each column's coverage asked for, and
 * the groups asked for, each with its count and the same calculations over its rows.
 *
 * **Details**
 *
 * The rows are the ones the query's filter and search keep, in the order they are held: the query's sort is not run,
 * so a float sum is added in one order whatever the sort, in a group as in the whole. A calculation the column's data
 * type does not admit (a sum of a text) is refused by the port's metrics policy, a grouping by a column whose data type
 * allows none (a list, a group of fields) by the port's groupings policy, an unknown column too; a refusal of the
 * query's filter is returned with every reason, as the rows would be. A group's rows are named by the text of their
 * primary key.
 *
 * @category getters
 */
export const summarize: {
  /**
   * Data-last: the query and the request first, for a pipe from the held rows.
   *
   * **Example** (Count the rows a query leaves)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { readerTags } from "@beep/locale/LocaleTag"
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { SummaryRequest } from "@beep/table-schema/Totals"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { withConditions } from "@inventory/data-table/QueryEdit.rules"
   * import { summarize } from "@inventory/data-table/Summary.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String, unit: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * const rows = [
   *   { sku: "A", name: "Bolt", unit: "EA" },
   *   { sku: "B", name: "Washers", unit: "BX" }
   * ]
   * const query = withConditions(TableQuery.empty, "And", [FilterBehavior.eq("unit", "EA")])
   * const request = SummaryRequest.make({ totals: [], coverage: [] })
   * pipe(
   *   metadata,
   *   Result.getSuccess,
   *   O.flatMap((found) =>
   *     pipe({ rows, metadata: found, options: { locale: readerTags.english, search: [] } }, summarize(query, request), Result.getSuccess)
   *   ),
   *   O.map((summary) => summary.rows)
   * ) // => O.some(1)
   * ```
   */
  (query: TableQuery, request: SummaryRequest): <Row>(held: Held<Row>) => Summed<TableSummary>
  /**
   * Data-first: the held rows, the query and the request.
   *
   * **Example** (With no condition the summary counts every row)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { readerTags } from "@beep/locale/LocaleTag"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { SummaryRequest } from "@beep/table-schema/Totals"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { summarize } from "@inventory/data-table/Summary.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * const rows = [
   *   { sku: "A", name: "Bolt" },
   *   { sku: "B", name: "Washers" }
   * ]
   * const request = SummaryRequest.make({ totals: [], coverage: [] })
   * pipe(
   *   metadata,
   *   Result.getSuccess,
   *   O.flatMap((found) =>
   *     Result.getSuccess(
   *       summarize({ rows, metadata: found, options: { locale: readerTags.english, search: [] } }, TableQuery.empty, request)
   *     )
   *   ),
   *   O.map((summary) => summary.rows)
   * ) // => O.some(2)
   * ```
   */
  <Row>(held: Held<Row>, query: TableQuery, request: SummaryRequest): Summed<TableSummary>
} = dual(3, <Row>(held: Held<Row>, query: TableQuery, request: SummaryRequest): Summed<TableSummary> => {
  const unsorted = TableQuery.make({ ...query, orderBy: [] })
  return Result.match(interpret(unsorted, held.rows, held.metadata, held.options), {
    onFailure: (refused) => Result.fail(refused.reasons),
    onSuccess: ({ rows }) => {
      const totals = collect(A.map(request.totals, (total) => totalOf(held, rows, total)))
      const coverage = collect(A.map(request.coverage, (property) => coverageFor(held, rows, property)))
      const key = readerOf(held, held.metadata.objectType.primaryKey)
      const keyOfRow = (row: Row): string =>
        key.pipe(
          O.flatMap((reader) => reader.value(row)),
          // A row with no key is listed under the empty key.
          O.match({ onNone: () => "", onSome: (value) => (P.isString(value) ? value : String(value)) })
        )
      const groups = Result.flatMap(collect(A.map(request.groupBy, (level) => levelReader(held, level))), (levels) =>
        groupTree(
          rows,
          levels,
          (groupRows) => collect(A.map(request.totals, (total) => totalOf(held, groupRows, total))),
          keyOfRow
        )
      )
      // Every reason at once: a refused total, an unknown coverage column and a refused grouping are all said; a total
      // refused under the totals row is not said again for each group.
      const refused = A.appendAll(
        A.appendAll(refusalsOf(totals), refusalsOf(coverage)),
        totals.pipe(refusalsOf, A.isReadonlyArrayNonEmpty) ? [] : refusalsOf(groups)
      )
      return A.match(refused, {
        onNonEmpty: (all): Summed<TableSummary> => Result.fail(all),
        onEmpty: () =>
          Result.map(Result.all({ totals, coverage, groups }), (parts) =>
            TableSummary.make({ rows: rows.length, ...parts })
          )
      })
    }
  })
})
