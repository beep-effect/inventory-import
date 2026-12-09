import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { ConditionOperator } from "@beep/table-schema/Condition"
import {
  Condition,
  NoValueOperator,
  OneValueOperator,
  SeveralValueOperator,
  TwoValueOperator
} from "@beep/table-schema/Condition"
import {
  BooleanType,
  ByteType,
  DateType,
  DecimalType,
  DoubleType,
  FloatType,
  IntegerType,
  LongType,
  ShortType,
  StringType,
  TimestampType
} from "@beep/table-schema/DataType"
import type { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
import * as FilterModel from "@beep/table-schema/Filter"
import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
import * as FilterPolicy from "@beep/table-schema/FilterPolicy"
import { PropertyApiName, StructFieldApiName } from "@beep/table-schema/Identifier"
import { orderable } from "@beep/table-schema/OrderingPolicy"
import type { PropertyType } from "@beep/table-schema/Property"
import { ArrayType, PropertyDefinition, StructFieldType, StructType } from "@beep/table-schema/Property"

import { floorKit } from "@inventory/data-table/FloorKit.data"
import { operatorsFor, toFilter } from "@inventory/data-table/QueryEdit.rules"

import { itemsTable } from "../../DataTable.data.tsx"
import { everyTypeTable } from "../../EveryType.data.tsx"

const property = PropertyApiName.make("field")

// The condition an operator writes, with a stand-in value: only the leaves it writes are read.
const conditionOf = (operator: ConditionOperator): O.Option<Condition> =>
  S.is(NoValueOperator)(operator)
    ? O.some(Condition.cases.None.make({ property, operator }))
    : S.is(TwoValueOperator)(operator)
      ? O.some(Condition.cases.Two.make({ property, operator, from: "1", to: "2" }))
      : S.is(SeveralValueOperator)(operator)
        ? O.some(Condition.cases.Several.make({ property, operator, values: ["1"] }))
        : S.is(OneValueOperator)(operator)
          ? O.some(Condition.cases.One.make({ property, operator, value: "1" }))
          : O.none()

// The port's leaves a filter holds, under its `and`, `or` and `not`.
const leavesOf = (filter: FilterModel.ObjectFilter): ReadonlyArray<string> =>
  FilterBehavior.foldFilter<ReadonlyArray<string>>(filter, {
    property: (leaf) => A.of(leaf.type),
    and: A.flatten,
    or: A.flatten,
    not: (inner) => inner
  })

/**
 * One row a data type: what the menu offers, and each leaf of the port's row the menu does not write, with why. The
 * menu's comparisons are today's (rule 1), so the menu withholds comparisons that today's table cannot offer.
 */
interface MatrixRow {
  readonly type: PropertyTypeKind
  readonly dataType: PropertyType
  readonly offered: ReadonlyArray<ConditionOperator>
  readonly withheld: ReadonlyArray<{ readonly leaf: string; readonly why: string }>
  readonly orderable: boolean
}

const numberOffered: ReadonlyArray<ConditionOperator> = [
  "Is",
  "IsNot",
  "Lt",
  "Lte",
  "Gt",
  "Gte",
  "Between",
  "IsNotSet",
  "IsSet"
]
const noAnyOfOnNumbers = { leaf: "In", why: "today's number filter offers no 'is any of'" }
const dateOffered: ReadonlyArray<ConditionOperator> = [
  "Is",
  "IsNot",
  "Lt",
  "Gt",
  "Lte",
  "Gte",
  "Between",
  "IsNotSet",
  "IsSet"
]
const noAnyOfOnDays = { leaf: "In", why: "today's date filter offers no 'is any of'" }

const numberRow: {
  (dataType: PropertyType): (type: PropertyTypeKind) => MatrixRow
  (type: PropertyTypeKind, dataType: PropertyType): MatrixRow
} = dual(2, (type: PropertyTypeKind, dataType: PropertyType): MatrixRow => ({
  type,
  dataType,
  offered: numberOffered,
  withheld: [noAnyOfOnNumbers],
  orderable: true
}))

const matrix: ReadonlyArray<MatrixRow> = [
  {
    type: "Boolean",
    dataType: BooleanType.make({}),
    offered: ["Is", "IsNot"],
    withheld: [
      { leaf: "In", why: "today's boolean filter is 'is' or 'is not' Yes or No" },
      { leaf: "IsNull", why: "today's boolean filter offers no 'is empty'" }
    ],
    orderable: true
  },
  numberRow("Byte", ByteType.make({})),
  numberRow("Short", ShortType.make({})),
  numberRow("Integer", IntegerType.make({})),
  numberRow("Long", LongType.make({})),
  numberRow("Float", FloatType.make({})),
  numberRow("Double", DoubleType.make({})),
  numberRow("Decimal", DecimalType.make({})),
  {
    type: "String",
    dataType: StringType.make({}),
    offered: ["Contains", "DoesNotContain", "Is", "IsNot", "IsNotSet", "IsSet", "StartsWith", "EndsWith"],
    withheld: [
      { leaf: "In", why: "today's text filter offers no 'is any of'" },
      { leaf: "Lt", why: "today's text filter offers no bounds" },
      { leaf: "Gt", why: "today's text filter offers no bounds" },
      { leaf: "Lte", why: "today's text filter offers no bounds" },
      { leaf: "Gte", why: "today's text filter offers no bounds" }
    ],
    orderable: true
  },
  { type: "Date", dataType: DateType.make({}), offered: dateOffered, withheld: [noAnyOfOnDays], orderable: true },
  {
    type: "Timestamp",
    dataType: TimestampType.make({}),
    offered: dateOffered,
    withheld: [noAnyOfOnDays],
    orderable: true
  },
  {
    type: "Array",
    dataType: ArrayType.make({ elementType: StringType.make({}) }),
    offered: ["HasAnyOf", "HasAllOf", "HasNoneOf", "IsNotSet", "IsSet"],
    withheld: [],
    orderable: false
  },
  {
    type: "Struct",
    dataType: StructType.make({
      fields: [StructFieldType.make({ apiName: StructFieldApiName.make("width"), dataType: DecimalType.make({}) })]
    }),
    offered: ["IsNotSet", "IsSet"],
    withheld: [],
    orderable: false
  }
]

// The menu's column for a data type, as the floor of the kit offers it.
const columnOf = (dataType: PropertyType) => ({
  property: { name: "field", definition: PropertyDefinition.make({ dataType }) },
  filters: floorKit.offersByDataType(dataType.type).filters
})

describe("the filter menu's comparisons against the port's policy, one row a data type", () => {
  it("covers all thirteen data types once", () => {
    expect(A.map(matrix, (row) => row.type)).toEqual(R.keys(FilterPolicy.allowedOperators))
  })

  describe.each(matrix)("$type", (row) => {
    const column = columnOf(row.dataType)
    const offered = operatorsFor(column)
    const written = A.dedupe(
      A.flatMap(offered, (operator) =>
        O.match(conditionOf(operator), {
          onNone: () => [`unwritten ${operator}`],
          onSome: (made) => leavesOf(toFilter(made))
        })
      )
    )
    const allowed: ReadonlyArray<string> = FilterPolicy.allowedOperators[row.type]

    it("offers today's comparisons for its kind, the additions after them", () => {
      expect(offered).toEqual(row.offered)
    })

    it("writes only leaves the port allows; with the withheld ones, every leaf it allows", () => {
      const withheld = A.map(row.withheld, (entry) => entry.leaf)
      expect(A.every(written, (leaf) => A.contains(allowed, leaf))).toBe(true)
      expect(A.intersection(written, withheld)).toEqual([])
      expect(A.sort(A.union(written, withheld), Order.String)).toEqual(A.sort(allowed, Order.String))
    })

    it("sorts as the ordering policy says", () => {
      expect(orderable[row.type]).toBe(row.orderable)
    })

    // The same row held to the resolved column Every type draws for this data type: what the table sorts and what
    // its filter menu offers are read from the column the screen uses, not from the floor of the kit alone.
    it("Every type's column of this type sorts and offers as the row says", () => {
      const resolved = A.findFirst(
        Result.getOrThrow(everyTypeTable).columns,
        (candidate) => candidate.property.definition.dataType.type === row.type
      )
      expect(O.map(resolved, (found) => [found.sortable, operatorsFor(found)])).toEqual(
        O.some([row.orderable, row.offered])
      )
    })
  })

  it("lists in the sort menu exactly the Items columns the ordering policy orders", () => {
    const table = Result.getOrThrow(itemsTable)
    expect(
      A.map(table.columns, (column) => column.sortable === orderable[column.property.definition.dataType.type])
    ).toEqual(A.map(table.columns, () => true))
  })
})
