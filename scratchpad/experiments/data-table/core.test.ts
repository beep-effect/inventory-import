import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { Aggregation, DataType, Filter, Identifier, ObjectType, Ordering, Property } from "./index.ts"

const name = Identifier.PropertyApiName.make("name")
const quantity = Identifier.PropertyApiName.make("quantity")
const price = Identifier.PropertyApiName.make("price")
const receivedAt = Identifier.PropertyApiName.make("receivedAt")
const active = Identifier.PropertyApiName.make("active")

const string = DataType.StringType.make({})
const integer = DataType.IntegerType.make({})
const decimal = DataType.DecimalType.make({})
const timestamp = DataType.TimestampType.make({})
const boolean = DataType.BooleanType.make({})

const item = ObjectType.ObjectType.make({
  apiName: Identifier.ObjectTypeApiName.make("Item"),
  displayName: "Item",
  primaryKey: name,
  titleProperty: name,
  properties: {
    [name]: Property.PropertyDefinition.make({ dataType: string }),
    [quantity]: Property.PropertyDefinition.make({ dataType: integer }),
    [price]: Property.PropertyDefinition.make({ dataType: decimal }),
    [receivedAt]: Property.PropertyDefinition.make({ dataType: timestamp }),
    [active]: Property.PropertyDefinition.make({ dataType: boolean })
  }
})

describe("table query policies", () => {
  it("accepts a legal filter and reports an illegal operator and an undeclared property", () => {
    expect(
      Filter.checkFilter(Filter.every([Filter.eq(name, "Washer"), Filter.gt(quantity, 1)]), item.properties)
    ).toEqual([])

    const unknown = Identifier.PropertyApiName.make("unknown")
    const findings = Filter.checkFilter(
      Filter.every([Filter.gt(active, true), Filter.eq(unknown, "x")]),
      item.properties
    )
    expect(findings).toEqual([
      Filter.OperatorNotAllowed.make({
        property: Property.PropertyByName.make({ apiName: active }),
        operator: "gt",
        propertyType: "boolean",
        allowed: ["eq", "in", "isNull"]
      }),
      Filter.UnknownProperty.make({
        property: Property.PropertyByName.make({ apiName: unknown }),
        operator: "eq"
      })
    ])
  })

  const identityOperators = ["eq", "in", "isNull"]
  const orderedOperators = ["eq", "in", "isNull", "lt", "gt", "lte", "gte"]
  const distinct = ["exactDistinct"]
  const numericMetrics = ["sum", "avg", "min", "max", "exactDistinct"]

  it.each([
    { property: name, operators: orderedOperators, metrics: distinct, operands: ["text"] },
    { property: quantity, operators: orderedOperators, metrics: numericMetrics, operands: ["number"] },
    { property: price, operators: orderedOperators, metrics: numericMetrics, operands: ["text", "number"] },
    { property: receivedAt, operators: orderedOperators, metrics: ["min", "max", "exactDistinct"], operands: ["text"] },
    { property: active, operators: identityOperators, metrics: distinct, operands: ["boolean"] }
  ])("reports capabilities for $property", ({ property, operators, metrics, operands }) => {
    const definition = O.getOrThrow(ObjectType.ObjectType.property(item, property))
    expect(Filter.operatorsOf(definition.dataType)).toEqual(operators)
    expect(Filter.operandsOf(definition.dataType)).toEqual(operands)
    expect(Aggregation.metricsFor(definition.dataType)).toEqual(metrics)
    expect(Aggregation.groupingsFor(definition.dataType)).toEqual(["exact"])
  })

  it("accepts exact grouping and numeric metrics and reports a sum over a string", () => {
    const grouping = Aggregation.exact(active, {})
    expect(
      Aggregation.checkAggregation(
        Aggregation.AggregateRequest.make({
          aggregations: [Aggregation.count(), Aggregation.sum(price)],
          groupBy: [grouping]
        }),
        item.properties
      )
    ).toEqual([])

    const findings = Aggregation.checkAggregation(
      Aggregation.AggregateRequest.make({ aggregations: [Aggregation.sum(name)] }),
      item.properties
    )
    expect(A.map(findings, (finding) => finding.type)).toEqual(["metricNotAllowed"])
  })
})

it.effect(
  "encodes a filter and ordering with one property key",
  Effect.fnUntraced(function* () {
    const filter = Filter.not(Filter.eq(name, "Washer"))
    const encoded = yield* S.encodeEffect(Filter.ObjectFilter)(filter)
    expect(encoded).toEqual({
      type: "not",
      filter: { type: "eq", property: { type: "property", apiName: name }, value: "Washer" }
    })
    const decoded = yield* S.decodeEffect(Filter.ObjectFilter)(encoded)
    expect(decoded).toEqual(filter)

    const ordering = Ordering.OrderByFields.make({
      fields: [Ordering.PropertyOrdering.make({ property: name, direction: O.some("asc") })]
    })
    const order = yield* S.encodeEffect(Ordering.OrderByFields)(ordering)
    expect(order).toEqual({ type: "fields", fields: [{ property: name, direction: "asc" }] })
  })
)

it("regroups the metrics named by the aggregation builders", () => {
  const metric = Aggregation.sum(price)
  const metricName = O.getOrThrow(metric.name)
  const key = O.getOrThrow(Aggregation.metricKeyOf(metric))
  const row = Aggregation.AggregationRow.make({
    group: {},
    metrics: [Aggregation.MetricResult.make({ name: metricName, value: O.some("25.50") })]
  })
  expect(Aggregation.metricValue(Aggregation.regroupMetrics(row), key)).toEqual(O.some("25.50"))
})

const field = Property.StructFieldType.make({
  apiName: Identifier.StructFieldApiName.make("quantity"),
  dataType: integer
})

const examples: ReadonlyArray<{ readonly type: Property.PropertyType; readonly encoded: unknown }> = [
  { type: boolean, encoded: true },
  { type: DataType.ByteType.make({}), encoded: -128 },
  { type: DataType.ShortType.make({}), encoded: 32767 },
  { type: integer, encoded: 2147483647 },
  { type: DataType.LongType.make({}), encoded: "9007199254740993" },
  { type: DataType.FloatType.make({}), encoded: 1.25 },
  { type: DataType.DoubleType.make({}), encoded: 1e100 },
  { type: decimal, encoded: "9007199254740993.125" },
  { type: string, encoded: "Washer" },
  { type: DataType.DateType.make({}), encoded: "2024-02-29" },
  { type: timestamp, encoded: "2024-02-29T12:00:00.000Z" },
  { type: Property.ArrayType.make({ elementType: integer }), encoded: [1, 2, 3] },
  { type: Property.StructType.make({ fields: [field] }), encoded: { quantity: 7 } }
]

A.forEach(examples, ({ type, encoded }) => {
  it.effect(
    `round-trips a ${type.type} value`,
    Effect.fnUntraced(function* () {
      const codec = Property.valueCodec(type)
      const decoded = yield* S.decodeUnknownEffect(codec)(encoded)
      const roundTripped = yield* S.encodeEffect(codec)(decoded)
      expect(roundTripped).toEqual(encoded)
    })
  )
})
