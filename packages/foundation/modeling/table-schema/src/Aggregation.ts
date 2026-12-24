/**
 * Aggregations: what to compute over a set of objects, how to bucket the objects first, and what comes back.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ObjectFilter } from "./Filter.ts"
import { PropertyApiName } from "./Identifier.ts"
import { PropertySelector } from "./Property.ts"
import { $I } from "./internal/identity.ts"

// -----------------------------------------------------------------------------
// Literal domains
// -----------------------------------------------------------------------------

/**
 * Direction in which result groups are sorted by a metric: smallest first or largest first.
 *
 * **Details**
 *
 * Direction in which an {@link Aggregation} sorts result groups by a metric.
 *
 * The wire has no "unordered" literal: a metric that does not order the
 * result simply omits its direction, which is `None` here.
 *
 * @see {@link OrderDirection.Encoded} for the input alternatives `"Asc"` and `"Desc"`
 * @category models
 */
export const OrderDirection = LiteralKit(["Asc", "Desc"]).pipe(
  $I.annotate("OrderDirection", {
    description: "Direction in which result groups are sorted by a metric: smallest first or largest first."
  })
)

export type OrderDirection = typeof OrderDirection.Type

export declare namespace OrderDirection {
  /**
   * `OrderDirection` on the wire.
   *
   * @see {@link OrderDirection} for the schema that distinguishes the cases `"Asc"` and `"Desc"`
   * @category models
   */
  export type Encoded = "Asc" | "Desc"
}

/**
 * Every metric an aggregation can compute over a set of objects.
 *
 * **Details**
 *
 * Every metric an {@link Aggregation} can compute, by its wire tag.
 *
 * **Example** (Separate the metrics that read a property)
 *
 * ```ts
 * import { AggregationKind, PropertyMetricKind } from "@beep/table-schema/Aggregation"
 *
 * const sizes = [AggregationKind.literals.length, PropertyMetricKind.literals.length]
 * sizes // => [8, 7]
 * ```
 *
 * @see {@link AggregationKind.Encoded} for the input alternatives including `"Count"` and `"Sum"`
 * @category models
 */
export const AggregationKind = LiteralKit([
  "Count",
  "Sum",
  "Avg",
  "Min",
  "Max",
  "ExactDistinct",
  "Filled",
  "Percentile"
]).pipe(
  $I.annotate("AggregationKind", {
    description: "Every metric an aggregation can compute over a set of objects."
  })
)

export type AggregationKind = typeof AggregationKind.Type

export declare namespace AggregationKind {
  /**
   * `AggregationKind` on the wire.
   *
   * @see {@link AggregationKind} for the schema that distinguishes the cases including `"Count"` and `"Sum"`
   * @category models
   */
  export type Encoded = "Count" | "Sum" | "Avg" | "Min" | "Max" | "ExactDistinct" | "Filled" | "Percentile"
}

/**
 * Metrics computed from the values of one property, as opposed to counting objects.
 *
 * **Details**
 *
 * The metrics that are computed from one property's values: every {@link AggregationKind} except the object count.
 *
 * **Example** (Tell a property metric from the count)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { PropertyMetricKind } from "@beep/table-schema/Aggregation"
 *
 * const isPropertyMetric = S.is(PropertyMetricKind)
 * const verdicts = [isPropertyMetric("Avg"), isPropertyMetric("Count")]
 * verdicts // => [true, false]
 * ```
 *
 * @see {@link PropertyMetricKind.Encoded} for the input alternatives including `"Sum"` and `"Avg"`
 * @category models
 */
export const PropertyMetricKind = AggregationKind.omit(["Count"]).pipe(
  $I.annotate("PropertyMetricKind", {
    description: "Metrics computed from the values of one property, as opposed to counting objects."
  })
)

export type PropertyMetricKind = typeof PropertyMetricKind.Type

export declare namespace PropertyMetricKind {
  /**
   * `PropertyMetricKind` on the wire.
   *
   * @see {@link PropertyMetricKind} for the schema that distinguishes the cases including `"Sum"` and `"Avg"`
   * @category models
   */
  export type Encoded = "Sum" | "Avg" | "Min" | "Max" | "ExactDistinct" | "Filled" | "Percentile"
}

/**
 * Every way to divide objects into groups before aggregating them.
 *
 * **Details**
 *
 * Each tag identifies how {@link GroupBy} divides objects before aggregation.
 *
 * @see {@link GroupByKind.Encoded} for the `"Exact"` input for GroupByKind
 * @category models
 */
export const GroupByKind = LiteralKit(["Exact"]).pipe(
  $I.annotate("GroupByKind", {
    description: "Every way to divide objects into groups before aggregating them."
  })
)

export type GroupByKind = typeof GroupByKind.Type

export declare namespace GroupByKind {
  /**
   * `GroupByKind` on the wire.
   *
   * @see {@link GroupByKind} for the schema that checks the `"Exact"` input for GroupByKind
   * @category models
   */
  export type Encoded = "Exact"
}

// -----------------------------------------------------------------------------
// Names and small values
// -----------------------------------------------------------------------------

/**
 * The name under which a metric's value comes back in each aggregation result row.
 *
 * **Details**
 *
 * Each {@link MetricResult} in an {@link AggregationRow} carries this name.
 *
 * @see {@link MetricName.Encoded} for the metric name supplied as a string
 * @category models
 */
export const MetricName = S.NonEmptyString.pipe(
  S.brand("MetricName"),
  $I.annotate("MetricName", {
    description: "The name under which a metric's value comes back in each aggregation result row."
  })
)

export type MetricName = typeof MetricName.Type

export declare namespace MetricName {
  /**
   * `MetricName` on the wire.
   *
   * @see {@link MetricName} for the schema that checks the metric name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Key of one grouping in an aggregation result row, naming the property the row was grouped by.
 *
 * **Details**
 *
 * Key of one grouping in an {@link AggregationRow}'s `group` record: the name of the property the row was grouped by.
 *
 * @see {@link GroupKey.Encoded} for the group key supplied as a string
 * @category models
 */
export const GroupKey = S.NonEmptyString.pipe(
  S.brand("GroupKey"),
  $I.annotate("GroupKey", {
    description: "Key of one grouping in an aggregation result row, naming the property the row was grouped by."
  })
)

export type GroupKey = typeof GroupKey.Type

export declare namespace GroupKey {
  /**
   * `GroupKey` on the wire.
   *
   * @see {@link GroupKey} for the schema that checks the group key supplied as a string
   * @category models
   */
  export type Encoded = string
}

const CountOfAtLeastOne = S.Int.check(S.isGreaterThanOrEqualTo(1))

// -----------------------------------------------------------------------------
// Property addressing
// -----------------------------------------------------------------------------

// Property metrics and exact groupings use the same selector.
const propertyField = PropertySelector.annotateKey({ description: "The property whose values the operation reads." })

// -----------------------------------------------------------------------------
// Metrics
// -----------------------------------------------------------------------------

const metricFields = {
  name: S.OptionFromOptionalKey(MetricName).pipe(
    S.withConstructorDefault(Effect.succeedNone),
    S.annotateKey({ description: "Name under which the value comes back; the platform picks one when absent." })
  ),
  direction: S.OptionFromOptionalKey(OrderDirection).pipe(
    S.withConstructorDefault(Effect.succeedNone),
    S.annotateKey({ description: "Sorts the result groups by this metric; absent means the metric does not order." })
  )
}

const propertyMetric = <const Tag extends PropertyMetricKind>(tag: Tag) =>
  S.Struct({ type: S.tag(tag), property: propertyField, ...metricFields })

/**
 * Counts the objects in each group.
 *
 * @see {@link CountAggregation.Encoded} for the `Count` record with `name` and `direction`
 * @category models
 */
export class CountAggregation extends S.Opaque<CountAggregation, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Count"), ...metricFields }).pipe(
    $I.annotate("CountAggregation", { description: "Counts the objects in each group." })
  )
) {}

export declare namespace CountAggregation {
  /**
   * `CountAggregation` on the wire.
   *
   * @see {@link CountAggregation} for the schema that checks the `Count` record with `name` and `direction`
   * @category models
   */
  export interface Encoded {
    readonly type: "Count"
    readonly name?: MetricName.Encoded
    readonly direction?: OrderDirection.Encoded
  }
}

/**
 * Adds up a numeric property over each group.
 *
 * @see {@link SumAggregation.Encoded} for the `Sum` record with `property` and `name`
 * @category models
 */
export class SumAggregation extends S.Opaque<SumAggregation, { readonly brand: unique symbol }>()(
  propertyMetric("Sum").pipe(
    $I.annotate("SumAggregation", { description: "Adds up a numeric property over each group." })
  )
) {}

export declare namespace SumAggregation {
  /**
   * `SumAggregation` on the wire.
   *
   * @see {@link SumAggregation} for the schema that checks the `Sum` record with `property` and `name`
   * @category models
   */
  export interface Encoded {
    readonly type: "Sum"
    readonly property: PropertySelector.Encoded
    readonly name?: MetricName.Encoded
    readonly direction?: OrderDirection.Encoded
  }
}

/**
 * Averages a numeric property over each group.
 *
 * @see {@link AverageAggregation.Encoded} for the `Avg` record with `property` and `name`
 * @category models
 */
export class AverageAggregation extends S.Opaque<AverageAggregation, { readonly brand: unique symbol }>()(
  propertyMetric("Avg").pipe(
    $I.annotate("AverageAggregation", { description: "Averages a numeric property over each group." })
  )
) {}

export declare namespace AverageAggregation {
  /**
   * `AverageAggregation` on the wire.
   *
   * @see {@link AverageAggregation} for the schema that checks the `Avg` record with `property` and `name`
   * @category models
   */
  export interface Encoded {
    readonly type: "Avg"
    readonly property: PropertySelector.Encoded
    readonly name?: MetricName.Encoded
    readonly direction?: OrderDirection.Encoded
  }
}

/**
 * Takes the smallest value of a property in each group.
 *
 * @see {@link MinAggregation.Encoded} for the `Min` record with `property` and `name`
 * @category models
 */
export class MinAggregation extends S.Opaque<MinAggregation, { readonly brand: unique symbol }>()(
  propertyMetric("Min").pipe(
    $I.annotate("MinAggregation", { description: "Takes the smallest value of a property in each group." })
  )
) {}

export declare namespace MinAggregation {
  /**
   * `MinAggregation` on the wire.
   *
   * @see {@link MinAggregation} for the schema that checks the `Min` record with `property` and `name`
   * @category models
   */
  export interface Encoded {
    readonly type: "Min"
    readonly property: PropertySelector.Encoded
    readonly name?: MetricName.Encoded
    readonly direction?: OrderDirection.Encoded
  }
}

/**
 * Takes the largest value of a property in each group.
 *
 * @see {@link MaxAggregation.Encoded} for the `Max` record with `property` and `name`
 * @category models
 */
export class MaxAggregation extends S.Opaque<MaxAggregation, { readonly brand: unique symbol }>()(
  propertyMetric("Max").pipe(
    $I.annotate("MaxAggregation", { description: "Takes the largest value of a property in each group." })
  )
) {}

export declare namespace MaxAggregation {
  /**
   * `MaxAggregation` on the wire.
   *
   * @see {@link MaxAggregation} for the schema that checks the `Max` record with `property` and `name`
   * @category models
   */
  export interface Encoded {
    readonly type: "Max"
    readonly property: PropertySelector.Encoded
    readonly name?: MetricName.Encoded
    readonly direction?: OrderDirection.Encoded
  }
}

/**
 * Counts exactly how many distinct values a property takes in each group.
 *
 * **Gotchas**
 *
 * Repeated values count once. {@link FilledAggregation} counts every object with a value.
 *
 * @see {@link ExactDistinctAggregation.Encoded} for the `ExactDistinct` record with `property` and `name`
 * @category models
 */
export class ExactDistinctAggregation extends S.Opaque<ExactDistinctAggregation, { readonly brand: unique symbol }>()(
  propertyMetric("ExactDistinct").pipe(
    $I.annotate("ExactDistinctAggregation", {
      description: "Counts exactly how many distinct values a property takes in each group."
    })
  )
) {}

export declare namespace ExactDistinctAggregation {
  /**
   * `ExactDistinctAggregation` on the wire.
   *
   * @see {@link ExactDistinctAggregation} for the schema that checks the `ExactDistinct` record with `property` and `name`
   * @category models
   */
  export interface Encoded {
    readonly type: "ExactDistinct"
    readonly property: PropertySelector.Encoded
    readonly name?: MetricName.Encoded
    readonly direction?: OrderDirection.Encoded
  }
}

/**
 * Counts the objects in each group whose property holds a value.
 *
 * **Details**
 *
 * A blank value is not counted.
 *
 * Not one of OSDK's metrics: the table's totals row says how many rows hold a value ("133 of 155"), which neither
 * the object count ({@link CountAggregation}) nor the distinct count ({@link ExactDistinctAggregation}) tells.
 *
 * @see {@link FilledAggregation.Encoded} for the `Filled` record with `property` and `name`
 * @category models
 */
export class FilledAggregation extends S.Opaque<FilledAggregation, { readonly brand: unique symbol }>()(
  propertyMetric("Filled").pipe(
    $I.annotate("FilledAggregation", {
      description: "Counts the objects in each group whose property holds a value."
    })
  )
) {}

export declare namespace FilledAggregation {
  /**
   * `FilledAggregation` on the wire.
   *
   * @see {@link FilledAggregation} for the schema that checks the `Filled` record with `property` and `name`
   * @category models
   */
  export interface Encoded {
    readonly type: "Filled"
    readonly property: PropertySelector.Encoded
    readonly name?: MetricName.Encoded
    readonly direction?: OrderDirection.Encoded
  }
}

/**
 * Which percentile a metric takes, as a fraction from 0 to 1.
 *
 * **Details**
 *
 * A fraction from 0 to 1: which percentile a {@link PercentileAggregation} takes (0.5 is the median).
 *
 * @see {@link PercentileFraction.Encoded} for the percentile fraction supplied as a number
 * @category models
 */
export const PercentileFraction = S.Finite.check(
  S.isBetween(
    { minimum: 0, maximum: 1 },
    { title: "Percentile", description: "A fraction from 0 to 1.", expected: "a fraction from 0 to 1" }
  )
).pipe(
  $I.annotate("PercentileFraction", { description: "Which percentile a metric takes, as a fraction from 0 to 1." })
)

export type PercentileFraction = typeof PercentileFraction.Type

export declare namespace PercentileFraction {
  /**
   * `PercentileFraction` on the wire.
   *
   * @see {@link PercentileFraction} for the schema that checks the percentile fraction supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * Takes a percentile of a property's values in each group, exactly over the objects held.
 *
 * **Details**
 *
 * (the port's cut `approximatePercentile`, renamed because nothing here approximates).
 *
 * **Gotchas**
 *
 * The table computes only the median (0.5); another {@link PercentileFraction} needs a rule for where between two values it falls,
 * which nobody has decided, and is refused.
 *
 * @see {@link PercentileAggregation.Encoded} for the `Percentile` record with `property` and `percentile`
 * @category models
 */
export class PercentileAggregation extends S.Opaque<PercentileAggregation, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Percentile"),
    property: propertyField,
    percentile: PercentileFraction.annotateKey({ description: "Which percentile, from 0 to 1; 0.5 is the median." }),
    ...metricFields
  }).pipe(
    $I.annotate("PercentileAggregation", {
      description: "Takes a percentile of a property's values in each group, exactly over the objects held."
    })
  )
) {}

export declare namespace PercentileAggregation {
  /**
   * `PercentileAggregation` on the wire.
   *
   * @see {@link PercentileAggregation} for the schema that checks the `Percentile` record with `property` and `percentile`
   * @category models
   */
  export interface Encoded {
    readonly type: "Percentile"
    readonly property: PropertySelector.Encoded
    readonly percentile: number
    readonly name?: MetricName.Encoded
    readonly direction?: OrderDirection.Encoded
  }
}

/**
 * One metric to compute over each group of objects.
 *
 * **Details**
 *
 * The `type` tag selects a metric from {@link AggregationKind}. An {@link AggregateRequest} lists
 * the metrics to compute in its `aggregations` field.
 *
 * @see {@link Aggregation.Encoded} for the input alternatives including `CountAggregation.Encoded` and `SumAggregation.Encoded`
 * @category models
 */
export const Aggregation = AggregationKind.mapMembers(() =>
  Tuple.make(
    CountAggregation,
    SumAggregation,
    AverageAggregation,
    MinAggregation,
    MaxAggregation,
    ExactDistinctAggregation,
    FilledAggregation,
    PercentileAggregation
  )
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("Aggregation", { description: "One metric to compute over each group of objects." })
)

export type Aggregation = typeof Aggregation.Type

export declare namespace Aggregation {
  /**
   * `Aggregation` on the wire.
   *
   * @see {@link Aggregation} for the schema that distinguishes the cases including `CountAggregation.Encoded` and `SumAggregation.Encoded`
   * @category models
   */
  export type Encoded =
    | CountAggregation.Encoded
    | SumAggregation.Encoded
    | AverageAggregation.Encoded
    | MinAggregation.Encoded
    | MaxAggregation.Encoded
    | ExactDistinctAggregation.Encoded
    | FilledAggregation.Encoded
    | PercentileAggregation.Encoded
}

// -----------------------------------------------------------------------------
// Group-bys
// -----------------------------------------------------------------------------

/**
 * The value an exact grouping files null property values under, always text.
 *
 * **Details**
 *
 * The value an {@link ExactGrouping} files null property values under: text, whatever the property's type.
 *
 * The wire types this field `string` for every property type, so a numeric or
 * boolean default is written out by the caller (`"0"`, `"false"`). `Type` and
 * `Encoded` are both text and the codec round-trips exactly.
 *
 * **Example** (State a numeric default as text)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { GroupDefaultValue } from "@beep/table-schema/Aggregation"
 *
 * const isDefault = S.is(GroupDefaultValue)
 * const verdicts = [isDefault("0"), isDefault("unknown"), isDefault(0), isDefault(false)]
 * verdicts // => [true, true, false, false]
 * ```
 *
 * @see {@link GroupDefaultValue.Encoded} for the group default value supplied as a string
 * @category models
 */
export const GroupDefaultValue = S.String.pipe(
  $I.annotate("GroupDefaultValue", {
    description: "The value an exact grouping files null property values under, always text."
  })
)

export type GroupDefaultValue = typeof GroupDefaultValue.Type

export declare namespace GroupDefaultValue {
  /**
   * `GroupDefaultValue` on the wire.
   *
   * @see {@link GroupDefaultValue} for the schema that checks the group default value supplied as a string
   * @category models
   */
  export type Encoded = string
}

const exactFields = {
  maxGroupCount: S.OptionFromOptionalKey(CountOfAtLeastOne).pipe(
    S.withConstructorDefault(Effect.succeedNone),
    S.annotateKey({ description: "Largest number of groups to return; the platform's own limit applies when absent." })
  ),
  defaultValue: S.OptionFromOptionalKey(GroupDefaultValue).pipe(
    S.withConstructorDefault(Effect.succeedNone),
    S.annotateKey({ description: "Value that null property values are grouped under, instead of being left out." })
  ),
  includeNullValues: S.OptionFromOptionalKey(S.Boolean).pipe(
    S.withConstructorDefault(Effect.succeedNone),
    S.annotateKey({ description: "Whether objects with a null property value form a group of their own." })
  )
}

/**
 * Groups objects by the exact value of a property.
 *
 * **Details**
 *
 * By default objects whose property is null fall out of the result. They can
 * instead be filed under a `defaultValue` (a {@link GroupDefaultValue}), or form a null group of their own
 * with `includeNullValues`, but not both: the two answers to "where do nulls
 * go" contradict each other.
 *
 * `defaultValue` and `includeNullValues: true` are never both set.
 *
 * @see {@link ExactGrouping.Encoded} for the `Exact` record with `property` and `maxGroupCount`
 * @category models
 */
export class ExactGrouping extends S.Opaque<ExactGrouping, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Exact"), property: propertyField, ...exactFields })
    .check(
      S.makeFilter(
        ({ defaultValue, includeNullValues }) => O.isNone(defaultValue) || !O.contains(includeNullValues, true),
        {
          title: "Exclusive null handling",
          description: "An exact grouping that sets a default value or keeps a null group, never both.",
          expected: "an exact grouping that sets a default value or keeps a null group, never both"
        }
      )
    )
    .pipe($I.annotate("ExactGrouping", { description: "Groups objects by the exact value of a property." }))
) {}

export declare namespace ExactGrouping {
  /**
   * `ExactGrouping` on the wire.
   *
   * @see {@link ExactGrouping} for the schema that checks the `Exact` record with `property` and `maxGroupCount`
   * @category models
   */
  export interface Encoded {
    readonly type: "Exact"
    readonly property: PropertySelector.Encoded
    readonly maxGroupCount?: number
    readonly defaultValue?: GroupDefaultValue.Encoded
    readonly includeNullValues?: boolean
  }
}

/**
 * One way to divide objects into groups before aggregating them.
 *
 * **Details**
 *
 * The current case is {@link ExactGrouping}.
 *
 * @see {@link GroupBy.Encoded} for the `ExactGrouping.Encoded` input for GroupBy
 * @category models
 */
export const GroupBy = GroupByKind.mapMembers(() => Tuple.make(ExactGrouping)).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("GroupBy", { description: "One way to divide objects into groups before aggregating them." })
)

export type GroupBy = typeof GroupBy.Type

export declare namespace GroupBy {
  /**
   * `GroupBy` on the wire.
   *
   * @see {@link GroupBy} for the schema that checks the `ExactGrouping.Encoded` input for GroupBy
   * @category models
   */
  export type Encoded = ExactGrouping.Encoded
}

// -----------------------------------------------------------------------------
// Request and response envelopes
// -----------------------------------------------------------------------------

const ordersTheResult = (aggregations: ReadonlyArray<Aggregation>): boolean =>
  A.some(aggregations, (aggregation) => O.isSome(aggregation.direction))

const keepsNullGroup = GroupBy.match({
  Exact: ({ includeNullValues }) => O.contains(includeNullValues, true)
})

/**
 * The two rules that tie the metrics that order a result to the groupings of the same request.
 *
 * **Details**
 *
 * Sorting result groups by a metric is only defined when there is at most
 * one grouping, and never when a grouping keeps a null group. The rules read
 * only the metrics and the groupings, so any request envelope that carries
 * both can adopt them with `.check`. They are exported because rebuilding an
 * envelope from another one's fields silently drops struct-level checks.
 *
 * **Example** (Adopt the ordering rules on another envelope)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Aggregation, AggregationOrderingChecks, GroupBy } from "@beep/table-schema/Aggregation"
 * import { count, exact, ordered } from "@beep/table-schema/AggregationBehavior"
 * import { PropertyApiName } from "@beep/table-schema/Identifier"
 *
 * const Envelope = S.Struct({
 *   aggregations: S.Array(Aggregation),
 *   groupBy: S.Array(GroupBy),
 *   objectSet: S.Json,
 * }).check(AggregationOrderingChecks)
 * const byTeam = exact(PropertyApiName.make("team"), {})
 * const byOffice = exact(PropertyApiName.make("office"), {})
 * const largestFirst = ordered(count(), "Desc")
 * const isEnvelope = S.is(Envelope)
 * const verdicts = [
 *   isEnvelope({ aggregations: [largestFirst], groupBy: [byTeam], objectSet: null }),
 *   isEnvelope({ aggregations: [largestFirst], groupBy: [byTeam, byOffice], objectSet: null }),
 * ]
 * verdicts // => [true, false]
 * ```
 *
 * @category predicates
 */
export const AggregationOrderingChecks = S.makeFilterGroup<{
  readonly aggregations: ReadonlyArray<Aggregation>
  readonly groupBy: ReadonlyArray<GroupBy>
}>(
  [
    S.makeFilter(({ aggregations, groupBy }) => groupBy.length <= 1 || !ordersTheResult(aggregations), {
      title: "Ordered by a single grouping",
      description: "An aggregation that sorts its result by a metric and has at most one grouping.",
      expected: "a request whose ordering metric comes with at most one grouping"
    }),
    S.makeFilter(({ aggregations, groupBy }) => !A.some(groupBy, keepsNullGroup) || !ordersTheResult(aggregations), {
      title: "Ordered without a null group",
      description: "An aggregation that sorts its result by a metric and keeps no null group.",
      expected: "a request whose ordering metric comes with no grouping that keeps a null group"
    })
  ],
  {
    title: "Aggregation ordering",
    description: "An aggregation whose ordering metrics are compatible with its groupings."
  }
)

/**
 * Body of an aggregation over the objects of one object type.
 *
 * **Details**
 *
 * An {@link Aggregation} can order the result only when the request has at most one {@link GroupBy} entry.
 *
 * A metric never orders the result when a grouping keeps a null group.
 * {@link AggregationOrderingChecks} applies both rules.
 *
 * @see {@link AggregateRequest.Encoded} for fields such as `aggregations` and `where`
 * @category models
 */
export class AggregateRequest extends S.Opaque<AggregateRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    aggregations: S.Array(Aggregation).annotateKey({ description: "The metrics to compute for each group." }),
    where: S.OptionFromOptionalKey(ObjectFilter).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Filter that narrows the objects before they are grouped and aggregated." })
    ),
    groupBy: S.Array(GroupBy).pipe(
      S.withConstructorDefault(Effect.succeed(A.empty<GroupBy>())),
      S.annotateKey({ description: "The groupings, outermost first; none aggregates every object into one row." })
    )
  })
    .check(AggregationOrderingChecks)
    .pipe(
      $I.annotate("AggregateRequest", {
        description: "Body of an aggregation over the objects of one object type."
      })
    )
) {}

export declare namespace AggregateRequest {
  /**
   * `AggregateRequest` on the wire.
   *
   * @see {@link AggregateRequest} for the schema that checks fields such as `aggregations` and `where`
   * @category models
   */
  export interface Encoded {
    readonly aggregations: ReadonlyArray<Aggregation.Encoded>
    readonly where?: ObjectFilter.Encoded
    readonly groupBy: ReadonlyArray<GroupBy.Encoded>
  }
}

/**
 * The value of one metric in one aggregation result row.
 *
 * **Details**
 *
 * The {@link MetricName} identifies this value within an {@link AggregationRow}.
 *
 * The value is absent when there was nothing to compute it from, for example
 * the minimum of an empty group. Its type depends on the metric and on the
 * property, which this envelope does not know, so it is JSON.
 *
 * @see {@link MetricResult.Encoded} for the `name` and `value` fields
 * @category models
 */
export class MetricResult extends S.Opaque<MetricResult, { readonly brand: unique symbol }>()(
  S.Struct({
    name: MetricName.annotateKey({ description: "The name the request gave the metric, or the platform's default." }),
    value: S.OptionFromOptionalKey(S.Json).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "The computed value; absent when there was nothing to compute it from." })
    )
  }).pipe($I.annotate("MetricResult", { description: "The value of one metric in one aggregation result row." }))
) {}

export declare namespace MetricResult {
  /**
   * `MetricResult` on the wire.
   *
   * @see {@link MetricResult} for the schema that checks the `name` and `value` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly value?: S.Json
  }
}

/**
 * One row of an aggregation result: a group of objects and the metrics computed over it.
 *
 * **Details**
 *
 * Each {@link GroupKey} names a grouping property. Each {@link MetricResult} records a named metric.
 *
 * @see {@link AggregationRow.Encoded} for the `group` and `metrics` fields
 * @category models
 */
export class AggregationRow extends S.Opaque<AggregationRow, { readonly brand: unique symbol }>()(
  S.Struct({
    group: S.Record(GroupKey, S.Json).annotateKey({
      description: "The value that identifies the group, per grouping of the request."
    }),
    metrics: S.Array(MetricResult).annotateKey({ description: "The metrics computed over the group, by name." })
  }).pipe(
    $I.annotate("AggregationRow", {
      description: "One row of an aggregation result: a group of objects and the metrics computed over it."
    })
  )
) {}

export declare namespace AggregationRow {
  /**
   * `AggregationRow` on the wire.
   *
   * @see {@link AggregationRow} for the schema that checks the `group` and `metrics` fields
   * @category models
   */
  export interface Encoded {
    readonly group: { readonly [x: string]: S.Json }
    readonly metrics: readonly MetricResult.Encoded[]
  }
}

/**
 * What an aggregation returns: one row per group.
 *
 * **Details**
 *
 * Each {@link AggregationRow} pairs a group with its calculated metrics.
 *
 * @see {@link AggregateResponse.Encoded} for the `excludedItems` and `data` fields
 * @category models
 */
export class AggregateResponse extends S.Opaque<AggregateResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    excludedItems: S.OptionFromOptionalKey(S.Int.check(S.isGreaterThanOrEqualTo(0))).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "How many objects were left out of the result, when the platform reports it." })
    ),
    data: S.Array(AggregationRow).annotateKey({ description: "One row per group; a single row without groupings." })
  }).pipe(
    $I.annotate("AggregateResponse", {
      description: "What an aggregation returns: one row per group."
    })
  )
) {}

export declare namespace AggregateResponse {
  /**
   * `AggregateResponse` on the wire.
   *
   * @see {@link AggregateResponse} for the schema that checks the `excludedItems` and `data` fields
   * @category models
   */
  export interface Encoded {
    readonly excludedItems?: number
    readonly data: ReadonlyArray<AggregationRow.Encoded>
  }
}

// -----------------------------------------------------------------------------
// Metric keys and the regrouped view of a row
// -----------------------------------------------------------------------------

const MetricKeyKind = LiteralKit(["Count", "Property"])

/**
 * Identifies the object count among a row's metrics.
 *
 * **Details**
 *
 * The other {@link MetricKey} case, {@link PropertyMetricKey}, identifies a metric on one property.
 *
 * @see {@link CountKey.Encoded} for the `Count` type tag
 * @category models
 */
export class CountKey extends S.Opaque<CountKey, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Count") }).pipe(
    $I.annotate("CountKey", { description: "Identifies the object count among a row's metrics." })
  )
) {}

export declare namespace CountKey {
  /**
   * `CountKey` on the wire.
   *
   * @see {@link CountKey} for the schema that checks the `Count` type tag
   * @category models
   */
  export interface Encoded {
    readonly type: "Count"
  }
}

/**
 * Identifies one metric of one property among a row's metrics.
 *
 * **Details**
 *
 * The {@link PropertyMetricKind} selects the calculation. The other {@link MetricKey} case, {@link CountKey}, counts objects.
 *
 * @see {@link PropertyMetricKey.Encoded} for the `Property` record with `property` and `metric`
 * @category models
 */
export class PropertyMetricKey extends S.Opaque<PropertyMetricKey, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Property"),
    property: PropertyApiName.annotateKey({ description: "The property the metric was computed from." }),
    metric: PropertyMetricKind.annotateKey({ description: "Which metric of the property." })
  }).pipe(
    $I.annotate("PropertyMetricKey", {
      description: "Identifies one metric of one property among a row's metrics."
    })
  )
) {}

export declare namespace PropertyMetricKey {
  /**
   * `PropertyMetricKey` on the wire.
   *
   * @see {@link PropertyMetricKey} for the schema that checks the `Property` record with `property` and `metric`
   * @category models
   */
  export interface Encoded {
    readonly type: "Property"
    readonly property: PropertyApiName.Encoded
    readonly metric: PropertyMetricKind.Encoded
  }
}

/**
 * What a conventionally named metric stands for: the object count, or one metric of one property.
 *
 * **Details**
 *
 * Use {@link CountKey} for the object count and {@link PropertyMetricKey} for a calculation on a property.
 *
 * **Example** (Describe a metric key)
 *
 * ```ts
 * import { MetricKey, PropertyMetricKey } from "@beep/table-schema/Aggregation"
 * import { PropertyApiName } from "@beep/table-schema/Identifier"
 *
 * const describe = MetricKey.match({
 *   Count: () => "number of objects",
 *   Property: ({ property, metric }) => `${metric} of ${property}`,
 * })
 * const key = PropertyMetricKey.make({ property: PropertyApiName.make("salary"), metric: "Avg" })
 * describe(key) // => "Avg of salary"
 * ```
 *
 * @see {@link MetricKey.Encoded} for the input alternatives `CountKey.Encoded` and `PropertyMetricKey.Encoded`
 * @category models
 */
export const MetricKey = MetricKeyKind.mapMembers(() => Tuple.make(CountKey, PropertyMetricKey)).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("MetricKey", {
    description: "What a conventionally named metric stands for: the object count, or one metric of one property."
  })
)

export type MetricKey = typeof MetricKey.Type

export declare namespace MetricKey {
  /**
   * `MetricKey` on the wire.
   *
   * @see {@link MetricKey} for the schema that distinguishes the cases `CountKey.Encoded` and `PropertyMetricKey.Encoded`
   * @category models
   */
  export type Encoded = CountKey.Encoded | PropertyMetricKey.Encoded
}

/**
 * The metrics computed from one property in one aggregation result row.
 *
 * **Details**
 *
 * One optional field per {@link PropertyMetricKind}, present when the row carried that metric for the property.
 *
 * @see {@link PropertyMetricValues.Encoded} for fields such as `Sum` and `Avg`
 * @category models
 */
export class PropertyMetricValues extends S.Opaque<PropertyMetricValues, { readonly brand: unique symbol }>()(
  S.Struct(
    R.map(PropertyMetricKind.Enum, () =>
      S.OptionFromOptionalKey(S.Json).pipe(
        S.withConstructorDefault(Effect.succeedNone),
        S.annotateKey({ description: "Value of this metric, when the row carried one." })
      )
    )
  ).pipe(
    $I.annotate("PropertyMetricValues", {
      description: "The metrics computed from one property in one aggregation result row."
    })
  )
) {}

export declare namespace PropertyMetricValues {
  /**
   * `PropertyMetricValues` on the wire.
   *
   * @see {@link PropertyMetricValues} for the schema that checks fields such as `Sum` and `Avg`
   * @category models
   */
  export interface Encoded {
    readonly Sum?: S.Json
    readonly Avg?: S.Json
    readonly Min?: S.Json
    readonly Max?: S.Json
    readonly ExactDistinct?: S.Json
    readonly Filled?: S.Json
    readonly Percentile?: S.Json
  }
}

/**
 * A result row's metrics, regrouped into a lookup by property and metric.
 *
 * **Details**
 *
 * An {@link AggregationRow}'s metrics, regrouped from a flat list of {@link MetricResult} values into a lookup with one {@link PropertyMetricValues} record per property.
 *
 * @see {@link MetricLookup.Encoded} for fields such as `properties` and `aliased`
 * @category models
 */
export class MetricLookup extends S.Opaque<MetricLookup, { readonly brand: unique symbol }>()(
  S.Struct({
    count: S.OptionFromOptionalKey(S.Json).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "The object count, when the row carried one." })
    ),
    properties: S.Record(PropertyApiName, PropertyMetricValues).pipe(
      S.withConstructorDefault(Effect.succeed(R.empty<PropertyApiName, PropertyMetricValues>())),
      S.annotateKey({ description: "Conventionally named metrics, by property and then by metric." })
    ),
    aliased: S.Record(MetricName, S.Json).pipe(
      S.withConstructorDefault(Effect.succeed(R.empty<MetricName, S.Json>())),
      S.annotateKey({ description: "Metrics whose names do not follow the convention, under their own names." })
    )
  }).pipe(
    $I.annotate("MetricLookup", {
      description: "A result row's metrics, regrouped into a lookup by property and metric."
    })
  )
) {}

export declare namespace MetricLookup {
  /**
   * `MetricLookup` on the wire.
   *
   * @see {@link MetricLookup} for the schema that checks fields such as `properties` and `aliased`
   * @category models
   */
  export interface Encoded {
    readonly properties: { readonly [x: string]: PropertyMetricValues.Encoded }
    readonly aliased: { readonly [x: string]: S.Json }
    readonly count?: S.Json
  }
}
