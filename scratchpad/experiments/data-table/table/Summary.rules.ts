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

import { AggregateRequest } from "../core/Aggregation/Aggregation.model.ts"
import type { Aggregation, PropertyMetricKind } from "../core/Aggregation/Aggregation.model.ts"
import { avg, exactDistinct, filled, max, median, min, sum } from "../core/Aggregation/Aggregation.behavior.ts"
import { MetricNotAllowed, allowedMetrics, checkAggregation } from "../core/Aggregation/Aggregation.policy.ts"
import { UnknownProperty } from "../core/Filter/Filter.policy.ts"
import type { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { PropertyByName } from "../core/Property/Property.model.ts"
import { calculate, coverageOf } from "./Calculate.rules.ts"
import type { TotalCell } from "./Calculate.rules.ts"
import type { Held } from "./Facet.rules.ts"
import { groupTree, levelReader } from "./Group.rules.ts"
import { interpret } from "./Interpret.rules.ts"
import type { PropertyReader } from "./Metadata.ts"
import type { Refusal } from "./QueryRefused.ts"
import { TableQuery } from "./TableQuery.ts"
import type { Calculation } from "./Totals.ts"
import { ColumnCoverage, ColumnTotal, TableSummary } from "./Totals.ts"
import type { SummaryRequest, TotalRequest } from "./Totals.ts"

type Summed<A> = Result.Result<A, A.NonEmptyReadonlyArray<Refusal>>

const readerOf = <Row>(held: Held<Row>, name: string): O.Option<PropertyReader<Row, unknown>> =>
  A.findFirst(held.metadata.ordered, (reader) => reader.name === name)

const unknownProperty = (property: PropertyApiName): A.NonEmptyReadonlyArray<Refusal> =>
  A.of(UnknownProperty.make({ property: PropertyByName.make({ apiName: property }), operator: "IsNull" }))

// The port's metric a calculation is held to; Count reads no property and is always offered.
const metricOf = (calculation: Calculation, property: PropertyApiName): O.Option<Aggregation> => {
  switch (calculation) {
    case "Count":
      return O.none()
    case "Sum":
      return O.some(sum(property))
    case "Avg":
      return O.some(avg(property))
    case "Min":
      return O.some(min(property))
    case "Max":
      return O.some(max(property))
    case "ExactDistinct":
      return O.some(exactDistinct(property))
    case "Filled":
      return O.some(filled(property))
    case "Median":
      return O.some(median(property))
  }
}

// A sibling's text, as a format reads a unit: a present text that is not empty.
const textOf = (value: O.Option<unknown>): O.Option<string> =>
  O.flatMap(value, (found) => (P.isString(found) ? O.liftPredicate(found, Str.isNonEmpty) : O.none()))

const totalOf = <Row>(held: Held<Row>, rows: ReadonlyArray<Row>, request: TotalRequest): Summed<ColumnTotal> =>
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
              violation.type === "MetricNotAllowed" ? violation : unknownProperty(request.property)[0]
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
      const cells = A.map(
        rows,
        (row): TotalCell => ({
          value: reader.value(row),
          unit: O.flatMap(unitReader, (sibling) => textOf(sibling.value(row)))
        })
      )
      const result = calculate(
        cells,
        { type, readsUnit: O.isSome(unitReader), locale: held.options.locale },
        request.calculation
      )
      return Result.succeed(
        ColumnTotal.make({ property: request.property, calculation: request.calculation, result })
      )
    }
  })

const coverageFor = <Row>(held: Held<Row>, rows: ReadonlyArray<Row>, property: PropertyApiName): Summed<ColumnCoverage> =>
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
 * @category rules
 */
export const summarize: {
  (query: TableQuery, request: SummaryRequest): <Row>(held: Held<Row>) => Summed<TableSummary>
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
        O.getOrElse(
          O.map(
            O.flatMap(key, (reader) => reader.value(row)),
            (value) => (P.isString(value) ? value : String(value))
          ),
          () => ""
        )
      const groups = Result.flatMap(
        collect(A.map(request.groupBy, (level) => levelReader(held, level))),
        (levels) =>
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
      return A.isReadonlyArrayNonEmpty(refused)
        ? Result.fail(refused)
        : Result.succeed(
            TableSummary.make({
              rows: rows.length,
              totals: Result.getOrElse(totals, A.empty),
              coverage: Result.getOrElse(coverage, A.empty),
              groups: Result.getOrElse(groups, A.empty)
            })
          )
    }
  })
})
