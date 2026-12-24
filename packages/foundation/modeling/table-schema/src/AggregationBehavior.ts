/**
 * Behavior of aggregations: the metric-name convention, the regrouped view of a result row, and constructors.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, flow } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { AggregateResponse, AggregationRow, OrderDirection } from "./Aggregation.ts"
import {
  Aggregation,
  AverageAggregation,
  CountAggregation,
  CountKey,
  ExactDistinctAggregation,
  ExactGrouping,
  FilledAggregation,
  MaxAggregation,
  MetricKey,
  MetricLookup,
  MetricName,
  MinAggregation,
  PercentileAggregation,
  PropertyMetricKey,
  PropertyMetricKind,
  PropertyMetricValues,
  SumAggregation
} from "./Aggregation.ts"
import type { PropertyApiName } from "./Identifier.ts"
import { PropertyByName, PropertySelector } from "./Property.ts"
import { $I } from "./internal/identity.ts"

// -----------------------------------------------------------------------------
// The metric-name convention
// -----------------------------------------------------------------------------

const countName = "Count"
const nameSeparator = "."

const isPropertyMetricKind = S.is(PropertyMetricKind)

// The metric tags contain no dot, so the LAST dot of a conventional name always separates the property
// from the metric, however many dots the property's own name contains.
const splitAtLastDot = (name: string): O.Option<PropertyMetricKey.Encoded> =>
  O.flatMap(Str.lastIndexOf(nameSeparator)(name), (dot) => {
    const metric = Str.slice(dot + 1)(name)
    return isPropertyMetricKind(metric)
      ? O.some({ type: "Property", property: Str.slice(0, dot)(name), metric })
      : O.none()
  })

const parseMetricName = (name: string): Effect.Effect<MetricKey.Encoded, SchemaIssue.Issue> =>
  name === countName
    ? Effect.succeed({ type: "Count" })
    : splitAtLastDot(name).pipe(
        Effect.fromOption,
        Effect.mapError(
          () =>
            new SchemaIssue.InvalidValue({ message: 'Expected "Count" or a "<property>.<metric>" metric name' }, name)
        )
      )

const formatMetricKey = Match.type<MetricKey.Encoded>().pipe(
  Match.discriminatorsExhaustive("type")({
    Count: () => countName,
    Property: ({ property, metric }) => `${property}${nameSeparator}${metric}`
  })
)

/**
 * A conventional metric name, parsed into the object count or one metric of one property.
 *
 * **Details**
 *
 * Codec between a conventional metric name and the {@link MetricKey} it stands for.
 *
 * **Example** (Keep the dots of a property name)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { MetricKey } from "@beep/table-schema/Aggregation"
 * import { MetricKeyFromName } from "@beep/table-schema/AggregationBehavior"
 *
 * const key = await Effect.runPromise(S.decodeEffect(MetricKeyFromName)("address.zip.Max"))
 * const parts = MetricKey.match(key, {
 *   Count: () => ["", "Count"],
 *   Property: ({ property, metric }) => [property, metric],
 * })
 * const name = await Effect.runPromise(S.encodeEffect(MetricKeyFromName)(key))
 * const facts = [parts, name]
 * facts // => [["address.zip", "Max"], "address.zip.Max"]
 * ```
 *
 * @see {@link MetricKeyFromName.Encoded} for the metric key from name supplied as a string
 * @category models
 */
export const MetricKeyFromName = S.String.pipe(
  S.decodeTo(
    MetricKey,
    SchemaTransformation.transformEffect({
      decode: parseMetricName,
      encode: flow(formatMetricKey, Effect.succeed)
    })
  ),
  $I.annotate("MetricKeyFromName", {
    description: "A conventional metric name, parsed into the object count or one metric of one property."
  })
)

export type MetricKeyFromName = typeof MetricKeyFromName.Type

export declare namespace MetricKeyFromName {
  /**
   * `MetricKeyFromName` on the wire.
   *
   * @see {@link MetricKeyFromName} for the schema that checks the metric key from name supplied as a string
   * @category models
   */
  export type Encoded = string
}

const conventionalName = (key: MetricKey): MetricName => MetricName.make(formatMetricKey(key))

const keyOfPropertyMetric = ({
  type,
  property
}: {
  readonly type: PropertyMetricKind
  readonly property: PropertySelector
}): O.Option<MetricKey> =>
  PropertySelector.matchOrElse(
    property,
    { Property: ({ apiName }) => O.some(PropertyMetricKey.make({ property: apiName, metric: type })) },
    () => O.none()
  )

/**
 * The key a metric has under the naming convention, when it has one.
 *
 * **Example** (Find the key of a metric)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { max, metricKeyOf } from "@beep/table-schema/AggregationBehavior"
 * import { PropertyApiName } from "@beep/table-schema/Identifier"
 * import { TitleProperty } from "@beep/table-schema/Property"
 *
 * const byName = O.isSome(metricKeyOf(max(PropertyApiName.make("salary"))))
 * const byRole = O.isSome(metricKeyOf(max(TitleProperty.make({}))))
 * const facts = [byName, byRole]
 * facts // => [true, false]
 * ```
 *
 * @category getters
 */
export const metricKeyOf: (aggregation: Aggregation) => O.Option<MetricKey> = Aggregation.match({
  Count: () => O.some(CountKey.make({})),
  Sum: keyOfPropertyMetric,
  Avg: keyOfPropertyMetric,
  Min: keyOfPropertyMetric,
  Max: keyOfPropertyMetric,
  ExactDistinct: keyOfPropertyMetric,
  Filled: keyOfPropertyMetric,
  Percentile: keyOfPropertyMetric
})

// -----------------------------------------------------------------------------
// Regrouping a result row
// -----------------------------------------------------------------------------

const decodeMetricKey = S.decodeOption(MetricKeyFromName)

const placeMetric: {
  (lookup: MetricLookup, name: MetricName, value: S.Json): MetricLookup
  (name: MetricName, value: S.Json): (lookup: MetricLookup) => MetricLookup
} = dual(3, (lookup: MetricLookup, name: MetricName, value: S.Json): MetricLookup =>
  O.match(decodeMetricKey(name), {
    onNone: () => MetricLookup.make(Struct.assign(lookup, { aliased: R.set(lookup.aliased, name, value) })),
    onSome: MetricKey.match({
      Count: () => MetricLookup.make(Struct.assign(lookup, { count: O.some(value) })),
      Property: ({ property, metric }) =>
        MetricLookup.make(
          Struct.assign(lookup, {
            properties: R.set(
              lookup.properties,
              property,
              O.match(R.get(lookup.properties, property), {
                onNone: () => PropertyMetricValues.make({ [metric]: O.some(value) }),
                onSome: (found) => PropertyMetricValues.make(Struct.assign(found, { [metric]: O.some(value) }))
              })
            )
          })
        )
    })
  })
)

/**
 * Regroups one result row's flat list of named metric values into a lookup by property and metric.
 *
 * **Example** (Regroup a row)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import * as R from "effect/Record"
 * import * as S from "effect/Schema"
 * import { AggregationRow } from "@beep/table-schema/Aggregation"
 * import { regroupMetrics } from "@beep/table-schema/AggregationBehavior"
 * import { PropertyApiName } from "@beep/table-schema/Identifier"
 *
 * const row = await Effect.runPromise(
 *   S.decodeEffect(AggregationRow)({
 *     group: { team: "platform" },
 *     metrics: [
 *       { name: "Count", value: 12 },
 *       { name: "salary.Avg", value: 91000 },
 *       { name: "salary.Max", value: 140000 },
 *       { name: "headcount", value: 12 },
 *     ],
 *   })
 * )
 * const lookup = regroupMetrics(row)
 * const salary = O.map(R.get(lookup.properties, PropertyApiName.make("salary")), ({ Avg, Max }) => [Avg, Max])
 * const facts: ReadonlyArray<unknown> = [lookup.count, salary, lookup.aliased]
 * facts // => [O.some(12), O.some([O.some(91000), O.some(140000)]), { headcount: 12 }]
 * ```
 *
 * @category converting
 */
export const regroupMetrics = (row: AggregationRow): MetricLookup =>
  A.reduce(row.metrics, MetricLookup.make({}), (lookup, { name, value }) =>
    O.match(value, {
      onNone: () => lookup,
      onSome: (present) => placeMetric(lookup, name, present)
    })
  )

/**
 * Reads the value of one metric out of a regrouped row.
 *
 * **Example** (Read a metric by its key)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { pipe } from "effect/Function"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { AggregationRow, CountKey, PropertyMetricKey } from "@beep/table-schema/Aggregation"
 * import { metricValue, regroupMetrics } from "@beep/table-schema/AggregationBehavior"
 * import { PropertyApiName } from "@beep/table-schema/Identifier"
 *
 * const row = await Effect.runPromise(
 *   S.decodeEffect(AggregationRow)({ group: {}, metrics: [{ name: "Count", value: 3 }, { name: "age.Min" }] })
 * )
 * const lookup = regroupMetrics(row)
 * const youngest = PropertyMetricKey.make({ property: PropertyApiName.make("age"), metric: "Min" })
 * const total = O.getOrNull(metricValue(lookup, CountKey.make({})))
 * const facts = [total, O.isNone(pipe(lookup, metricValue(youngest)))]
 * facts // => [3, true]
 * ```
 *
 * @category getters
 */
export const metricValue: {
  /**
   * Data-last: the arguments other than the value it reads, for a pipe.
   *
   * **Example** (Read the count in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as S from "effect/Schema"
   * import { metricValue, regroupMetrics } from "@beep/table-schema/AggregationBehavior"
   * import { AggregationRow, CountKey } from "@beep/table-schema/Aggregation"
   *
   * const row = await Effect.runPromise(S.decodeEffect(AggregationRow)({ group: {}, metrics: [{ name: "Count", value: 3 }] }))
   * const total = pipe(regroupMetrics(row), metricValue(CountKey.make({})), O.getOrNull)
   * total // => 3
   * ```
   */
  (key: MetricKey): (lookup: MetricLookup) => O.Option<S.Json>
  /**
   * Data-first: the value it reads, then the other arguments.
   *
   * **Example** (Read a metric the row did not hold)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as S from "effect/Schema"
   * import { metricValue, regroupMetrics } from "@beep/table-schema/AggregationBehavior"
   * import { AggregationRow, PropertyMetricKey } from "@beep/table-schema/Aggregation"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   *
   * const row = await Effect.runPromise(S.decodeEffect(AggregationRow)({ group: {}, metrics: [{ name: "Count", value: 3 }] }))
   * const lookup = regroupMetrics(row)
   * const oldest = PropertyMetricKey.make({ property: PropertyApiName.make("age"), metric: "Max" })
   * O.isNone(metricValue(lookup, oldest)) // => true
   * ```
   */
  (lookup: MetricLookup, key: MetricKey): O.Option<S.Json>
} = dual(2, (lookup: MetricLookup, key: MetricKey): O.Option<S.Json> =>
  MetricKey.match(key, {
    Count: () => lookup.count,
    Property: ({ property, metric }) => O.flatMap(R.get(lookup.properties, property), (values) => values[metric])
  })
)

/**
 * The single row of an aggregation that had no groupings.
 *
 * **Example** (Take the only row)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { AggregateResponse } from "@beep/table-schema/Aggregation"
 * import { ungroupedRow } from "@beep/table-schema/AggregationBehavior"
 *
 * const decode = S.decodeUnknownEffect(AggregateResponse)
 * const row = { group: {}, metrics: [{ name: "Count", value: 3 }] }
 * const one = await Effect.runPromise(decode({ data: [row] }))
 * const two = await Effect.runPromise(decode({ data: [row, row] }))
 * const facts = [O.isSome(ungroupedRow(one)), O.isSome(ungroupedRow(two))]
 * facts // => [true, false]
 * ```
 *
 * @category getters
 */
export const ungroupedRow = (response: AggregateResponse): O.Option<AggregationRow> =>
  response.data.length === 1 ? A.head(response.data) : O.none()

// -----------------------------------------------------------------------------
// Constructors
// -----------------------------------------------------------------------------

const toSelector = (property: PropertySelector | PropertyApiName): PropertySelector =>
  P.isString(property) ? PropertyByName.make({ apiName: property }) : property

// Every constructor names its metric by the convention when the convention has a spelling for it, which is
// what makes the response's flat list regroup into a lookup without the caller keeping a side table.
const conventionallyNamed = <Metric extends Aggregation>(aggregation: Metric): Metric =>
  Object.assign({}, aggregation, {
    name: O.map(metricKeyOf(aggregation), conventionalName)
  })

/**
 * Counts the objects in each group, named `count`.
 *
 * **Example** (Count objects)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { Aggregation } from "@beep/table-schema/Aggregation"
 * import { count } from "@beep/table-schema/AggregationBehavior"
 *
 * const wire = await Effect.runPromise(S.encodeEffect(Aggregation)(count()))
 * wire // => { type: "Count", name: "Count" }
 * ```
 *
 * @category constructors
 */
export const count = (): CountAggregation => conventionallyNamed(CountAggregation.make({}))

/**
 * Adds up a numeric property over each group, named `<property>.sum` when addressed by name.
 *
 * @category constructors
 */
export const sum = (property: PropertySelector | PropertyApiName): SumAggregation =>
  conventionallyNamed(SumAggregation.make({ property: toSelector(property) }))

/**
 * Averages a numeric property over each group, named `<property>.avg` when addressed by name.
 *
 * **Example** (Average a property)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { avg } from "@beep/table-schema/AggregationBehavior"
 * import { PropertyApiName } from "@beep/table-schema/Identifier"
 *
 * const metric = avg(PropertyApiName.make("salary"))
 * const facts = [metric.type, metric.name.pipe(O.map(String), O.getOrNull)]
 * facts // => ["Avg", "salary.Avg"]
 * ```
 *
 * @category constructors
 */
export const avg = (property: PropertySelector | PropertyApiName): AverageAggregation =>
  conventionallyNamed(AverageAggregation.make({ property: toSelector(property) }))

/**
 * Takes the smallest value of a property in each group, named `<property>.min` when addressed by name.
 *
 * **Example** (Take the earliest date)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { min } from "@beep/table-schema/AggregationBehavior"
 * import { PropertyApiName } from "@beep/table-schema/Identifier"
 *
 * const metric = min(PropertyApiName.make("hiredOn"))
 * const facts = [metric.type, metric.name.pipe(O.map(String), O.getOrNull)]
 * facts // => ["Min", "hiredOn.Min"]
 * ```
 *
 * @category constructors
 */
export const min = (property: PropertySelector | PropertyApiName): MinAggregation =>
  conventionallyNamed(MinAggregation.make({ property: toSelector(property) }))

/**
 * Takes the largest value of a property in each group, named `<property>.max` when addressed by name.
 *
 * @category constructors
 */
export const max = (property: PropertySelector | PropertyApiName): MaxAggregation =>
  conventionallyNamed(MaxAggregation.make({ property: toSelector(property) }))

/**
 * Counts exactly the distinct values of a property in each group, named `<property>.exactDistinct`.
 *
 * **Example** (Count distinct values exactly)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { exactDistinct } from "@beep/table-schema/AggregationBehavior"
 * import { PropertyApiName } from "@beep/table-schema/Identifier"
 *
 * const metric = exactDistinct(PropertyApiName.make("office"))
 * O.getOrNull(metric.name) // => "office.ExactDistinct"
 * ```
 *
 * @category constructors
 */
export const exactDistinct = (property: PropertySelector | PropertyApiName): ExactDistinctAggregation =>
  conventionallyNamed(ExactDistinctAggregation.make({ property: toSelector(property) }))

/**
 * Counts the objects whose property holds a value, named `<property>.Filled` when addressed by name.
 *
 * @category constructors
 */
export const filled = (property: PropertySelector | PropertyApiName): FilledAggregation =>
  conventionallyNamed(FilledAggregation.make({ property: toSelector(property) }))

/**
 * Takes the median of a property, the percentile at 0.5, named `<property>.Percentile` when addressed by name.
 *
 * **Example** (Take the median)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { median } from "@beep/table-schema/AggregationBehavior"
 * import { PropertyApiName } from "@beep/table-schema/Identifier"
 *
 * const metric = median(PropertyApiName.make("salary"))
 * const facts = [metric.type, metric.percentile, metric.name.pipe(O.map(String), O.getOrNull)]
 * facts // => ["Percentile", 0.5, "salary.Percentile"]
 * ```
 *
 * @category constructors
 */
export const median = (property: PropertySelector | PropertyApiName): PercentileAggregation =>
  conventionallyNamed(PercentileAggregation.make({ property: toSelector(property), percentile: 0.5 }))

/**
 * Gives a metric the name under which its value comes back.
 *
 * @category combinators
 */
export const named: {
  /**
   * Data-last: the arguments other than the value it reads, for a pipe.
   *
   * **Example** (Rename a metric)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { count, named } from "@beep/table-schema/AggregationBehavior"
   * import { MetricName } from "@beep/table-schema/Aggregation"
   *
   * const headcount = pipe(count(), named(MetricName.make("headcount")))
   * O.getOrNull(headcount.name) // => "headcount"
   * ```
   */
  (name: MetricName): <Metric extends Aggregation>(aggregation: Metric) => Metric
  /**
   * Data-first: the value it reads, then the other arguments.
   *
   * **Example** (Name a sum)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { named, sum } from "@beep/table-schema/AggregationBehavior"
   * import { MetricName } from "@beep/table-schema/Aggregation"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   *
   * const payroll = named(sum(PropertyApiName.make("salary")), MetricName.make("payroll"))
   * O.getOrNull(payroll.name) // => "payroll"
   * ```
   */
  <Metric extends Aggregation>(aggregation: Metric, name: MetricName): Metric
} = dual(2, <Metric extends Aggregation>(aggregation: Metric, name: MetricName): Metric =>
  Object.assign({}, aggregation, {
    name: O.some(name)
  })
)

/**
 * Makes a metric sort the result groups, smallest first or largest first.
 *
 * **Gotchas**
 *
 * A request may hold an ordering metric only with at most one grouping, and
 * never with a grouping that keeps a null group; `AggregateRequest` rejects
 * the combination.
 *
 * @category combinators
 */
export const ordered: {
  /**
   * Data-last: the arguments other than the value it reads, for a pipe.
   *
   * **Example** (Sort groups by the largest sum)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { ordered, sum } from "@beep/table-schema/AggregationBehavior"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   *
   * const largest = pipe(sum(PropertyApiName.make("salary")), ordered("Desc"))
   * O.getOrNull(largest.direction) // => "Desc"
   * ```
   */
  (direction: OrderDirection): <Metric extends Aggregation>(aggregation: Metric) => Metric
  /**
   * Data-first: the value it reads, then the other arguments.
   *
   * **Example** (Sort groups by the smallest count)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { count, ordered } from "@beep/table-schema/AggregationBehavior"
   *
   * const fewest = ordered(count(), "Asc")
   * O.getOrNull(fewest.direction) // => "Asc"
   * ```
   */
  <Metric extends Aggregation>(aggregation: Metric, direction: OrderDirection): Metric
} = dual(2, <Metric extends Aggregation>(aggregation: Metric, direction: OrderDirection): Metric =>
  Object.assign({}, aggregation, {
    direction: O.some(direction)
  })
)

/**
 * Groups objects by the exact value of a property.
 *
 * **Details**
 *
 * The options are the grouping's own optional fields: a limit on the number
 * of groups, a value to file nulls under, or a null group of their own.
 *
 * **Gotchas**
 *
 * Like every `make`, this throws when the options contradict each other
 * (`defaultValue` together with `includeNullValues: true`). Decode untrusted
 * input instead.
 *
 * @category constructors
 */
export const exact: {
  /**
   * Data-last: the arguments other than the value it reads, for a pipe.
   *
   * **Example** (Group by office in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { exact } from "@beep/table-schema/AggregationBehavior"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   *
   * const byOffice = pipe(PropertyApiName.make("office"), exact({ maxGroupCount: O.some(10) }))
   * const facts = [byOffice.type, O.getOrNull(byOffice.maxGroupCount)]
   * facts // => ["Exact", 10]
   * ```
   */
  (
    options: Omit<Parameters<typeof ExactGrouping.make>[0], "type" | "property">
  ): (property: PropertySelector | PropertyApiName) => ExactGrouping
  /**
   * Data-first: the value it reads, then the other arguments.
   *
   * **Example** (Keep a group of the objects with no office)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { exact } from "@beep/table-schema/AggregationBehavior"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   *
   * const byOffice = exact(PropertyApiName.make("office"), { includeNullValues: O.some(true) })
   * O.getOrNull(byOffice.includeNullValues) // => true
   * ```
   */
  (
    property: PropertySelector | PropertyApiName,
    options: Omit<Parameters<typeof ExactGrouping.make>[0], "type" | "property">
  ): ExactGrouping
} = dual(
  2,
  (
    property: PropertySelector | PropertyApiName,
    options: Omit<Parameters<typeof ExactGrouping.make>[0], "type" | "property">
  ): ExactGrouping => ExactGrouping.make({ ...options, property: toSelector(property) })
)
