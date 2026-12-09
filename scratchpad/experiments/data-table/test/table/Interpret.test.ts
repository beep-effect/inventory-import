import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { readerTags } from "@beep/locale/LocaleTag"
import * as DataType from "@beep/table-schema/DataType"
import { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
import * as FilterModel from "@beep/table-schema/Filter"
import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
import * as FilterPolicy from "@beep/table-schema/FilterPolicy"
import { ObjectTypeApiName, PropertyApiName, StructFieldApiName } from "@beep/table-schema/Identifier"
import { ObjectType } from "@beep/table-schema/ObjectType"
import { PropertyOrdering } from "@beep/table-schema/Ordering"
import * as Property from "@beep/table-schema/Property"
import { QueryRefused } from "@beep/table-schema/QueryRefused"
import { TableQuery } from "@beep/table-schema/TableQuery"
import { DateValue } from "@beep/table-schema/Value"

import type { HeldOptions, TableRows } from "../../table/Interpret.rules.ts"
import { interpret } from "../../table/Interpret.rules.ts"
import type { DynamicRow } from "../../table/Metadata.ts"
import { Metadata } from "../../table/Metadata.ts"
import { groupOrder, valueOrder } from "../../table/Order.rules.ts"
import { searchColumn, wordsOf } from "../../table/Search.rules.ts"

// -----------------------------------------------------------------------------
// One property of every data type, each with a row value and an operand of its first operand family
// -----------------------------------------------------------------------------

const integer = DataType.IntegerType.make({})
const string = DataType.StringType.make({})

interface Sample {
  readonly type: Property.PropertyType
  readonly value: unknown
  readonly operand: FilterModel.PropertyFilter["value"] | undefined
}

const samples: { readonly [K in PropertyTypeKind]: Sample } = {
  Boolean: { type: DataType.BooleanType.make({}), value: true, operand: true },
  Byte: { type: DataType.ByteType.make({}), value: 3, operand: 3 },
  Short: { type: DataType.ShortType.make({}), value: 3, operand: 3 },
  Integer: { type: integer, value: 3, operand: 3 },
  Long: { type: DataType.LongType.make({}), value: BigInt(3), operand: "3" },
  Float: { type: DataType.FloatType.make({}), value: 1.5, operand: 1.5 },
  Double: { type: DataType.DoubleType.make({}), value: 1.5, operand: 1.5 },
  Decimal: { type: DataType.DecimalType.make({}), value: BigDecimal.fromStringUnsafe("4.5"), operand: "4.50" },
  String: { type: string, value: "Washer", operand: "Washer" },
  Date: { type: DataType.DateType.make({}), value: "2024-06-19", operand: "2024-06-19" },
  Timestamp: {
    type: DataType.TimestampType.make({}),
    value: DateTime.makeUnsafe("2024-06-19T12:00:00.000Z"),
    operand: "2024-06-19T12:00:00.000Z"
  },
  Array: { type: Property.ArrayType.make({ elementType: string }), value: ["fragile", "hazmat"], operand: "hazmat" },
  Struct: {
    type: Property.StructType.make({
      fields: [Property.StructFieldType.make({ apiName: StructFieldApiName.make("quantity"), dataType: integer })]
    }),
    value: { quantity: 7 },
    operand: undefined
  }
}

const numbers = { type: Property.ArrayType.make({ elementType: integer }), value: [1, 20], operand: 20 }
const allTypes = { ...samples, Numbers: numbers }
const propertyName = (tag: string) => PropertyApiName.make(`p${tag}`)

const everyType = Metadata.fromObjectType(
  ObjectType.make({
    apiName: ObjectTypeApiName.make("EveryType"),
    displayName: "Every type",
    primaryKey: propertyName("String"),
    titleProperty: propertyName("String"),
    properties: R.fromEntries(
      A.map(R.toEntries(allTypes), ([tag, sample]) => [
        propertyName(tag),
        Property.PropertyDefinition.make({ dataType: sample.type })
      ])
    )
  })
)

const everyRow: DynamicRow = R.fromEntries(
  A.map(R.toEntries(allTypes), ([tag, sample]) => [propertyName(tag), sample.value])
)

const decodeFilter = (input: unknown) => Result.getOrThrow(S.decodeUnknownResult(FilterModel.ObjectFilter)(input))

// A leaf of any operator, written as the wire writes it.
const leaf: {
  (property: string, operand: unknown): (operator: FilterPolicy.PropertyOperator) => FilterModel.ObjectFilter
  (operator: FilterPolicy.PropertyOperator, property: string, operand: unknown): FilterModel.ObjectFilter
} = dual(3, (operator: FilterPolicy.PropertyOperator, property: string, operand: unknown): FilterModel.ObjectFilter =>
  decodeFilter({
    type: operator,
    property: { type: "Property", apiName: property },
    value: operator === "In" ? [operand] : operator === "IsNull" ? true : operand
  })
)

const options: HeldOptions<DynamicRow> = { locale: readerTags.english, search: [] }

const where = (filter: FilterModel.ObjectFilter) => TableQuery.make({ where: O.some(filter) })

const reasonsOf = (result: Result.Result<TableRows<unknown>, QueryRefused>): ReadonlyArray<string> =>
  Result.match(result, { onSuccess: () => [], onFailure: (refused) => A.map(refused.reasons, (reason) => reason.type) })

describe("the interpreter agrees with the port's policy", () => {
  A.forEach(R.toEntries(allTypes), ([tag, sample]) => {
    it(`runs every operator the port allows on ${tag}`, () => {
      const operators = FilterPolicy.operatorsOf(sample.type)
      const results = A.map(operators, (operator) => {
        const query = where(leaf(operator, propertyName(tag), sample.operand))
        const result = interpret(query, [everyRow], everyType, options)
        return [operator, reasonsOf(result)] as const
      })
      expect(results).toEqual(A.map(operators, (operator) => [operator, []]))
    })

    // Each sample's operand equals its value (or an element of its list), so each leaf's verdict is known: equal is
    // kept, strictly less or more is not, "is not set" is not; and its Not keeps the other side. A leaf that kept every
    // row, or none, fails here.
    it(`keeps the row each operator should on ${tag}, and its Not the others`, () => {
      const operators = FilterPolicy.operatorsOf(sample.type)
      const kept = (filter: FilterModel.ObjectFilter) =>
        Result.map(interpret(where(filter), [everyRow], everyType, options), (found) => found.matching)
      // On a list an element below the operand makes "is less than" hold for some element.
      const below = tag === "Array" || tag === "Numbers" ? 1 : 0
      const expected: { readonly [K in FilterPolicy.PropertyOperator]: number } = {
        Lt: below,
        Gt: 0,
        Lte: 1,
        Gte: 1,
        Eq: 1,
        In: 1,
        IsNull: 0,
        Contains: 1,
        ContainsText: 1,
        StartsWith: 1,
        EndsWith: 1
      }
      expect(
        A.map(operators, (operator) => {
          const filter = leaf(operator, propertyName(tag), sample.operand)
          return [operator, kept(filter), kept(FilterBehavior.not(filter))]
        })
      ).toEqual(
        A.map(operators, (operator) => [
          operator,
          Result.succeed(expected[operator]),
          Result.succeed(1 - expected[operator])
        ])
      )
    })
  })

  it.each([
    { tag: "Boolean", operator: "Lt" as const },
    { tag: "Integer", operator: "ContainsText" as const },
    { tag: "String", operator: "Contains" as const },
    { tag: "Struct", operator: "Eq" as const },
    { tag: "Date", operator: "StartsWith" as const }
  ])("refuses $operator on $tag, which the port does not allow", ({ tag, operator }) => {
    const operand = operator === "Lt" ? true : operator === "Eq" ? 1 : operator === "ContainsText" ? "3" : "x"
    const result = interpret(where(leaf(operator, propertyName(tag), operand)), [everyRow], everyType, options)
    expect(reasonsOf(result)).toEqual(["OperatorNotAllowed"])
  })

  it("refuses an empty text to a text leaf, which would keep every row with a value", () => {
    const run = (filter: FilterModel.ObjectFilter) =>
      reasonsOf(interpret(where(filter), [everyRow], everyType, options))
    expect([
      run(FilterBehavior.containsText(propertyName("String"), "")),
      run(FilterBehavior.startsWith(propertyName("String"), "   ")),
      run(FilterBehavior.endsWith(propertyName("Array"), "")),
      run(FilterBehavior.containsText(propertyName("String"), "a"))
    ]).toEqual([["OperandUnreadable"], ["OperandUnreadable"], ["OperandUnreadable"], []])
  })

  it("reads a value that is not its column's own as blank everywhere: no comparison, no sort, and 'is not set'", () => {
    const odd: DynamicRow = { ...everyRow, [propertyName("String")]: "odd", [propertyName("Integer")]: 21.5 }
    const rows = [everyRow, odd]
    const ids = (query: TableQuery) =>
      Result.map(interpret(query, rows, everyType, options), (found) =>
        A.map(found.rows, (row) => row[propertyName("String")])
      )
    const integerOf = propertyName("Integer")
    expect([
      ids(where(FilterBehavior.lt(integerOf, 1000))),
      ids(where(FilterBehavior.not(FilterBehavior.lt(integerOf, 1000)))),
      ids(where(FilterBehavior.isNull(integerOf))),
      ids(where(FilterBehavior.isNotNull(integerOf))),
      ids(TableQuery.make({ orderBy: [PropertyOrdering.make({ property: integerOf, direction: O.some("Desc") })] }))
    ]).toEqual([
      Result.succeed(["Washer"]),
      Result.succeed(["odd"]),
      Result.succeed(["odd"]),
      Result.succeed(["Washer"]),
      Result.succeed(["Washer", "odd"])
    ])
  })

  it("refuses an operand of the wrong family, and one the data type cannot read", () => {
    const run = (filter: FilterModel.ObjectFilter) =>
      reasonsOf(interpret(where(filter), [everyRow], everyType, options))
    expect(run(FilterBehavior.eq(propertyName("Integer"), "3"))).toEqual(["OperandMismatch"])
    expect(run(FilterBehavior.eq(propertyName("Integer"), 21.5))).toEqual(["OperandUnreadable"])
    expect(run(FilterBehavior.lt(propertyName("Decimal"), "4.5x"))).toEqual(["OperandUnreadable"])
    expect(run(FilterBehavior.gte(propertyName("Date"), "2023-02-30"))).toEqual(["OperandUnreadable"])
  })

  it("sorts on every scalar and refuses a list and a group of fields", () => {
    const sortOn = (tag: string) =>
      reasonsOf(
        interpret(
          TableQuery.make({ orderBy: [PropertyOrdering.make({ property: propertyName(tag) })] }),
          [everyRow],
          everyType,
          options
        )
      )
    const scalars = A.filter(PropertyTypeKind.literals, (tag) => tag !== "Array" && tag !== "Struct")
    expect(A.flatMap(scalars, sortOn)).toEqual([])
    expect([sortOn("Array"), sortOn("Struct"), sortOn("Numbers")]).toEqual([
      ["NotOrderable"],
      ["NotOrderable"],
      ["NotOrderable"]
    ])
  })

  it("collects every reason at once: an unknown property, an unknown sort key, a bad operand", () => {
    const query = TableQuery.make({
      where: O.some(
        FilterBehavior.every([
          FilterBehavior.eq("nowhere", "x"),
          FilterBehavior.eq(propertyName("Integer"), 2.5),
          FilterBehavior.gt(propertyName("Boolean"), true)
        ])
      ),
      orderBy: [PropertyOrdering.make({ property: PropertyApiName.make("elsewhere") })]
    })
    const result = interpret(query, [everyRow], everyType, options)
    // The port's check comes first: while it refuses, the operands are not read.
    expect(reasonsOf(result)).toEqual(["UnknownProperty", "OperatorNotAllowed", "UnknownSortProperty"])
    expect(Result.isFailure(result) && S.is(QueryRefused)(result.failure)).toBe(true)
  })

  it("reads the title and primary key selectors through the object type", () => {
    const title = FilterBehavior.containsText(Property.TitleProperty.make({}), "wash")
    const key = FilterBehavior.eq(Property.PrimaryKeyProperty.make({}), 3)
    const run = (filter: FilterModel.ObjectFilter) =>
      Result.map(interpret(where(filter), [everyRow], everyType, options), (found) => found.matching)
    expect([run(title), reasonsOf(interpret(where(key), [everyRow], everyType, options))]).toEqual([
      Result.succeed(1),
      ["OperandMismatch"]
    ])
  })

  it("reads a struct's field", () => {
    const field = Property.StructFieldOfProperty.make({
      propertyApiName: propertyName("Struct"),
      structFieldApiName: StructFieldApiName.make("quantity")
    })
    const run = (filter: FilterModel.ObjectFilter) =>
      Result.map(interpret(where(filter), [everyRow], everyType, options), (found) => found.matching)
    expect([run(FilterBehavior.gt(field, 6)), run(FilterBehavior.gt(field, 7))]).toEqual([
      Result.succeed(1),
      Result.succeed(0)
    ])
  })
})

// -----------------------------------------------------------------------------
// What each operator means
// -----------------------------------------------------------------------------

const items = Metadata.fromSpec({
  apiName: "Item",
  primaryKey: "sku",
  titleProperty: "name",
  properties: {
    sku: { dataType: "String", presence: "Required" },
    name: { dataType: "String", presence: "Required" },
    note: { dataType: "String", presence: "Optional" },
    cost: { dataType: "Decimal", presence: "Required" },
    big: { dataType: "Long", presence: "Required" },
    day: { dataType: "Date", presence: "Optional" },
    at: { dataType: "Timestamp", presence: "Optional" },
    lot: { dataType: "Boolean", presence: "Required" }
  }
})

type Item = typeof items extends Metadata<infer Row> ? Row : never

const item = (fields: Partial<Item>): Item => ({
  ...O.match(O.fromUndefinedOr(fields.name), { onNone: () => ({ sku: "S" }), onSome: (sku) => ({ sku }) }),
  name: "Thing",
  note: O.none(),
  cost: BigDecimal.fromStringUnsafe("1"),
  big: BigInt(0),
  day: O.none(),
  at: O.none(),
  lot: false,
  ...fields
})

const day = S.decodeOption(DateValue)

const itemOptions = (locale: string): HeldOptions<Item> => ({
  locale,
  search: [searchColumn({ reader: items.property("name") }), searchColumn({ reader: items.property("note") })]
})

const run: {
  (rows: ReadonlyArray<Item>, locale: string): (query: TableQuery) => ReadonlyArray<Item>
  (query: TableQuery, rows: ReadonlyArray<Item>, locale: string): ReadonlyArray<Item>
} = dual(
  3,
  (query: TableQuery, rows: ReadonlyArray<Item>, locale: string): ReadonlyArray<Item> =>
    Result.getOrThrow(interpret(query, rows, items, itemOptions(locale))).rows
)

const names = (rows: ReadonlyArray<Item>) => A.map(rows, (row) => row.name)
const skus = (rows: ReadonlyArray<Item>) => A.map(rows, (row) => row.sku)
const sortedBy: {
  (direction: "Asc" | "Desc"): (property: string) => TableQuery
  (property: string, direction: "Asc" | "Desc"): TableQuery
} = dual(2, (property: string, direction: "Asc" | "Desc") =>
  TableQuery.make({
    orderBy: [PropertyOrdering.make({ property: PropertyApiName.make(property), direction: O.some(direction) })]
  })
)

describe("text in the person's language", () => {
  it("sorts accents beside their letter, digits as numbers, capitals among lowercase", () => {
    const rows = A.map(["Zeta", "Item 10", "arbol", "Banana", "Árbol", "Item 2", "apple"], (name) => item({ name }))
    // Plain code-unit order would put every capital first and "Item 10" before "Item 2".
    expect(names(run(sortedBy("name", "Asc"), rows, readerTags.english))).toEqual([
      "apple",
      "arbol",
      "Árbol",
      "Banana",
      "Item 2",
      "Item 10",
      "Zeta"
    ])
  })

  it("sorts ñ after n in Spanish, and as an n in English", () => {
    const rows = A.map(["ñandu", "nube", "oso"], (name) => item({ name }))
    expect([
      names(run(sortedBy("name", "Asc"), rows, readerTags.spanish)),
      names(run(sortedBy("name", "Asc"), rows, readerTags.english))
    ]).toEqual([
      ["nube", "ñandu", "oso"],
      ["ñandu", "nube", "oso"]
    ])
  })

  it("matches the text leaves without case or accents, but ß is not ss", () => {
    const rows = A.map(["Árbol Grande", "Steel Towels — Ø12 µm Größe", "Washer"], (name) => item({ name }))
    const find = (filter: FilterModel.ObjectFilter) => names(run(where(filter), rows, readerTags.english))
    expect(find(FilterBehavior.containsText("name", "ARBOL"))).toEqual(["Árbol Grande"])
    expect(find(FilterBehavior.startsWith("name", "árbol g"))).toEqual(["Árbol Grande"])
    expect(find(FilterBehavior.endsWith("name", "GROSSE"))).toEqual([])
    expect(find(FilterBehavior.endsWith("name", "größe"))).toEqual(["Steel Towels — Ø12 µm Größe"])
    expect(find(FilterBehavior.containsText("name", "o12"))).toEqual([])
  })

  it("is equal only when it is the same text", () => {
    const rows = A.map(["Supplies", "supplies"], (name) => item({ name }))
    expect(names(run(where(FilterBehavior.eq("name", "Supplies")), rows, readerTags.english))).toEqual(["Supplies"])
  })
})

describe("a column of codes", () => {
  // Stored codes whose words order differently from the codes: "Zinc" reads "anode", "Apple" reads "pome".
  const words: Readonly<Record<string, string>> = { Zinc: "anode", Apple: "pome", Mango: "drupe" }
  const say = (value: unknown) => O.fromUndefinedOr(typeof value === "string" ? words[value] : undefined)
  const withWords = (locale: string): HeldOptions<Item> => ({
    ...itemOptions(locale),
    words: [{ property: "note", say }]
  })
  const notes = (rows: ReadonlyArray<Item>) => A.map(rows, (row) => O.getOrThrow(row.note))
  const rows = A.map(["Apple", "Zinc", "Kiwi", "Mango"], (code) => item({ name: code, note: O.some(code) }))
  const sortNotes: {
    (options: HeldOptions<Item>): (direction: "Asc" | "Desc") => string[]
    (direction: "Asc" | "Desc", options: HeldOptions<Item>): string[]
  } = dual(2, (direction: "Asc" | "Desc", options: HeldOptions<Item>) =>
    notes(Result.getOrThrow(interpret(sortedBy("note", direction), rows, items, options)).rows)
  )

  it("sorts by the words shown, a code with no words by its stored value, compared as other text", () => {
    // anode (Zinc), drupe (Mango), Kiwi (no words), pome (Apple): the words and the bare code in one text order.
    expect(sortNotes("Asc", withWords(readerTags.english))).toEqual(["Zinc", "Mango", "Kiwi", "Apple"])
    expect(sortNotes("Desc", withWords(readerTags.english))).toEqual(["Apple", "Kiwi", "Mango", "Zinc"])
  })

  // A code is text: words given for a column of numbers ("two", "ten") never reorder it.
  it("sorts a column of numbers in its own order, whatever words it is given", () => {
    const numberWords: Readonly<Record<string, string>> = { "2": "two", "10": "ten" }
    const sayNumber = (value: unknown) => O.fromUndefinedOr(numberWords[String(value)])
    const counts = A.map(["10", "2"], (count) => item({ name: count, big: BigInt(count) }))
    const sorted = interpret(sortedBy("big", "Asc"), counts, items, {
      ...itemOptions(readerTags.english),
      words: [{ property: "big", say: sayNumber }]
    })
    expect(names(Result.getOrThrow(sorted).rows)).toEqual(["2", "10"])
  })

  it("sorts by the stored code when the column gives no words", () => {
    expect(sortNotes("Asc", itemOptions(readerTags.english))).toEqual(["Apple", "Kiwi", "Mango", "Zinc"])
  })

  it("keeps a blank last both ways with words", () => {
    const withBlank = A.append(rows, item({ name: "none" }))
    const sorted = (direction: "Asc" | "Desc") =>
      A.map(
        Result.getOrThrow(interpret(sortedBy("note", direction), withBlank, items, withWords(readerTags.english))).rows,
        (row) => row.name
      )
    expect([A.last(sorted("Asc")), A.last(sorted("Desc"))]).toEqual([O.some("none"), O.some("none")])
  })
})

describe("numbers and days", () => {
  it("compares decimals exactly, never as floats", () => {
    const tenth = BigDecimal.fromStringUnsafe("0.1")
    const rows = [
      item({ name: "sum", cost: BigDecimal.sum(tenth, BigDecimal.fromStringUnsafe("0.2")) }),
      item({ name: "four and a half", cost: BigDecimal.fromStringUnsafe("4.5") }),
      item({ name: "a hair over", cost: BigDecimal.fromStringUnsafe("0.30000000000000001") })
    ]
    const find = (filter: FilterModel.ObjectFilter) => names(run(where(filter), rows, readerTags.english))
    expect(find(FilterBehavior.eq("cost", "4.50"))).toEqual(["four and a half"])
    expect(find(FilterBehavior.eq("cost", "0.3"))).toEqual(["sum"])
    expect(find(FilterBehavior.gt("cost", "0.3"))).toEqual(["four and a half", "a hair over"])
  })

  it("orders a long beyond 2^53", () => {
    const rows = [
      item({ name: "plus one", big: BigInt("9007199254740993") }),
      item({ name: "two to the 53", big: BigInt("9007199254740992") })
    ]
    expect(names(run(sortedBy("big", "Asc"), rows, readerTags.english))).toEqual(["two to the 53", "plus one"])
    expect(names(run(where(FilterBehavior.eq("big", "9007199254740993")), rows, readerTags.english))).toEqual([
      "plus one"
    ])
  })
})

describe("instants and yes or no", () => {
  const at = (iso: string) => O.some(DateTime.makeUnsafe(iso))

  it("orders instants by their time, not their text, a blank last both ways", () => {
    // The same day written in two offsets: as text "09:00+02:00" comes after "08:00Z", as a time it is before.
    const rows = [
      item({ name: "eight utc", at: at("2024-06-19T08:00:00.000Z") }),
      item({ name: "none" }),
      item({ name: "seven utc", at: at("2024-06-19T09:00:00.000+02:00") }),
      item({ name: "next day", at: at("2024-06-20T00:00:00.000Z") })
    ]
    expect([
      names(run(sortedBy("at", "Asc"), rows, readerTags.english)),
      names(run(sortedBy("at", "Desc"), rows, readerTags.english))
    ]).toEqual([
      ["seven utc", "eight utc", "next day", "none"],
      ["next day", "eight utc", "seven utc", "none"]
    ])
  })

  it("puts No before Yes, and Yes before No when reversed", () => {
    const rows = [item({ name: "yes", lot: true }), item({ name: "no", lot: false })]
    expect([
      names(run(sortedBy("lot", "Asc"), rows, readerTags.english)),
      names(run(sortedBy("lot", "Desc"), rows, readerTags.english))
    ]).toEqual([
      ["no", "yes"],
      ["yes", "no"]
    ])
  })

  it("puts the Yes group before the No group, though its sort puts No first", () => {
    const type = DataType.BooleanType.make({})
    const own = O.getOrThrow(valueOrder(type, readerTags.english))
    expect([
      A.sort([false, true], own),
      A.sort([false, true], groupOrder(own, "lot", type, { locale: readerTags.english }))
    ]).toEqual([
      [false, true],
      [true, false]
    ])
  })
})

describe("blanks", () => {
  const rows = [
    item({ name: "none", day: O.none() }),
    item({ name: "late", day: day("2025-01-02") }),
    item({ name: "also none", day: O.none() }),
    item({ name: "early", day: day("2019-01-02") })
  ]

  it("sort last both ways, in the order they had", () => {
    expect([
      names(run(sortedBy("day", "Asc"), rows, readerTags.english)),
      names(run(sortedBy("day", "Desc"), rows, readerTags.english))
    ]).toEqual([
      ["early", "late", "none", "also none"],
      ["late", "early", "none", "also none"]
    ])
  })

  it("never match a comparison, and Not keeps them", () => {
    const find = (filter: FilterModel.ObjectFilter) => names(run(where(filter), rows, readerTags.english))
    expect(find(FilterBehavior.lt("day", "2030-01-01"))).toEqual(["late", "early"])
    expect(find(FilterBehavior.not(FilterBehavior.lt("day", "2030-01-01")))).toEqual(["none", "also none"])
    expect(find(FilterBehavior.isNull("day"))).toEqual(["none", "also none"])
    expect(find(FilterBehavior.isNotNull("day"))).toEqual(["late", "early"])
  })

  it("include empty text, and 'is not' keeps blank rows", () => {
    const notes = [
      item({ name: "x", note: O.some("x") }),
      item({ name: "empty", note: O.some("") }),
      item({ name: "none" })
    ]
    const find = (filter: FilterModel.ObjectFilter) => names(run(where(filter), notes, readerTags.english))
    expect(find(FilterBehavior.isNull("note"))).toEqual(["empty", "none"])
    expect(find(FilterBehavior.ne("note", "x"))).toEqual(["empty", "none"])
  })
})

describe("combinators, lists and ties", () => {
  it("lets an empty In match every row, as the port says", () => {
    const rows = [item({ name: "a" }), item({ name: "b" })]
    expect(names(run(where(FilterBehavior.oneOf("name", [])), rows, readerTags.english))).toEqual(["a", "b"])
  })

  it("keeps tied rows in the order they were held", () => {
    const rows = [
      item({ sku: "A", lot: true }),
      item({ sku: "B", lot: false }),
      item({ sku: "C", lot: true }),
      item({ sku: "D", lot: false })
    ]
    const held = skus(rows)
    expect(skus(run(sortedBy("lot", "Asc"), rows, readerTags.english))).toEqual([held[1], held[3], held[0], held[2]])
    expect(skus(run(sortedBy("lot", "Desc"), rows, readerTags.english))).toEqual([held[0], held[2], held[1], held[3]])
  })

  it("matches an element operator on a list when some element matches", () => {
    const list = Metadata.fromObjectType(
      ObjectType.make({
        apiName: ObjectTypeApiName.make("Lists"),
        displayName: "Lists",
        primaryKey: PropertyApiName.make("id"),
        titleProperty: PropertyApiName.make("id"),
        properties: {
          [PropertyApiName.make("id")]: Property.PropertyDefinition.make({ dataType: string }),
          [PropertyApiName.make("sizes")]: Property.PropertyDefinition.make({ dataType: numbers.type })
        }
      })
    )
    const rows: ReadonlyArray<DynamicRow> = [
      { id: "small", sizes: [1, 2] },
      { id: "mixed", sizes: [1, 40] },
      { id: "none", sizes: [] }
    ]
    const ids = (filter: FilterModel.ObjectFilter) =>
      Result.map(interpret(where(filter), rows, list, options), (found) => A.map(found.rows, (row) => row.id))
    expect([
      ids(FilterBehavior.gt("sizes", 30)),
      ids(FilterBehavior.contains("sizes", 2)),
      ids(FilterBehavior.isNull("sizes"))
    ]).toEqual([Result.succeed(["mixed"]), Result.succeed(["small"]), Result.succeed(["none"])])
  })
})

describe("search", () => {
  it("needs every word, in any searched column, case and accents ignored", () => {
    const rows = [
      item({ name: "Steel Tube", note: O.some("Árbol") }),
      item({ name: "Steel Box" }),
      item({ name: "Tube Clamp" })
    ]
    const search = (text: string) => names(run(TableQuery.make({ search: text }), rows, readerTags.english))
    expect(search("steel tube")).toEqual(["Steel Tube"])
    expect(search("  ARBOL ")).toEqual(["Steel Tube"])
    expect(search("   ")).toEqual(["Steel Tube", "Steel Box", "Tube Clamp"])
    expect(wordsOf("  Größe  Árbol ", readerTags.english)).toEqual(["große", "arbol"])
  })

  it("counts what matched against what was held", () => {
    const rows = [item({ name: "Steel" }), item({ name: "Brass" })]
    const result = interpret(TableQuery.make({ search: "steel" }), rows, items, itemOptions(readerTags.english))
    expect(Result.map(result, ({ matching, held }) => [matching, held])).toEqual(Result.succeed([1, 2]))
  })
})

describe("the query as data", () => {
  it("starts empty and decodes a missing key to its default", () => {
    const decoded = Result.getOrThrow(S.decodeResult(TableQuery)({}))
    expect([decoded.where, decoded.orderBy, decoded.search]).toEqual([O.none(), [], ""])
    expect([TableQuery.empty.where, TableQuery.empty.orderBy, TableQuery.empty.search]).toEqual([O.none(), [], ""])
  })

  it("round-trips a query through its encoded form and refuses a search over 200 characters", () => {
    const query = TableQuery.make({
      where: O.some(FilterBehavior.every([FilterBehavior.containsText("name", "steel")])),
      orderBy: [PropertyOrdering.make({ property: PropertyApiName.make("name"), direction: O.some("Desc") })],
      search: "tube"
    })
    const encoded = Result.getOrThrow(S.encodeResult(TableQuery)(query))
    expect(encoded).toEqual({
      where: {
        type: "And",
        filters: [{ type: "ContainsText", property: { type: "Property", apiName: "name" }, value: "steel" }]
      },
      orderBy: [{ property: "name", direction: "Desc" }],
      search: "tube",
      within: []
    })
    expect(Result.getOrThrow(S.decodeResult(TableQuery)(encoded))).toEqual(query)
    assertDefined(S.decodeResult(TableQuery)({ search: Str.repeat(201)("x") }).pipe(Result.flip, Result.getOrThrow))
  })
})
