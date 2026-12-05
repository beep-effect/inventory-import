import * as A from "effect/Array"
import { dual, flow } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

/**
 * Which aggregations make sense for which property types, and the check that holds a request to it.
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { AggregationKind } from "./Aggregation.model.ts"
import { Aggregation, GroupBy, GroupByKind, PropertyMetricKind } from "./Aggregation.model.ts"
import { PropertyTypeKind } from "./DataType.values.ts"
import type { PropertyApiName } from "./Identifier.model.ts"
import { selectedType } from "./Property.behavior.ts"
import type { PropertyDefinition } from "./Property.model.ts"
import { PropertySelector, PropertyType } from "./Property.model.ts"
import { $I } from "./internal/identity.ts"

// -----------------------------------------------------------------------------
// Property type -> metrics
// -----------------------------------------------------------------------------

// Each row keeps its literals (`as const`), so a type can read which metrics and groupings a tag allows. A row's order
// is the order the totals row's menu lists them in: how many hold a value and how many distinct values first, then
// what reads the values. Filled is on every type (any value can be there or not); the percentile (the median) on the
// numbers, as the port has it, and on days (ruled for the table's median, decision the-median-of-an-even-count).
const distinctCounts = ["Filled", "ExactDistinct"] as const

const dayMetrics = ["Filled", "ExactDistinct", "Min", "Max", "Percentile"] as const

// PT7: a Timestamp has no median, as the port's percentile policy reads numbers only and
// explorations/data-table/decisions/2026-12-04-thirteen-types-every-format-and-metric.md takes each type's metrics from
// that policy; days were ruled in by decisions/2026-12-04-the-median-of-an-even-count.md. Not asked.
const instantMetrics = ["Filled", "ExactDistinct", "Min", "Max"] as const

const numericMetrics = ["Filled", "ExactDistinct", "Sum", "Avg", "Min", "Max", "Percentile"] as const

/**
 * The metrics that can be computed from a property of each type.
 *
 * **Example** (Look up the metrics of a type tag)
 *
 * ```ts import.meta.vitest name="Look up the metrics of a type tag"
 * import { allowedMetrics } from "./Aggregation.policy.ts"
 *
 * const facts = [allowedMetrics.Timestamp, allowedMetrics.String]
 * facts // => [["Filled", "ExactDistinct", "Min", "Max"], ["Filled", "ExactDistinct"]]
 * ```
 *
 * @category policies
 * @since 0.0.0
 */
export const allowedMetrics = {
  Boolean: distinctCounts,
  Byte: numericMetrics,
  Short: numericMetrics,
  Integer: numericMetrics,
  Long: numericMetrics,
  Float: numericMetrics,
  Double: numericMetrics,
  Decimal: numericMetrics,
  String: distinctCounts,
  Date: dayMetrics,
  Timestamp: instantMetrics,
  Array: distinctCounts,
  Struct: distinctCounts
} as const satisfies { readonly [Kind in PropertyTypeKind]: ReadonlyArray<PropertyMetricKind> }

/**
 * The metrics a tag allows, as a type: read from {@link allowedMetrics}.
 *
 * @category type-level
 * @since 0.0.0
 */
export type MetricOf<T extends PropertyTypeKind> = (typeof allowedMetrics)[T][number]

/**
 * The metrics that can be computed from a property of the given type, looking through arrays to their elements.
 *
 * **Example** (Read the metrics of an array of integers)
 *
 * ```ts import.meta.vitest name="Read the metrics of an array of integers"
 * import * as A from "effect/Array"
 * import { metricsFor } from "./Aggregation.policy.ts"
 * import { IntegerType, StringType } from "./DataType.model.ts"
 * import { ArrayType } from "./Property.model.ts"
 *
 * const scores = ArrayType.make({ elementType: IntegerType.make({}) })
 * const facts = [A.contains(metricsFor(scores), "Sum"), A.contains(metricsFor(StringType.make({})), "Sum")]
 * facts // => [true, false]
 * ```
 *
 * @category projections
 * @since 0.0.0
 */
export const metricsFor = (type: PropertyType): ReadonlyArray<PropertyMetricKind> =>
  PropertyType.matchOrElse(
    type,
    { Array: ({ elementType }) => metricsFor(elementType) },
    (other) => allowedMetrics[other.type]
  )

// -----------------------------------------------------------------------------
// Property type -> groupings
// -----------------------------------------------------------------------------

const noGroupings = [] as const

const exactOnly = ["Exact"] as const

/**
 * The ways objects can be grouped by a property of each type.
 *
 * @category policies
 * @since 0.0.0
 */
export const allowedGroupings = {
  Boolean: exactOnly,
  Byte: exactOnly,
  Short: exactOnly,
  Integer: exactOnly,
  Long: exactOnly,
  Float: exactOnly,
  Double: exactOnly,
  Decimal: exactOnly,
  String: exactOnly,
  Date: exactOnly,
  Timestamp: exactOnly,
  Array: noGroupings,
  Struct: noGroupings
} as const satisfies { readonly [Kind in PropertyTypeKind]: ReadonlyArray<GroupByKind> }

/**
 * The groupings a tag allows, as a type: read from {@link allowedGroupings}.
 *
 * @category type-level
 * @since 0.0.0
 */
export type GroupingOf<T extends PropertyTypeKind> = (typeof allowedGroupings)[T][number]

/**
 * The ways objects can be grouped by a property of the given type, looking through arrays to their elements.
 *
 * **Example** (Read the groupings of an array of strings)
 *
 * ```ts import.meta.vitest name="Read the groupings of an array of strings"
 * import { groupingsFor } from "./Aggregation.policy.ts"
 * import { StringType } from "./DataType.model.ts"
 * import { ArrayType } from "./Property.model.ts"
 *
 * const tags = ArrayType.make({ elementType: StringType.make({}) })
 * groupingsFor(tags) // => ["Exact"]
 * ```
 *
 * @category projections
 * @since 0.0.0
 */
export const groupingsFor = (type: PropertyType): ReadonlyArray<GroupByKind> =>
  PropertyType.matchOrElse(
    type,
    { Array: ({ elementType }) => groupingsFor(elementType) },
    (other) => allowedGroupings[other.type]
  )

/**
 * What kind of value a metric produces, relative to the property it reads.
 *
 * **Details**
 *
 * `integer` is a whole number whatever the property; `numeric` is a number
 * whatever the property's own numeric type; `sameAsProperty` is a value of
 * the property's own type.
 *
 * **Example** (Describe a result kind)
 *
 * ```ts import.meta.vitest name="Describe a result kind"
 * import { MetricResultKind } from "./Aggregation.policy.ts"
 *
 * const describe = MetricResultKind.match({
 *   integer: () => "a whole number",
 *   numeric: () => "a number",
 *   sameAsProperty: () => "a value of the property's own type",
 * })
 * describe("SameAsProperty") // => "a value of the property's own type"
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const MetricResultKind = LiteralKit(["Integer", "Numeric", "SameAsProperty"]).pipe(
  $I.annotate("MetricResultKind", {
    description: "What kind of value a metric produces, relative to the property it reads."
  })
)

/**
 * Runtime type of {@link MetricResultKind}.
 *
 * @category models
 * @since 0.0.0
 */
export type MetricResultKind = typeof MetricResultKind.Type

/**
 * Companion namespace for {@link MetricResultKind}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace MetricResultKind {
  /**
   * Encoded form of {@link MetricResultKind}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof MetricResultKind.Encoded
}

/**
 * The kind of value each metric produces.
 *
 * **Example** (Tell which metrics keep the property's type)
 *
 * ```ts import.meta.vitest name="Tell which metrics keep the property's type"
 * import { metricResultKind } from "./Aggregation.policy.ts"
 *
 * const facts = [metricResultKind.count, metricResultKind.avg, metricResultKind.max]
 * facts // => ["Integer", "Numeric", "SameAsProperty"]
 * ```
 *
 * @category policies
 * @since 0.0.0
 */
export const metricResultKind: { readonly [Metric in AggregationKind]: MetricResultKind } = {
  Count: "Integer",
  Sum: "Numeric",
  Avg: "Numeric",
  Min: "SameAsProperty",
  Max: "SameAsProperty",
  ExactDistinct: "Integer",
  Filled: "Integer",
  // A percentile of whole numbers can fall between two of them (the median of 1 and 2 is 1.5); of days, it is a day.
  Percentile: "Numeric"
}

// -----------------------------------------------------------------------------
// Violations
// -----------------------------------------------------------------------------

const AggregationViolationKind = LiteralKit(["UnknownProperty", "MetricNotAllowed", "GroupingNotAllowed"])

/**
 * A metric or a grouping reads a property, or a struct field, that the object type does not declare.
 *
 * @category models
 * @since 0.0.0
 */
export class UnknownAggregatedProperty extends S.Opaque<UnknownAggregatedProperty, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("UnknownProperty"),
    operation: S.Union([PropertyMetricKind, GroupByKind]).annotateKey({
      description: "The metric or the grouping that reads the property."
    }),
    property: PropertySelector.annotateKey({ description: "Selector that resolves to nothing." })
  }).pipe(
    $I.annotate("UnknownAggregatedProperty", {
      description: "A metric or a grouping reads a property, or a struct field, that the object type does not declare."
    })
  )
) {}

/**
 * Companion namespace for {@link UnknownAggregatedProperty}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace UnknownAggregatedProperty {
  /**
   * Encoded form of {@link UnknownAggregatedProperty}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "UnknownProperty"
    readonly operation: PropertyMetricKind.Encoded | GroupByKind.Encoded
    readonly property: PropertySelector.Encoded
  }
}

/**
 * A request computes a metric that the property's type does not admit, such as the sum of a string.
 *
 * @category models
 * @since 0.0.0
 */
export class MetricNotAllowed extends S.Opaque<MetricNotAllowed, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("MetricNotAllowed"),
    metric: PropertyMetricKind.annotateKey({ description: "The offending metric." }),
    property: PropertySelector.annotateKey({ description: "Selector of the property the metric reads." }),
    propertyType: PropertyTypeKind.annotateKey({ description: "Type tag of that property." }),
    allowed: S.Array(PropertyMetricKind).annotateKey({ description: "Metrics the property's type admits." })
  }).pipe(
    $I.annotate("MetricNotAllowed", {
      description: "A request computes a metric that the property's type does not admit."
    })
  )
) {}

/**
 * Companion namespace for {@link MetricNotAllowed}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace MetricNotAllowed {
  /**
   * Encoded form of {@link MetricNotAllowed}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "MetricNotAllowed"
    readonly metric: PropertyMetricKind.Encoded
    readonly property: PropertySelector.Encoded
    readonly propertyType: PropertyTypeKind.Encoded
    readonly allowed: ReadonlyArray<PropertyMetricKind.Encoded>
  }
}

/**
 * A request groups by a property in a way its type does not admit, such as exact grouping on a struct.
 *
 * @category models
 * @since 0.0.0
 */
export class GroupingNotAllowed extends S.Opaque<GroupingNotAllowed, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("GroupingNotAllowed"),
    grouping: GroupByKind.annotateKey({ description: "The offending way of grouping." }),
    property: PropertySelector.annotateKey({ description: "Selector of the property the grouping reads." }),
    propertyType: PropertyTypeKind.annotateKey({ description: "Type tag of that property." }),
    allowed: S.Array(GroupByKind).annotateKey({ description: "Ways of grouping the property's type admits." })
  }).pipe(
    $I.annotate("GroupingNotAllowed", {
      description: "A request groups by a property in a way its type does not admit."
    })
  )
) {}

/**
 * Companion namespace for {@link GroupingNotAllowed}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace GroupingNotAllowed {
  /**
   * Encoded form of {@link GroupingNotAllowed}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "GroupingNotAllowed"
    readonly grouping: GroupByKind.Encoded
    readonly property: PropertySelector.Encoded
    readonly propertyType: PropertyTypeKind.Encoded
    readonly allowed: ReadonlyArray<GroupByKind.Encoded>
  }
}

/**
 * One way an aggregation request can disagree with the object type it is meant for.
 *
 * **Example** (Explain a violation in words)
 *
 * ```ts import.meta.vitest name="Explain a violation in words"
 * import { AggregationViolation, MetricNotAllowed } from "./Aggregation.policy.ts"
 * import { PropertyApiName } from "./Identifier.model.ts"
 * import { PropertyByName } from "./Property.model.ts"
 *
 * const explain = AggregationViolation.match({
 *   unknownProperty: ({ operation }) => `${operation} reads an undeclared property`,
 *   metricNotAllowed: ({ metric, propertyType }) => `${metric} does not apply to ${propertyType}`,
 *   groupingNotAllowed: ({ grouping, propertyType }) => `${propertyType} cannot be grouped by ${grouping}`,
 *   durationUnitNotAllowed: ({ unit, propertyType }) => `a ${propertyType} has no ${unit}`,
 * })
 * const violation = MetricNotAllowed.make({
 *   metric: "Sum",
 *   property: PropertyByName.make({ apiName: PropertyApiName.make("fullName") }),
 *   propertyType: "String",
 *   allowed: ["ExactDistinct"],
 * })
 * explain(violation) // => "sum does not apply to string"
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const AggregationViolation = AggregationViolationKind.mapMembers(() =>
  Tuple.make(UnknownAggregatedProperty, MetricNotAllowed, GroupingNotAllowed)
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("AggregationViolation", {
    description: "One way an aggregation request can disagree with the object type it is meant for."
  })
)

/**
 * Runtime type of {@link AggregationViolation}.
 *
 * @category models
 * @since 0.0.0
 */
export type AggregationViolation = typeof AggregationViolation.Type

/**
 * Companion namespace for {@link AggregationViolation}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace AggregationViolation {
  /**
   * Encoded form of {@link AggregationViolation}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = UnknownAggregatedProperty.Encoded | MetricNotAllowed.Encoded | GroupingNotAllowed.Encoded
}

// -----------------------------------------------------------------------------
// Checking a request against an object type
// -----------------------------------------------------------------------------

type PropertyTable = Readonly<Record<PropertyApiName, PropertyDefinition>>

// An array is aggregated and grouped by its elements, so the tag that decides is the innermost element's.
const decidingKind = (type: PropertyType): PropertyTypeKind =>
  PropertyType.matchOrElse(type, { Array: ({ elementType }) => decidingKind(elementType) }, (other) => other.type)

type PropertyMetric = Exclude<Aggregation, { readonly type: "Count" }>

const checkMetric =
  (properties: PropertyTable) =>
  (metric: PropertyMetric): ReadonlyArray<AggregationViolation> =>
    O.match(selectedType(metric.property, properties), {
      onNone: () => A.of(UnknownAggregatedProperty.make({ operation: metric.type, property: metric.property })),
      // Declared, but of a type a property table cannot tell: nothing to check the metric against.
      onSome: flow(
        O.filter((dataType) => !A.contains(metricsFor(dataType), metric.type)),
        O.map((dataType) =>
          MetricNotAllowed.make({
            metric: metric.type,
            property: metric.property,
            propertyType: decidingKind(dataType),
            allowed: metricsFor(dataType)
          })
        ),
        O.toArray
      )
    })

const checkTypedGrouping = (grouping: GroupBy, dataType: PropertyType): ReadonlyArray<AggregationViolation> =>
  A.contains(groupingsFor(dataType), grouping.type)
    ? A.empty()
    : A.of(
        GroupingNotAllowed.make({
          grouping: grouping.type,
          property: grouping.property,
          propertyType: decidingKind(dataType),
          allowed: groupingsFor(dataType)
        })
      )

const checkGrouping =
  (properties: PropertyTable) =>
  (grouping: GroupBy): ReadonlyArray<AggregationViolation> =>
    O.match(selectedType(grouping.property, properties), {
      onNone: () => A.of(UnknownAggregatedProperty.make({ operation: grouping.type, property: grouping.property })),
      // Declared, but of a type a property table cannot tell: nothing to check the grouping against.
      onSome: flow(
        O.map((dataType) => checkTypedGrouping(grouping, dataType)),
        O.getOrElse(A.empty<AggregationViolation>)
      )
    })

const isPropertyMetric = (metric: Aggregation): metric is PropertyMetric => !Aggregation.guards.Count(metric)

/**
 * Checks the metrics and groupings of a request against the properties of an object type and returns every violation.
 *
 * @category validation
 * @since 0.0.0
 */
export const checkAggregation: {
  (
    properties: PropertyTable
  ): (request: {
    readonly aggregations: ReadonlyArray<Aggregation>
    readonly groupBy: ReadonlyArray<GroupBy>
  }) => ReadonlyArray<AggregationViolation>
  (
    request: { readonly aggregations: ReadonlyArray<Aggregation>; readonly groupBy: ReadonlyArray<GroupBy> },
    properties: PropertyTable
  ): ReadonlyArray<AggregationViolation>
} = dual(
  2,
  (
    request: { readonly aggregations: ReadonlyArray<Aggregation>; readonly groupBy: ReadonlyArray<GroupBy> },
    properties: PropertyTable
  ): ReadonlyArray<AggregationViolation> =>
    A.appendAll(
      A.flatMap(A.filter(request.aggregations, isPropertyMetric), checkMetric(properties)),
      A.flatMap(request.groupBy, checkGrouping(properties))
    )
)
