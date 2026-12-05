import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Arbitrary from "effect/Arbitrary"
import * as BigDecimal from "effect/BigDecimal"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { itemsTable } from "../DataTable.data.tsx"
import { everyTypeTable } from "../EveryType.data.tsx"
import { CalendarDay } from "@beep/schema/LocalDate"
import type { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
import { sharedCodec } from "@beep/table-schema/ValueBehavior"
import { DecimalText } from "@beep/table-schema/Value"
import { itemFormWords, itemReadingOf } from "../source/ItemReadings.data.ts"
import { EditValue } from "@beep/table-schema/Edit"
import { floorReading, readingOf } from "@inventory/data-table/EditReading.rules"
import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"

const items = Result.getOrThrow(itemsTable)
const everyType = Result.getOrThrow(everyTypeTable)

const itemColumn = (name: string) =>
  O.getOrThrow(A.findFirst(items.columns, (column) => column.property.name === name))

const everyColumn = (type: PropertyTypeKind) =>
  O.getOrThrow(A.findFirst(everyType.columns, (column) => column.property.definition.dataType.type === type))

// The Items table's box for a column: its own reading, as the table names it.
const itemsBox = (name: string) => readingOf(items.kit, itemColumn(name), itemReadingOf(itemColumn(name)))
// The Every type table's box for a column of a type: it names none, so its value type's or the floor's.
const everyBox = <Row>(column: ResolvedColumn<Row>) => readingOf(everyType.kit, column, O.none())

const sameValue = S.toEquivalence(EditValue)

// What a box says of a text it refuses: the sentence, and nothing else written.
const said = (box: S.Codec<EditValue, string>, text: string) =>
  Result.match(S.decodeResult(box)(text), {
    onSuccess: () => "read",
    onFailure: (error) => error.message
  })

describe("how a cell's box reads what is typed", () => {
  it.each([
    ["21.5", "quantityOnHand", itemFormWords.quantityUnread],
    ["1,000", "quantityOnHand", itemFormWords.quantityUnread],
    ["", "quantityOnHand", itemFormWords.quantityEmpty],
    ["12.12345", "unitCost", itemFormWords.costUnread],
    ["03/04/2026", "firstReceivedOn", itemFormWords.receivedUnread],
    ["", "name", itemFormWords.nameEmpty],
    [Str.repeat(121)("x"), "name", itemFormWords.nameTooLong],
    ["5.5", "reorderPoint", itemFormWords.reorderUnread]
  ] as const)("%j in %s says Items' own sentence", (typed, column, sentence) => {
    expect(said(itemsBox(column), typed)).toContain(sentence)
  })

  it.each([
    ["-5", "quantityOnHand", "Qty on hand cannot be below 0."],
    [" -120 ", "quantityOnHand", "Qty on hand cannot be below 0."],
    ["-5", "reorderPoint", "Reorder point cannot be below 0."]
  ] as const)("%j in %s is refused in its own words, naming the column", (typed, column, sentence) => {
    expect(said(itemsBox(column), typed)).toBe(sentence)
  })

  it.each([
    ["-21.5", "quantityOnHand", itemFormWords.quantityUnread],
    ["-0", "quantityOnHand", itemFormWords.quantityUnread],
    ["--5", "quantityOnHand", itemFormWords.quantityUnread]
  ] as const)("%j in %s is not a whole number below 0, and keeps Items' sentence", (typed, column, sentence) => {
    expect(said(itemsBox(column), typed)).toBe(sentence)
  })

  it("4.5x in a decimal column the table names no reading for says the floor's words, naming the column", () => {
    const column = everyColumn("Decimal")
    expect(said(everyBox(column), "4.5x")).toContain(
      `${column.label} is not a number. Write it as digits, for example 12.50.`
    )
  })

  it("1.005 reads as 1.005 exactly, on the floor and as a cost", () => {
    const exact = EditValue.cases.Decimal.make({ value: BigDecimal.fromStringUnsafe("1.005") })
    for (const box of [everyBox(everyColumn("Decimal")), itemsBox("unitCost")]) {
      const read = Result.getOrThrow(S.decodeResult(box)("1.005"))
      expect(sameValue(read, exact)).toBe(true)
    }
  })

  it("Items' boxes read what Items' form reads", () => {
    const read = (column: string, typed: string) => Result.getOrThrow(S.decodeResult(itemsBox(column))(typed))
    expect(read("name", "  Brass Washer M6 ")).toEqual(EditValue.cases.String.make({ value: "Brass Washer M6" }))
    expect(read("quantityOnHand", "12")).toEqual(EditValue.cases.Integer.make({ value: 12 }))
    expect(read("quantityOnHand", "0")).toEqual(EditValue.cases.Integer.make({ value: 0 }))
    expect(read("reorderPoint", "")).toEqual(EditValue.cases.Blank.make({}))
    expect(read("firstReceivedOn", "")).toEqual(EditValue.cases.Blank.make({}))
    const day = Result.getOrThrow(S.decodeResult(CalendarDay)("2024-06-19"))
    expect(read("firstReceivedOn", "2024-06-19")).toEqual(EditValue.cases.Date.make({ value: day }))
  })

  it("a text the floor reads is kept as typed: only the column's own rule trims", () => {
    const column = everyColumn("String")
    const read = Result.getOrThrow(S.decodeResult(everyBox(column))("  spaced  "))
    expect(read).toEqual(EditValue.cases.String.make({ value: "  spaced  " }))
  })

  it("a column that lists its values reads only one of them", () => {
    const uom = itemColumn("uom")
    const box = readingOf(items.kit, uom, O.none())
    expect(Result.isSuccess(S.decodeResult(box)("EA"))).toBe(true)
    expect(said(box, "Boxes")).toContain(`${uom.label} is not one of its values. Pick one from the list.`)
  })

  it("an empty box on a column that may not be empty is refused, and on one that may be reads blank", () => {
    const reading = floorReading(itemColumn("uom"))
    expect(Result.isFailure(reading.read(""))).toBe(true)
    expect(floorReading(itemColumn("discontinuedOn")).read("")).toEqual(Result.succeed(EditValue.cases.Blank.make({})))
  })

  it("a value not its column's own opens as the words its cell said", () => {
    const box = itemsBox("quantityOnHand")
    expect(Result.getOrThrow(S.encodeResult(box)(EditValue.cases.NotOwn.make({ shown: "21.5" })))).toBe("21.5")
    expect(Result.getOrThrow(S.encodeResult(box)(EditValue.cases.Blank.make({})))).toBe("")
  })

  const roundTrip = <A>(box: S.Codec<EditValue, string>, make: (value: A) => EditValue) => (value: A) => {
    const value_ = make(value)
    const text = Result.getOrThrow(S.encodeResult(box)(value_))
    expect(sameValue(Result.getOrThrow(S.decodeResult(box)(text)), value_)).toBe(true)
  }

  it.prop("a yes or no written in its box reads back as itself", [Arbitrary.schema(sharedCodec.Boolean)], ([value]) =>
    roundTrip(everyBox(everyColumn("Boolean")), (held: boolean) => EditValue.cases.Boolean.make({ value: held }))(value)
  )

  it.prop("a whole number in its box reads back as itself", [Arbitrary.schema(sharedCodec.Integer)], ([value]) =>
    roundTrip(everyBox(everyColumn("Integer")), (held: number) => EditValue.cases.Integer.make({ value: held }))(value)
  )

  it.prop("a decimal written in its box reads back as itself", [Arbitrary.schema(DecimalText)], ([value]) =>
    roundTrip(everyBox(everyColumn("Decimal")), (held: BigDecimal.BigDecimal) =>
      EditValue.cases.Decimal.make({ value: held })
    )(value)
  )

  it.prop(
    "a text written in its box reads back as itself",
    [Arbitrary.schema(sharedCodec.String.check(S.isMinLength(1)))],
    ([value]) =>
      roundTrip(everyBox(everyColumn("String")), (held: string) => EditValue.cases.String.make({ value: held }))(value)
  )

  it.prop("a day written in its box reads back as itself", [Arbitrary.schema(sharedCodec.Date)], ([value]) =>
    roundTrip(everyBox(everyColumn("Date")), (held: typeof value) => EditValue.cases.Date.make({ value: held }))(value)
  )

  it.prop("a cost in Items' box reads back as itself", [Arbitrary.schema(DecimalText.pipe(S.toType))], ([value]) => {
    const typed = BigDecimal.format(value)
    const cost = Result.getOrUndefined(S.decodeResult(itemsBox("unitCost"))(typed))
    // Only a cost Items' reader takes: up to four decimals, not below zero.
    if (cost !== undefined) roundTrip(itemsBox("unitCost"), (held: EditValue) => held)(cost)
  })
})
