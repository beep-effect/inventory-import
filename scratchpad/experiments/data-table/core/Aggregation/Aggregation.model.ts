import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

/**
 * Aggregations: what to compute over a set of objects, how to bucket the objects first, and what comes back.
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { ObjectFilter } from "../Filter/Filter.model.ts"
import { PropertyApiName } from "../Identifier/Identifier.model.ts"
import { PropertySelector } from "../Property/Property.model.ts"

// -----------------------------------------------------------------------------
// Literal domains
// -----------------------------------------------------------------------------

/**
 * Direction in which result groups are sorted by a metric.
 *
 * **Details**
 *
 * The wire has no "unordered" literal: a metric that does not order the
 * result simply omits its direction, which is `None` here.
 *
 * @category models
 * @since 0.0.0
 */
export const OrderDirection = LiteralKit(["Asc", "Desc"]).pipe(
  $I.annotate("OrderDirection", {
    description: "Direction in which result groups are sorted by a metric: smallest first or largest first."
  })
)

/**
 * Runtime type of {@link OrderDirection}.
 *
 * @category models
 * @since 0.0.0
 */
export type OrderDirection = typeof OrderDirection.Type

/**
 * Companion namespace for {@link OrderDirection}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace OrderDirection {
  /**
   * Encoded form of {@link OrderDirection}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof OrderDirection.Encoded
}

/**
 * Every metric an aggregation can compute, by its wire tag.
 *
 * **Example** (Separate the metrics that read a property)
 *
 * ```ts import.meta.vitest name="Separate the metrics that read a property"
 * import { AggregationKind, PropertyMetricKind } from "./index.ts"
 *
 * const sizes = [AggregationKind.literals.length, PropertyMetricKind.literals.length]
 * sizes // => [8, 7]
 * ```
 *
 * @category models
 * @since 0.0.0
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

/**
 * Runtime type of {@link AggregationKind}.
 *
 * @category models
 * @since 0.0.0
 */
export type AggregationKind = typeof AggregationKind.Type

/**
 * Companion namespace for {@link AggregationKind}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace AggregationKind {
  /**
   * Encoded form of {@link AggregationKind}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof AggregationKind.Encoded
}

/**
 * The metrics that are computed from one property's values: every metric except the object count.
 *
 * **Example** (Tell a property metric from the count)
 *
 * ```ts import.meta.vitest name="Tell a property metric from the count"
 * import * as S from "effect/Schema"
 * import { PropertyMetricKind } from "./index.ts"
 *
 * const isPropertyMetric = S.is(PropertyMetricKind)
 * const verdicts = [isPropertyMetric("Avg"), isPropertyMetric("Count")]
 * verdicts // => [true, false]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const PropertyMetricKind = AggregationKind.omit(["Count"]).pipe(
  $I.annotate("PropertyMetricKind", {
    description: "Metrics computed from the values of one property, as opposed to counting objects."
  })
)

/**
 * Runtime type of {@link PropertyMetricKind}.
 *
 * @category models
 * @since 0.0.0
 */
export type PropertyMetricKind = typeof PropertyMetricKind.Type

/**
 * Companion namespace for {@link PropertyMetricKind}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace PropertyMetricKind {
  /**
   * Encoded form of {@link PropertyMetricKind}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof PropertyMetricKind.Encoded
}

/**
 * Every way to divide objects into groups before aggregating, by its wire tag.
 *
 * @category models
 * @since 0.0.0
 */
export const GroupByKind = LiteralKit(["Exact"]).pipe(
  $I.annotate("GroupByKind", {
    description: "Every way to divide objects into groups before aggregating them."
  })
)

/**
 * Runtime type of {@link GroupByKind}.
 *
 * @category models
 * @since 0.0.0
 */
export type GroupByKind = typeof GroupByKind.Type

/**
 * Companion namespace for {@link GroupByKind}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace GroupByKind {
  /**
   * Encoded form of {@link GroupByKind}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof GroupByKind.Encoded
}

// -----------------------------------------------------------------------------
// Names and small values
// -----------------------------------------------------------------------------

/**
 * The name under which a metric's value comes back in each result row.
 *
 * @category identifiers
 * @since 0.0.0
 */
export const MetricName = S.NonEmptyString.pipe(
  S.brand("MetricName"),
  $I.annotate("MetricName", {
    description: "The name under which a metric's value comes back in each aggregation result row."
  })
)

/**
 * Runtime type of {@link MetricName}.
 *
 * @category identifiers
 * @since 0.0.0
 */
export type MetricName = typeof MetricName.Type

/**
 * Companion namespace for {@link MetricName}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace MetricName {
  /**
   * Encoded form of {@link MetricName}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof MetricName.Encoded
}

/**
 * Key of one grouping in a result row's `group` record: the name of the property the row was grouped by.
 *
 * @category identifiers
 * @since 0.0.0
 */
export const GroupKey = S.NonEmptyString.pipe(
  S.brand("GroupKey"),
  $I.annotate("GroupKey", {
    description: "Key of one grouping in an aggregation result row, naming the property the row was grouped by."
  })
)

/**
 * Runtime type of {@link GroupKey}.
 *
 * @category identifiers
 * @since 0.0.0
 */
export type GroupKey = typeof GroupKey.Type

/**
 * Companion namespace for {@link GroupKey}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace GroupKey {
  /**
   * Encoded form of {@link GroupKey}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof GroupKey.Encoded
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
 * @category models
 * @since 0.0.0
 */
export class CountAggregation extends S.Opaque<CountAggregation, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Count"), ...metricFields }).pipe(
    $I.annotate("CountAggregation", { description: "Counts the objects in each group." })
  )
) {}

/**
 * Companion namespace for {@link CountAggregation}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace CountAggregation {
  /**
   * Encoded form of {@link CountAggregation}.
   *
   * @category type-level
   * @since 0.0.0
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
 * @category models
 * @since 0.0.0
 */
export class SumAggregation extends S.Opaque<SumAggregation, { readonly brand: unique symbol }>()(
  propertyMetric("Sum").pipe(
    $I.annotate("SumAggregation", { description: "Adds up a numeric property over each group." })
  )
) {}

/**
 * Companion namespace for {@link SumAggregation}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace SumAggregation {
  /**
   * Encoded form of {@link SumAggregation}.
   *
   * @category type-level
   * @since 0.0.0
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
 * @category models
 * @since 0.0.0
 */
export class AverageAggregation extends S.Opaque<AverageAggregation, { readonly brand: unique symbol }>()(
  propertyMetric("Avg").pipe(
    $I.annotate("AverageAggregation", { description: "Averages a numeric property over each group." })
  )
) {}

/**
 * Companion namespace for {@link AverageAggregation}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace AverageAggregation {
  /**
   * Encoded form of {@link AverageAggregation}.
   *
   * @category type-level
   * @since 0.0.0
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
 * @category models
 * @since 0.0.0
 */
export class MinAggregation extends S.Opaque<MinAggregation, { readonly brand: unique symbol }>()(
  propertyMetric("Min").pipe(
    $I.annotate("MinAggregation", { description: "Takes the smallest value of a property in each group." })
  )
) {}

/**
 * Companion namespace for {@link MinAggregation}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace MinAggregation {
  /**
   * Encoded form of {@link MinAggregation}.
   *
   * @category type-level
   * @since 0.0.0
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
 * @category models
 * @since 0.0.0
 */
export class MaxAggregation extends S.Opaque<MaxAggregation, { readonly brand: unique symbol }>()(
  propertyMetric("Max").pipe(
    $I.annotate("MaxAggregation", { description: "Takes the largest value of a property in each group." })
  )
) {}

/**
 * Companion namespace for {@link MaxAggregation}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace MaxAggregation {
  /**
   * Encoded form of {@link MaxAggregation}.
   *
   * @category type-level
   * @since 0.0.0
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
 *
 * @category models
 * @since 0.0.0
 */
export class ExactDistinctAggregation extends S.Opaque<ExactDistinctAggregation, { readonly brand: unique symbol }>()(
  propertyMetric("ExactDistinct").pipe(
    $I.annotate("ExactDistinctAggregation", {
      description: "Counts exactly how many distinct values a property takes in each group."
    })
  )
) {}

/**
 * Companion namespace for {@link ExactDistinctAggregation}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ExactDistinctAggregation {
  /**
   * Encoded form of {@link ExactDistinctAggregation}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "ExactDistinct"
    readonly property: PropertySelector.Encoded
    readonly name?: MetricName.Encoded
    readonly direction?: OrderDirection.Encoded
  }
}

/**
 * Counts the objects in each group whose property holds a value: a blank value is not counted.
 *
 * **Details**
 *
 * Not one of OSDK's metrics: the table's totals row says how many rows hold a value ("133 of 155"), which neither
 * the object count nor the distinct count tells.
 *
 * @category models
 */
export class FilledAggregation extends S.Opaque<FilledAggregation, { readonly brand: unique symbol }>()(
  propertyMetric("Filled").pipe(
    $I.annotate("FilledAggregation", {
      description: "Counts the objects in each group whose property holds a value."
    })
  )
) {}

/**
 * Companion namespace for {@link FilledAggregation}.
 *
 * @category type-level
 */
export declare namespace FilledAggregation {
  /**
   * Encoded form of {@link FilledAggregation}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly type: "Filled"
    readonly property: PropertySelector.Encoded
    readonly name?: MetricName.Encoded
    readonly direction?: OrderDirection.Encoded
  }
}

/**
 * A fraction from 0 to 1: which percentile a metric takes (0.5 is the median).
 *
 * @category models
 */
export const PercentileFraction = S.Finite.check(
  S.isBetween(
    { minimum: 0, maximum: 1 },
    { title: "Percentile", description: "A fraction from 0 to 1.", message: "Expected a fraction from 0 to 1" }
  )
).pipe($I.annotate("PercentileFraction", { description: "Which percentile a metric takes, as a fraction from 0 to 1." }))

/**
 * Runtime type of {@link PercentileFraction}.
 *
 * @category models
 */
export type PercentileFraction = typeof PercentileFraction.Type

/**
 * Takes a percentile of a property's values in each group, exactly over the objects held (the port's cut
 * `approximatePercentile`, renamed because nothing here approximates).
 *
 * **Gotchas**
 *
 * The table computes only the median (0.5); another fraction needs a rule for where between two values it falls,
 * which nobody has decided, and is refused.
 *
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

/**
 * Companion namespace for {@link PercentileAggregation}.
 *
 * @category type-level
 */
export declare namespace PercentileAggregation {
  /**
   * Encoded form of {@link PercentileAggregation}.
   *
   * @category type-level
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
 * @category models
 * @since 0.0.0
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

/**
 * Runtime type of {@link Aggregation}.
 *
 * @category models
 * @since 0.0.0
 */
export type Aggregation = typeof Aggregation.Type

/**
 * Companion namespace for {@link Aggregation}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace Aggregation {
  /**
   * Encoded form of {@link Aggregation}.
   *
   * @category type-level
   * @since 0.0.0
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
 * The value an exact grouping files null property values under: text, whatever the property's type.
 *
 * **Details**
 *
 * The wire types this field `string` for every property type, so a numeric or
 * boolean default is written out by the caller (`"0"`, `"false"`). `Type` and
 * `Encoded` are both text and the codec round-trips exactly.
 *
 * **Example** (State a numeric default as text)
 *
 * ```ts import.meta.vitest name="State a numeric default as text"
 * import * as S from "effect/Schema"
 * import { GroupDefaultValue } from "./index.ts"
 *
 * const isDefault = S.is(GroupDefaultValue)
 * const verdicts = [isDefault("0"), isDefault("unknown"), isDefault(0), isDefault(false)]
 * verdicts // => [true, true, false, false]
 * ```
 *
 * @category codecs
 * @since 0.0.0
 */
export const GroupDefaultValue = S.String.pipe(
  $I.annotate("GroupDefaultValue", {
    description: "The value an exact grouping files null property values under, always text."
  })
)

/**
 * Runtime type of {@link GroupDefaultValue}.
 *
 * @category codecs
 * @since 0.0.0
 */
export type GroupDefaultValue = typeof GroupDefaultValue.Type

/**
 * Companion namespace for {@link GroupDefaultValue}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace GroupDefaultValue {
  /**
   * Encoded form of {@link GroupDefaultValue}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof GroupDefaultValue.Encoded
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
 * instead be filed under a `defaultValue`, or form a null group of their own
 * with `includeNullValues`, but not both: the two answers to "where do nulls
 * go" contradict each other.
 *
 * @invariant `defaultValue` and `includeNullValues: true` are never both set.
 * @category models
 * @since 0.0.0
 */
export class ExactGrouping extends S.Opaque<ExactGrouping, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Exact"), property: propertyField, ...exactFields })
    .check(
      S.makeFilter(
        ({ defaultValue, includeNullValues }) => O.isNone(defaultValue) || !O.contains(includeNullValues, true),
        {
          title: "Exclusive null handling",
          description: "An exact grouping that sets a default value or keeps a null group, never both.",
          message: "An exact grouping cannot set both a default value and a null group"
        }
      )
    )
    .pipe($I.annotate("ExactGrouping", { description: "Groups objects by the exact value of a property." }))
) {}

/**
 * Companion namespace for {@link ExactGrouping}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ExactGrouping {
  /**
   * Encoded form of {@link ExactGrouping}.
   *
   * @category type-level
   * @since 0.0.0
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
 * @category models
 * @since 0.0.0
 */
export const GroupBy = GroupByKind.mapMembers(() => Tuple.make(ExactGrouping)).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("GroupBy", { description: "One way to divide objects into groups before aggregating them." })
)

/**
 * Runtime type of {@link GroupBy}.
 *
 * @category models
 * @since 0.0.0
 */
export type GroupBy = typeof GroupBy.Type

/**
 * Companion namespace for {@link GroupBy}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace GroupBy {
  /**
   * Encoded form of {@link GroupBy}.
   *
   * @category type-level
   * @since 0.0.0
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
 * ```ts import.meta.vitest name="Adopt the ordering rules on another envelope"
 * import * as S from "effect/Schema"
 * import {
 *   Aggregation,
 *   AggregationOrderingChecks,
 *   count,
 *   exact,
 *   GroupBy,
 *   ordered,
 * } from "./index.ts"
 * import { PropertyApiName } from "../Identifier/index.ts"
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
 * @category validation
 * @since 0.0.0
 */
export const AggregationOrderingChecks = S.makeFilterGroup<{
  readonly aggregations: ReadonlyArray<Aggregation>
  readonly groupBy: ReadonlyArray<GroupBy>
}>(
  [
    S.makeFilter(
      ({ aggregations, groupBy }) => groupBy.length <= 1 || !ordersTheResult(aggregations),
      {
        title: "Ordered by a single grouping",
        description: "An aggregation that sorts its result by a metric and has at most one grouping.",
        message: "A metric can order the result only when there is at most one grouping"
      }
    ),
    S.makeFilter(
      ({ aggregations, groupBy }) => !A.some(groupBy, keepsNullGroup) || !ordersTheResult(aggregations),
      {
        title: "Ordered without a null group",
        description: "An aggregation that sorts its result by a metric and keeps no null group.",
        message: "A metric cannot order the result when a grouping keeps a null group"
      }
    )
  ],
  {
    title: "Aggregation ordering",
    description: "An aggregation whose ordering metrics are compatible with its groupings."
  }
)

/**
 * Body of an aggregation over the objects of one object type.
 *
 * @invariant A metric orders the result only when there is at most one grouping.
 * @invariant A metric never orders the result when a grouping keeps a null group.
 * @category models
 * @since 0.0.0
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

/**
 * Companion namespace for {@link AggregateRequest}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace AggregateRequest {
  /**
   * Encoded form of {@link AggregateRequest}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly aggregations: ReadonlyArray<Aggregation.Encoded>
    readonly where?: ObjectFilter.Encoded
    readonly groupBy: ReadonlyArray<GroupBy.Encoded>
  }
}

/**
 * The value of one metric in one result row.
 *
 * **Details**
 *
 * The value is absent when there was nothing to compute it from, for example
 * the minimum of an empty group. Its type depends on the metric and on the
 * property, which this envelope does not know, so it is JSON.
 *
 * @category models
 * @since 0.0.0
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

/**
 * Companion namespace for {@link MetricResult}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace MetricResult {
  /**
   * Encoded form of {@link MetricResult}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly name: MetricName.Encoded
    readonly value?: typeof S.Json.Encoded
  }
}

/**
 * One row of an aggregation result: a group of objects and the metrics computed over it.
 *
 * @category models
 * @since 0.0.0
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

/**
 * Companion namespace for {@link AggregationRow}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace AggregationRow {
  /**
   * Encoded form of {@link AggregationRow}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly group: R.ReadonlyRecord<GroupKey.Encoded, typeof S.Json.Encoded>
    readonly metrics: ReadonlyArray<MetricResult.Encoded>
  }
}

/**
 * What an aggregation returns: one row per group.
 *
 * @category models
 * @since 0.0.0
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

/**
 * Companion namespace for {@link AggregateResponse}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace AggregateResponse {
  /**
   * Encoded form of {@link AggregateResponse}.
   *
   * @category type-level
   * @since 0.0.0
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
 * @category models
 * @since 0.0.0
 */
export class CountKey extends S.Opaque<CountKey, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Count") }).pipe(
    $I.annotate("CountKey", { description: "Identifies the object count among a row's metrics." })
  )
) {}

/**
 * Companion namespace for {@link CountKey}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace CountKey {
  /**
   * Encoded form of {@link CountKey}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Count"
  }
}

/**
 * Identifies one metric of one property among a row's metrics.
 *
 * @category models
 * @since 0.0.0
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

/**
 * Companion namespace for {@link PropertyMetricKey}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace PropertyMetricKey {
  /**
   * Encoded form of {@link PropertyMetricKey}.
   *
   * @category type-level
   * @since 0.0.0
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
 * **Example** (Describe a metric key)
 *
 * ```ts import.meta.vitest name="Describe a metric key"
 * import { MetricKey, PropertyMetricKey } from "./index.ts"
 * import { PropertyApiName } from "../Identifier/index.ts"
 *
 * const describe = MetricKey.match({
 *   Count: () => "number of objects",
 *   Property: ({ property, metric }) => `${metric} of ${property}`,
 * })
 * const key = PropertyMetricKey.make({ property: PropertyApiName.make("salary"), metric: "Avg" })
 * describe(key) // => "avg of salary"
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const MetricKey = MetricKeyKind.mapMembers(() => Tuple.make(CountKey, PropertyMetricKey)).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("MetricKey", {
    description: "What a conventionally named metric stands for: the object count, or one metric of one property."
  })
)

/**
 * Runtime type of {@link MetricKey}.
 *
 * @category models
 * @since 0.0.0
 */
export type MetricKey = typeof MetricKey.Type

/**
 * Companion namespace for {@link MetricKey}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace MetricKey {
  /**
   * Encoded form of {@link MetricKey}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = CountKey.Encoded | PropertyMetricKey.Encoded
}

/**
 * The metrics computed from one property in one result row, each present only when the row carried it.
 *
 * @category models
 * @since 0.0.0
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

/**
 * Companion namespace for {@link PropertyMetricValues}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace PropertyMetricValues {
  /**
   * Encoded form of {@link PropertyMetricValues}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly Sum?: typeof S.Json.Encoded
    readonly Avg?: typeof S.Json.Encoded
    readonly Min?: typeof S.Json.Encoded
    readonly Max?: typeof S.Json.Encoded
    readonly ExactDistinct?: typeof S.Json.Encoded
    readonly Filled?: typeof S.Json.Encoded
    readonly Percentile?: typeof S.Json.Encoded
  }
}

/**
 * A result row's metrics, regrouped from a flat list of named values into a lookup by property and metric.
 *
 * @category models
 * @since 0.0.0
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

/**
 * Companion namespace for {@link MetricLookup}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace MetricLookup {
  /**
   * Encoded form of {@link MetricLookup}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly count?: typeof S.Json.Encoded
    readonly properties: R.ReadonlyRecord<PropertyApiName.Encoded, PropertyMetricValues.Encoded>
    readonly aliased: R.ReadonlyRecord<MetricName.Encoded, typeof S.Json.Encoded>
  }
}
