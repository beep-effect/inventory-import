import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as AggregationBehavior from "@beep/table-schema/Aggregation.behavior"
import * as AggregationModel from "@beep/table-schema/Aggregation.model"
import * as AggregationPolicy from "@beep/table-schema/Aggregation.policy"
import * as DataType from "@beep/table-schema/DataType.model"
import * as FilterBehavior from "@beep/table-schema/Filter.behavior"
import * as FilterModel from "@beep/table-schema/Filter.model"
import * as FilterPolicy from "@beep/table-schema/Filter.policy"
import * as Identifier from "@beep/table-schema/Identifier.model"
import * as ObjectType from "@beep/table-schema/ObjectType.model"
import * as OrderingModel from "@beep/table-schema/Ordering.model"
import * as OrderingPolicy from "@beep/table-schema/Ordering.policy"
import * as PropertyBehavior from "@beep/table-schema/Property.behavior"
import * as PropertyModel from "@beep/table-schema/Property.model"
import * as ValueBehavior from "@beep/table-schema/Value.behavior"
import * as ValueModel from "@beep/table-schema/Value.model"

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
    [name]: PropertyModel.PropertyDefinition.make({ dataType: string }),
    [quantity]: PropertyModel.PropertyDefinition.make({ dataType: integer }),
    [price]: PropertyModel.PropertyDefinition.make({ dataType: decimal }),
    [receivedAt]: PropertyModel.PropertyDefinition.make({ dataType: timestamp }),
    [active]: PropertyModel.PropertyDefinition.make({ dataType: boolean })
  }
})

describe("table query policies", () => {
  it("accepts a legal filter and reports an illegal operator and an undeclared property", () => {
    expect(
      FilterPolicy.checkFilter(
        FilterBehavior.every([FilterBehavior.eq(name, "Washer"), FilterBehavior.gt(quantity, 1)]),
        item.properties
      )
    ).toEqual([])

    const unknown = Identifier.PropertyApiName.make("unknown")
    const findings = FilterPolicy.checkFilter(
      FilterBehavior.every([FilterBehavior.gt(active, true), FilterBehavior.eq(unknown, "x")]),
      item.properties
    )
    expect(findings).toEqual([
      FilterPolicy.OperatorNotAllowed.make({
        property: PropertyModel.PropertyByName.make({ apiName: active }),
        operator: "Gt",
        propertyType: "Boolean",
        allowed: ["Eq", "In", "IsNull"]
      }),
      FilterPolicy.UnknownProperty.make({
        property: PropertyModel.PropertyByName.make({ apiName: unknown }),
        operator: "Eq"
      })
    ])
  })

  const identityOperators = ["Eq", "In", "IsNull"]
  const orderedOperators = ["Eq", "In", "IsNull", "Lt", "Gt", "Lte", "Gte"]
  const textOperators = [...orderedOperators, "ContainsText", "StartsWith", "EndsWith"]
  const distinct = ["Filled", "ExactDistinct"]
  const numericMetrics = ["Filled", "ExactDistinct", "Sum", "Avg", "Min", "Max", "Percentile"]

  it.each([
    { property: name, operators: textOperators, metrics: distinct, operands: ["Text"] },
    { property: quantity, operators: orderedOperators, metrics: numericMetrics, operands: ["Number"] },
    { property: price, operators: orderedOperators, metrics: numericMetrics, operands: ["Text", "Number"] },
    {
      property: receivedAt,
      operators: orderedOperators,
      metrics: ["Filled", "ExactDistinct", "Min", "Max"],
      operands: ["Text"]
    },
    { property: active, operators: identityOperators, metrics: distinct, operands: ["Boolean"] }
  ])("reports capabilities for $property", ({ property, operators, metrics, operands }) => {
    const definition = O.getOrThrow(ObjectType.ObjectType.property(item, property))
    expect(FilterPolicy.operatorsOf(definition.dataType)).toEqual(operators)
    expect(FilterPolicy.operandsOf(definition.dataType)).toEqual(operands)
    expect(AggregationPolicy.metricsFor(definition.dataType)).toEqual(metrics)
    expect(AggregationPolicy.groupingsFor(definition.dataType)).toEqual(["Exact"])
  })

  it("allows the three text leaves on text only, with a text operand", () => {
    const leaves = [FilterBehavior.containsText, FilterBehavior.startsWith, FilterBehavior.endsWith]
    expect(A.flatMap(leaves, (leaf) => FilterPolicy.checkFilter(leaf(name, "wash"), item.properties))).toEqual([])
    const refused = A.flatMap([quantity, receivedAt], (property) =>
      A.flatMap(leaves, (leaf) => FilterPolicy.checkFilter(leaf(property, "1"), item.properties))
    )
    expect(A.map(refused, (violation) => [violation.type, violation.operator])).toEqual([
      ["OperatorNotAllowed", "ContainsText"],
      ["OperatorNotAllowed", "StartsWith"],
      ["OperatorNotAllowed", "EndsWith"],
      ["OperatorNotAllowed", "ContainsText"],
      ["OperatorNotAllowed", "StartsWith"],
      ["OperatorNotAllowed", "EndsWith"]
    ])
    expect(
      A.map(FilterPolicy.checkFilter(FilterBehavior.containsText(name, 3), item.properties), (found) => found.type)
    ).toEqual(["OperandMismatch"])
    expect(FilterPolicy.operandsOf(string)).toEqual(["Text"])
  })

  it("lets a text list match its elements with the text leaves", () => {
    const list = PropertyModel.ArrayType.make({ elementType: string })
    const operators = FilterPolicy.operatorsOf(list)
    const wanted = ["ContainsText", "StartsWith", "EndsWith", "Contains"]
    expect(A.every(wanted, (operator) => A.contains(operators, operator))).toBe(true)
  })

  it("sorts on every scalar and refuses a list, a group of fields and an undeclared property", () => {
    const tags = Identifier.PropertyApiName.make("tags")
    const unknown = Identifier.PropertyApiName.make("unknown")
    const properties = {
      ...item.properties,
      [tags]: PropertyModel.PropertyDefinition.make({ dataType: PropertyModel.ArrayType.make({ elementType: string }) })
    }
    const key = (property: Identifier.PropertyApiName) => OrderingModel.PropertyOrdering.make({ property })
    const scalars = [key(name), key(quantity), key(price), key(receivedAt), key(active)]
    expect(OrderingPolicy.checkOrdering(scalars, properties)).toEqual([])
    expect(OrderingPolicy.checkOrdering([key(tags), key(unknown)], properties)).toEqual([
      OrderingPolicy.NotOrderable.make({ property: tags, propertyType: "Array" }),
      OrderingPolicy.UnknownSortProperty.make({ property: unknown })
    ])
    expect([
      OrderingPolicy.orderable.Array,
      OrderingPolicy.orderable.Struct,
      OrderingPolicy.orderable.Timestamp
    ]).toEqual([false, false, true])
  })

  it("accepts exact grouping and numeric metrics and reports a sum over a string", () => {
    const grouping = AggregationBehavior.exact(active, {})
    expect(
      AggregationPolicy.checkAggregation(
        AggregationModel.AggregateRequest.make({
          aggregations: [AggregationBehavior.count(), AggregationBehavior.sum(price)],
          groupBy: [grouping]
        }),
        item.properties
      )
    ).toEqual([])

    const findings = AggregationPolicy.checkAggregation(
      AggregationModel.AggregateRequest.make({ aggregations: [AggregationBehavior.sum(name)] }),
      item.properties
    )
    expect(A.map(findings, (finding) => finding.type)).toEqual(["MetricNotAllowed"])
  })
})

it.effect(
  "encodes a filter and ordering with one property key",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const filter = FilterBehavior.not(FilterBehavior.eq(name, "Washer"))
    const encoded = yield* S.encodeEffect(FilterModel.ObjectFilter)(filter)
    expect(encoded).toEqual({
      type: "Not",
      filter: { type: "Eq", property: { type: "Property", apiName: name }, value: "Washer" }
    })
    const decoded = yield* S.decodeEffect(FilterModel.ObjectFilter)(encoded)
    expect(decoded).toEqual(filter)

    const ordering = OrderingModel.OrderByFields.make({
      fields: [OrderingModel.PropertyOrdering.make({ property: name, direction: O.some("Asc") })]
    })
    const order = yield* S.encodeEffect(OrderingModel.OrderByFields)(ordering)
    expect(order).toEqual({ type: "Fields", fields: [{ property: name, direction: "Asc" }] })
  })
)

it("regroups the metrics named by the aggregation builders", () => {
  const metric = AggregationBehavior.sum(price)
  const metricName = O.getOrThrow(metric.name)
  const key = O.getOrThrow(AggregationBehavior.metricKeyOf(metric))
  const row = AggregationModel.AggregationRow.make({
    group: {},
    metrics: [AggregationModel.MetricResult.make({ name: metricName, value: O.some("25.50") })]
  })
  expect(AggregationBehavior.metricValue(AggregationBehavior.regroupMetrics(row), key)).toEqual(O.some("25.50"))
})

const field = PropertyModel.StructFieldType.make({
  apiName: Identifier.StructFieldApiName.make("quantity"),
  dataType: integer
})

const examples: ReadonlyArray<{ readonly type: PropertyModel.PropertyType; readonly encoded: unknown }> = [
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
  { type: PropertyModel.ArrayType.make({ elementType: integer }), encoded: [1, 2, 3] },
  { type: PropertyModel.StructType.make({ fields: [field] }), encoded: { quantity: 7 } }
]

A.forEach(examples, ({ type, encoded }) => {
  it.effect(
    `round-trips a ${type.type} value`,
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const codec = PropertyBehavior.valueCodec(type)
      const decoded = yield* S.decodeUnknownEffect(codec)(encoded)
      const roundTripped = yield* S.encodeEffect(codec)(decoded)
      expect(roundTripped).toEqual(encoded)
    })
  )
})

describe("the codecs the table reads", () => {
  it("decodes a date to the same day string and refuses a day that never happened", () => {
    expect(S.decodeOption(ValueModel.DateValue)("2024-06-19")).toEqual(O.some("2024-06-19"))
    assertNone(S.decodeOption(ValueModel.DateValue)("2023-02-30"))
  })

  it("holds an integer to a safe integer, not to 32 bits", () => {
    expect(S.decodeOption(ValueModel.IntegerValue)(2 ** 40)).toEqual(O.some(2 ** 40))
    assertNone(S.decodeOption(ValueModel.IntegerValue)(1.5))
  })

  it("holds each guard to its own tag", () => {
    const instant = DateTime.makeUnsafe("2024-06-19T12:00:00.000Z")
    expect([ValueBehavior.isValue.Integer(2 ** 40), ValueBehavior.isValue.Integer(1.5)]).toEqual([true, false])
    expect([ValueBehavior.isValue.Byte(127), ValueBehavior.isValue.Byte(128)]).toEqual([true, false])
    expect([ValueBehavior.isValue.Date("2024-06-19"), ValueBehavior.isValue.Date("SHH-9574")]).toEqual([true, false])
    expect([
      ValueBehavior.isValue.Timestamp(instant),
      ValueBehavior.isValue.Timestamp("2024-06-19T12:00:00.000Z")
    ]).toEqual([true, false])
    expect([ValueBehavior.isValue.Long(BigInt(1)), ValueBehavior.isValue.Long(1)]).toEqual([true, false])
    expect([
      ValueBehavior.isValue.Decimal(BigDecimal.fromStringUnsafe("1.005")),
      ValueBehavior.isValue.Decimal("1.005")
    ]).toEqual([true, false])
    expect([ValueBehavior.isValue.Array([1, 2]), ValueBehavior.isValue.Array("12")]).toEqual([true, false])
    expect([
      ValueBehavior.isValue.Struct({ length: 1 }),
      ValueBehavior.isValue.Struct([]),
      ValueBehavior.isValue.Struct(BigDecimal.fromStringUnsafe("1")),
      ValueBehavior.isValue.Struct(instant),
      ValueBehavior.isValue.Struct(O.some(1))
    ]).toEqual([true, false, false, false, false])
  })

  it("gives a property Required and no options unless it says otherwise", () => {
    const definition = PropertyModel.PropertyDefinition.make({ dataType: string })
    expect([definition.presence, O.isNone(definition.options)]).toEqual(["Required", true])
    expect(PropertyModel.StructFieldType.make({ apiName: field.apiName, dataType: integer }).presence).toBe("Required")
  })
})
