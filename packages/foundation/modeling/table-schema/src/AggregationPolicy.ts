/**
 * Which aggregations make sense for which property types, and the check that holds a request to it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, flow } from "effect/Function"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { AggregationKind } from "./Aggregation.ts"
import { Aggregation, GroupBy, GroupByKind, PropertyMetricKind } from "./Aggregation.ts"
import { PropertyTypeKind } from "./DataTypeValues.ts"
import type { PropertyApiName } from "./Identifier.ts"
import type { PropertyDefinition } from "./Property.ts"
import { PropertySelector, PropertyType } from "./Property.ts"
import { selectedType } from "./PropertyBehavior.ts"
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

// A Timestamp has no median: the port's percentile policy reads numbers only, and each type takes its metrics from
// that policy (decision thirteen-types-every-format-and-metric); days were ruled in by the-median-of-an-even-count.
const instantMetrics = ["Filled", "ExactDistinct", "Min", "Max"] as const

const numericMetrics = ["Filled", "ExactDistinct", "Sum", "Avg", "Min", "Max", "Percentile"] as const

/**
 * The metrics that can be computed from a property of each type.
 *
 * **Example** (Look up the metrics of a type tag)
 *
 * ```ts
 * import { allowedMetrics } from "@beep/table-schema/AggregationPolicy"
 *
 * const facts = [allowedMetrics.Timestamp, allowedMetrics.String]
 * facts // => [["Filled", "ExactDistinct", "Min", "Max"], ["Filled", "ExactDistinct"]]
 * ```
 *
 * @category constants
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
} as const satisfies R.ReadonlyRecord<PropertyTypeKind, ReadonlyArray<PropertyMetricKind>>

/**
 * The metrics a tag allows, as a type: read from {@link allowedMetrics}.
 *
 * @category models
 */
export type MetricOf<T extends PropertyTypeKind> = (typeof allowedMetrics)[T][number]

/**
 * The metrics that can be computed from a property of the given type, looking through arrays to their elements.
 *
 * **Example** (Read the metrics of an array of integers)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { metricsFor } from "@beep/table-schema/AggregationPolicy"
 * import { IntegerType, StringType } from "@beep/table-schema/DataType"
 * import { ArrayType } from "@beep/table-schema/Property"
 *
 * const scores = ArrayType.make({ elementType: IntegerType.make({}) })
 * const facts = [A.contains(metricsFor(scores), "Sum"), A.contains(metricsFor(StringType.make({})), "Sum")]
 * facts // => [true, false]
 * ```
 *
 * @category getters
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
 * @category constants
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
} as const satisfies R.ReadonlyRecord<PropertyTypeKind, ReadonlyArray<GroupByKind>>

/**
 * The groupings a tag allows, as a type: read from {@link allowedGroupings}.
 *
 * @category models
 */
export type GroupingOf<T extends PropertyTypeKind> = (typeof allowedGroupings)[T][number]

/**
 * The ways objects can be grouped by a property of the given type, looking through arrays to their elements.
 *
 * **Example** (Read the groupings of an array of strings)
 *
 * ```ts
 * import { groupingsFor } from "@beep/table-schema/AggregationPolicy"
 * import { StringType } from "@beep/table-schema/DataType"
 * import { ArrayType } from "@beep/table-schema/Property"
 *
 * const tags = ArrayType.make({ elementType: StringType.make({}) })
 * groupingsFor(tags) // => ["Exact"]
 * ```
 *
 * @category getters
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
 * the property's own type. {@link metricResultKind} gives the kind each metric produces.
 *
 * **Example** (Describe a result kind)
 *
 * ```ts
 * import { MetricResultKind } from "@beep/table-schema/AggregationPolicy"
 *
 * const describe = MetricResultKind.match({
 *   Integer: () => "a whole number",
 *   Numeric: () => "a number",
 *   SameAsProperty: () => "a value of the property's own type",
 * })
 * describe("SameAsProperty") // => "a value of the property's own type"
 * ```
 *
 * @see {@link MetricResultKind.Encoded} for the input alternatives including `"Integer"` and `"Numeric"`
 * @category models
 */
export const MetricResultKind = LiteralKit(["Integer", "Numeric", "SameAsProperty"]).pipe(
  $I.annotate("MetricResultKind", {
    description: "What kind of value a metric produces, relative to the property it reads."
  })
)

export type MetricResultKind = typeof MetricResultKind.Type

export declare namespace MetricResultKind {
  /**
   * `MetricResultKind` on the wire.
   *
   * @see {@link MetricResultKind} for the schema that distinguishes the cases including `"Integer"` and `"Numeric"`
   * @category models
   */
  export type Encoded = "Integer" | "Numeric" | "SameAsProperty"
}

/**
 * The kind of value each metric produces.
 *
 * **Example** (Tell which metrics keep the property's type)
 *
 * ```ts
 * import { metricResultKind } from "@beep/table-schema/AggregationPolicy"
 *
 * const facts = [metricResultKind.Count, metricResultKind.Avg, metricResultKind.Max]
 * facts // => ["Integer", "Numeric", "SameAsProperty"]
 * ```
 *
 * @category constants
 */
export const metricResultKind: R.ReadonlyRecord<AggregationKind, MetricResultKind> = {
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
 * @see {@link UnknownAggregatedProperty.Encoded} for the `UnknownProperty` record with `operation` and `property`
 * @category models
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

export declare namespace UnknownAggregatedProperty {
  /**
   * `UnknownAggregatedProperty` on the wire.
   *
   * @see {@link UnknownAggregatedProperty} for the schema that checks the `UnknownProperty` record with `operation` and `property`
   * @category models
   */
  export interface Encoded {
    readonly type: "UnknownProperty"
    readonly operation: PropertyMetricKind.Encoded | GroupByKind.Encoded
    readonly property: PropertySelector.Encoded
  }
}

/**
 * A request computes a metric that the property's type does not admit.
 *
 * **Details**
 *
 * For example, a string has no sum. {@link metricsFor} lists the metrics its type allows.
 *
 * @see {@link MetricNotAllowed.Encoded} for the `MetricNotAllowed` record with `metric` and `property`
 * @category models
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

export declare namespace MetricNotAllowed {
  /**
   * `MetricNotAllowed` on the wire.
   *
   * @see {@link MetricNotAllowed} for the schema that checks the `MetricNotAllowed` record with `metric` and `property`
   * @category models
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
 * A request groups by a property in a way its type does not admit.
 *
 * **Details**
 *
 * For example, a struct cannot use exact grouping. {@link groupingsFor} lists the groupings its type allows.
 *
 * @see {@link GroupingNotAllowed.Encoded} for the `GroupingNotAllowed` record with `grouping` and `property`
 * @category models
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

export declare namespace GroupingNotAllowed {
  /**
   * `GroupingNotAllowed` on the wire.
   *
   * @see {@link GroupingNotAllowed} for the schema that checks the `GroupingNotAllowed` record with `grouping` and `property`
   * @category models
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
 * **Details**
 *
 * {@link checkAggregation} returns every violation in a request.
 *
 * **Example** (Explain a violation in words)
 *
 * ```ts
 * import { AggregationViolation, MetricNotAllowed } from "@beep/table-schema/AggregationPolicy"
 * import { PropertyApiName } from "@beep/table-schema/Identifier"
 * import { PropertyByName } from "@beep/table-schema/Property"
 *
 * const explain = AggregationViolation.match({
 *   UnknownProperty: ({ operation }) => `${operation} reads an undeclared property`,
 *   MetricNotAllowed: ({ metric, propertyType }) => `${metric} does not apply to ${propertyType}`,
 *   GroupingNotAllowed: ({ grouping, propertyType }) => `${propertyType} cannot be grouped by ${grouping}`,
 * })
 * const violation = MetricNotAllowed.make({
 *   metric: "Sum",
 *   property: PropertyByName.make({ apiName: PropertyApiName.make("fullName") }),
 *   propertyType: "String",
 *   allowed: ["ExactDistinct"],
 * })
 * explain(violation) // => "Sum does not apply to String"
 * ```
 *
 * @see {@link AggregationViolation.Encoded} for the input alternatives including `UnknownAggregatedProperty.Encoded` and `MetricNotAllowed.Encoded`
 * @category models
 */
export const AggregationViolation = AggregationViolationKind.mapMembers(() =>
  Tuple.make(UnknownAggregatedProperty, MetricNotAllowed, GroupingNotAllowed)
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("AggregationViolation", {
    description: "One way an aggregation request can disagree with the object type it is meant for."
  })
)

export type AggregationViolation = typeof AggregationViolation.Type

export declare namespace AggregationViolation {
  /**
   * `AggregationViolation` on the wire.
   *
   * @see {@link AggregationViolation} for the schema that distinguishes the cases including `UnknownAggregatedProperty.Encoded` and `MetricNotAllowed.Encoded`
   * @category models
   */
  export type Encoded = UnknownAggregatedProperty.Encoded | MetricNotAllowed.Encoded | GroupingNotAllowed.Encoded
}

// -----------------------------------------------------------------------------
// Checking a request against an object type
// -----------------------------------------------------------------------------

type PropertyTable = R.ReadonlyRecord<PropertyApiName, PropertyDefinition>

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

const checkTypedGrouping: {
  (grouping: GroupBy, dataType: PropertyType): ReadonlyArray<AggregationViolation>
  (dataType: PropertyType): (grouping: GroupBy) => ReadonlyArray<AggregationViolation>
} = dual(2, (grouping: GroupBy, dataType: PropertyType): ReadonlyArray<AggregationViolation> =>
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
)

const checkGrouping =
  (properties: PropertyTable) =>
  (grouping: GroupBy): ReadonlyArray<AggregationViolation> =>
    O.match(selectedType(grouping.property, properties), {
      onNone: () => A.of(UnknownAggregatedProperty.make({ operation: grouping.type, property: grouping.property })),
      // Declared, but of a type a property table cannot tell: nothing to check the grouping against.
      onSome: O.match({
        onNone: A.empty<AggregationViolation>,
        onSome: (dataType) => checkTypedGrouping(grouping, dataType)
      })
    })

const isPropertyMetric = (metric: Aggregation): metric is PropertyMetric => !Aggregation.guards.Count(metric)

/**
 * Checks the metrics and groupings of a request against the properties of an object type and returns every violation.
 *
 * @category getters
 */
export const checkAggregation: {
  /**
   * Data-last: the arguments other than the value it reads, for a pipe.
   *
   * **Example** (Refuse the sum of a text in a pipe)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import { sum } from "@beep/table-schema/AggregationBehavior"
   * import { AggregateRequest } from "@beep/table-schema/Aggregation"
   * import { checkAggregation } from "@beep/table-schema/AggregationPolicy"
   * import { IntegerType, StringType } from "@beep/table-schema/DataType"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   *
   * const quantity = PropertyApiName.make("quantity")
   * const name = PropertyApiName.make("name")
   * const properties = {
   *   [quantity]: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
   *   [name]: PropertyDefinition.make({ dataType: StringType.make({}) })
   * }
   * const found = pipe(AggregateRequest.make({ aggregations: [sum(name)] }), checkAggregation(properties))
   * A.map(found, (violation) => violation.type) // => ["MetricNotAllowed"]
   * ```
   */
  (
    properties: PropertyTable
  ): (request: {
    readonly aggregations: ReadonlyArray<Aggregation>
    readonly groupBy: ReadonlyArray<GroupBy>
  }) => ReadonlyArray<AggregationViolation>
  /**
   * Data-first: the value it reads, then the other arguments.
   *
   * **Example** (Admit the sum of a quantity)
   *
   * ```ts
   * import { sum } from "@beep/table-schema/AggregationBehavior"
   * import { AggregateRequest } from "@beep/table-schema/Aggregation"
   * import { checkAggregation } from "@beep/table-schema/AggregationPolicy"
   * import { IntegerType, StringType } from "@beep/table-schema/DataType"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   *
   * const quantity = PropertyApiName.make("quantity")
   * const name = PropertyApiName.make("name")
   * const properties = {
   *   [quantity]: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
   *   [name]: PropertyDefinition.make({ dataType: StringType.make({}) })
   * }
   * checkAggregation(AggregateRequest.make({ aggregations: [sum(quantity)] }), properties) // => []
   * ```
   */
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
