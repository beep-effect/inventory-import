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
/**
 * Behavior of aggregations: the metric-name convention, the regrouped view of a result row, and constructors.
 *
 * @packageDocumentation
 * @since 0.0.0
 */

import type { AggregateResponse, AggregationRow, OrderDirection } from "./Aggregation.model.ts"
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
} from "./Aggregation.model.ts"
import type { PropertyApiName } from "./Identifier.model.ts"
import { PropertyByName, PropertySelector } from "./Property.model.ts"
import { $I } from "./internal/identity.ts"

// -----------------------------------------------------------------------------
// The metric-name convention
// -----------------------------------------------------------------------------

const countName = "Count"
const nameSeparator = "."

const isPropertyMetricKind = S.is(PropertyMetricKind)

// The metric tags contain no dot, so the LAST dot of a conventional name always separates the property
// from the metric, however many dots the property's own name contains.
const splitAtLastDot = (name: string): O.Option<typeof PropertyMetricKey.Encoded> =>
  O.flatMap(Str.lastIndexOf(nameSeparator)(name), (dot) => {
    const metric = Str.slice(dot + 1)(name)
    return isPropertyMetricKind(metric)
      ? O.some({ type: "Property", property: Str.slice(0, dot)(name), metric })
      : O.none()
  })

const parseMetricName = (name: string): Effect.Effect<typeof MetricKey.Encoded, SchemaIssue.Issue> =>
  name === countName
    ? Effect.succeed({ type: "Count" })
    : splitAtLastDot(name).pipe(
        Effect.fromOption,
        Effect.mapError(
          () =>
            new SchemaIssue.InvalidValue({ message: 'Expected "Count" or a "<property>.<metric>" metric name' }, name)
        )
      )

const formatMetricKey = Match.type<typeof MetricKey.Encoded>().pipe(
  Match.discriminatorsExhaustive("type")({
    Count: () => countName,
    Property: ({ property, metric }) => `${property}${nameSeparator}${metric}`
  })
)

/**
 * Codec between a conventional metric name and what it stands for.
 *
 * **Example** (Keep the dots of a property name)
 *
 * ```ts import.meta.vitest name="Keep the dots of a property name"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { MetricKey } from "./Aggregation.model.ts"
import { MetricKeyFromName } from "./Aggregation.behavior.ts"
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
 * @category codecs
 * @since 0.0.0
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

/**
 * Runtime type of {@link MetricKeyFromName}.
 *
 * @category codecs
 * @since 0.0.0
 */
export type MetricKeyFromName = typeof MetricKeyFromName.Type

/**
 * Companion namespace for {@link MetricKeyFromName}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace MetricKeyFromName {
  /**
   * Encoded form of {@link MetricKeyFromName}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof MetricKeyFromName.Encoded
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
 * ```ts import.meta.vitest name="Find the key of a metric"
 * import * as O from "effect/Option"
 * import { max, metricKeyOf } from "./Aggregation.behavior.ts"
 * import { PropertyApiName } from "./Identifier.model.ts"
 * import { TitleProperty } from "./Property.model.ts"
 *
 * const byName = O.isSome(metricKeyOf(max(PropertyApiName.make("salary"))))
 * const byRole = O.isSome(metricKeyOf(max(TitleProperty.make({}))))
 * const facts = [byName, byRole]
 * facts // => [true, false]
 * ```
 *
 * @category projections
 * @since 0.0.0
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

const metricsOf = (lookup: MetricLookup, property: PropertyApiName): PropertyMetricValues =>
  O.getOrElse(R.get(lookup.properties, property), () => PropertyMetricValues.make({}))

const placeMetric = (lookup: MetricLookup, name: MetricName, value: S.Json): MetricLookup =>
  O.match(decodeMetricKey(name), {
    onNone: () => MetricLookup.make({ ...lookup, aliased: R.set(lookup.aliased, name, value) }),
    onSome: MetricKey.match({
      Count: () => MetricLookup.make({ ...lookup, count: O.some(value) }),
      Property: ({ property, metric }) =>
        MetricLookup.make({
          ...lookup,
          properties: R.set(
            lookup.properties,
            property,
            PropertyMetricValues.make({ ...metricsOf(lookup, property), [metric]: O.some(value) })
          )
        })
    })
  })

/**
 * Regroups one result row's flat list of named metric values into a lookup by property and metric.
 *
 * **Example** (Regroup a row)
 *
 * ```ts import.meta.vitest name="Regroup a row"
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import * as R from "effect/Record"
 * import * as S from "effect/Schema"
 * import { AggregationRow } from "./Aggregation.model.ts"
import { regroupMetrics } from "./Aggregation.behavior.ts"
 * import { PropertyApiName } from "./Identifier.model.ts"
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
 * const salary = O.map(R.get(lookup.properties, PropertyApiName.make("salary")), ({ avg, max }) => [avg, max])
 * const facts = [lookup.count, salary, lookup.aliased]
 * facts // => [O.some(12), O.some([O.some(91000), O.some(140000)]), { headcount: 12 }]
 * ```
 *
 * @category folding
 * @since 0.0.0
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
 * ```ts import.meta.vitest name="Read a metric by its key"
 * import * as Effect from "effect/Effect"
 * import { pipe } from "effect/Function"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { AggregationRow, CountKey, PropertyMetricKey } from "./Aggregation.model.ts"
import { metricValue, regroupMetrics } from "./Aggregation.behavior.ts"
 * import { PropertyApiName } from "./Identifier.model.ts"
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
 * @since 0.0.0
 */
export const metricValue: {
  (key: MetricKey): (lookup: MetricLookup) => O.Option<S.Json>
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
 * ```ts import.meta.vitest name="Take the only row"
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { AggregateResponse } from "./Aggregation.model.ts"
import { ungroupedRow } from "./Aggregation.behavior.ts"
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
 * @since 0.0.0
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
const conventionallyNamed = <Metric extends Aggregation>(aggregation: Metric): Metric => ({
  ...aggregation,
  name: O.map(metricKeyOf(aggregation), conventionalName)
})

/**
 * Counts the objects in each group, named `count`.
 *
 * **Example** (Count objects)
 *
 * ```ts import.meta.vitest name="Count objects"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { Aggregation } from "./Aggregation.model.ts"
import { count } from "./Aggregation.behavior.ts"
 *
 * const wire = await Effect.runPromise(S.encodeEffect(Aggregation)(count()))
 * wire // => { type: "Count", name: "Count" }
 * ```
 *
 * @category constructors
 * @since 0.0.0
 */
export const count = (): CountAggregation => conventionallyNamed(CountAggregation.make({}))

/**
 * Adds up a numeric property over each group, named `<property>.sum` when addressed by name.
 *
 * @category constructors
 * @since 0.0.0
 */
export const sum = (property: PropertySelector | PropertyApiName): SumAggregation =>
  conventionallyNamed(SumAggregation.make({ property: toSelector(property) }))

/**
 * Averages a numeric property over each group, named `<property>.avg` when addressed by name.
 *
 * **Example** (Average a property)
 *
 * ```ts import.meta.vitest name="Average a property"
 * import * as O from "effect/Option"
 * import { avg } from "./Aggregation.behavior.ts"
 * import { PropertyApiName } from "./Identifier.model.ts"
 *
 * const metric = avg(PropertyApiName.make("salary"))
 * const facts = [metric.type, O.getOrNull(metric.name)]
 * facts // => ["Avg", "salary.Avg"]
 * ```
 *
 * @category constructors
 * @since 0.0.0
 */
export const avg = (property: PropertySelector | PropertyApiName): AverageAggregation =>
  conventionallyNamed(AverageAggregation.make({ property: toSelector(property) }))

/**
 * Takes the smallest value of a property in each group, named `<property>.min` when addressed by name.
 *
 * **Example** (Take the earliest date)
 *
 * ```ts import.meta.vitest name="Take the earliest date"
 * import * as O from "effect/Option"
 * import { min } from "./Aggregation.behavior.ts"
 * import { PropertyApiName } from "./Identifier.model.ts"
 *
 * const metric = min(PropertyApiName.make("hiredOn"))
 * const facts = [metric.type, O.getOrNull(metric.name)]
 * facts // => ["Min", "hiredOn.Min"]
 * ```
 *
 * @category constructors
 * @since 0.0.0
 */
export const min = (property: PropertySelector | PropertyApiName): MinAggregation =>
  conventionallyNamed(MinAggregation.make({ property: toSelector(property) }))

/**
 * Takes the largest value of a property in each group, named `<property>.max` when addressed by name.
 *
 * @category constructors
 * @since 0.0.0
 */
export const max = (property: PropertySelector | PropertyApiName): MaxAggregation =>
  conventionallyNamed(MaxAggregation.make({ property: toSelector(property) }))

/**
 * Counts exactly the distinct values of a property in each group, named `<property>.exactDistinct`.
 *
 * **Example** (Count distinct values exactly)
 *
 * ```ts import.meta.vitest name="Count distinct values exactly"
 * import * as O from "effect/Option"
 * import { exactDistinct } from "./Aggregation.behavior.ts"
 * import { PropertyApiName } from "./Identifier.model.ts"
 *
 * const metric = exactDistinct(PropertyApiName.make("office"))
 * O.getOrNull(metric.name) // => "office.ExactDistinct"
 * ```
 *
 * @category constructors
 * @since 0.0.0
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
 * ```ts import.meta.vitest name="Take the median"
 * import * as O from "effect/Option"
 * import { median } from "./Aggregation.behavior.ts"
 * import { PropertyApiName } from "./Identifier.model.ts"
 *
 * const metric = median(PropertyApiName.make("salary"))
 * const facts = [metric.type, metric.percentile, O.getOrNull(metric.name)]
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
 * **Example** (Rename a metric)
 *
 * ```ts import.meta.vitest name="Rename a metric"
 * import { pipe } from "effect/Function"
 * import * as O from "effect/Option"
 * import { count, named } from "./Aggregation.behavior.ts"
import { MetricName } from "./Aggregation.model.ts"
 *
 * const headcount = pipe(count(), named(MetricName.make("headcount")))
 * O.getOrNull(headcount.name) // => "headcount"
 * ```
 *
 * @category combinators
 * @since 0.0.0
 */
export const named: {
  (name: MetricName): <Metric extends Aggregation>(aggregation: Metric) => Metric
  <Metric extends Aggregation>(aggregation: Metric, name: MetricName): Metric
} = dual(2, <Metric extends Aggregation>(aggregation: Metric, name: MetricName): Metric => ({
  ...aggregation,
  name: O.some(name)
}))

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
 * @since 0.0.0
 */
export const ordered: {
  (direction: OrderDirection): <Metric extends Aggregation>(aggregation: Metric) => Metric
  <Metric extends Aggregation>(aggregation: Metric, direction: OrderDirection): Metric
} = dual(2, <Metric extends Aggregation>(aggregation: Metric, direction: OrderDirection): Metric => ({
  ...aggregation,
  direction: O.some(direction)
}))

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
 * @since 0.0.0
 */
export const exact: {
  (
    options: Omit<Parameters<typeof ExactGrouping.make>[0], "type" | "property">
  ): (property: PropertySelector | PropertyApiName) => ExactGrouping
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
