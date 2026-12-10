import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as BigDecimal from "effect/BigDecimal"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { withStatics } from "@beep/schema/SchemaUtils"
import {
  CellAt,
  CellEdit,
  ColumnAccess,
  EditLog,
  EditProblem,
  EditValue,
  RecordKey,
  Revision,
  SavedEdit
} from "@beep/table-schema/Edit"
import { PropertyApiName } from "@beep/table-schema/Identifier"

import { SaveRefused } from "@inventory/data-table/values/SaveRefused.value"

const schemas = [
  ["ColumnAccess", ColumnAccess],
  ["EditValue", EditValue],
  ["RecordKey", RecordKey],
  ["Revision", Revision],
  ["CellAt", CellAt],
  ["CellEdit", CellEdit],
  ["SavedEdit", SavedEdit],
  ["EditProblem", EditProblem],
  ["EditLog", EditLog]
] as const

const decimal = (digits: string) => EditValue.cases.Decimal.make({ value: BigDecimal.fromStringUnsafe(digits) })

describe("an edit as data", () => {
  it.each(schemas)("%s generates only valid values", (_name, schema) => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration({ runs: 50 })
  })

  it.effect.each(schemas)("%s encodes and decodes back to itself", ([_name, schema]) =>
    new TestSchema.Asserts(schema).verifyRoundTripEffect({ runs: 50 })
  )

  it("a saved edit is an edit is a cell", () => {
    const saved = SavedEdit.make({
      row: RecordKey.make("00000001-0000-4000-8000-000000000012"),
      property: PropertyApiName.make("quantityOnHand"),
      before: EditValue.cases.Integer.make({ value: 8 }),
      after: EditValue.cases.Integer.make({ value: 12 }),
      revision: 1,
      saved: 2
    })
    expect(saved).toBeInstanceOf(CellEdit)
    expect(saved).toBeInstanceOf(CellAt)
    assertTrue(S.is(CellEdit)(saved))
    assertTrue(CellAt.is(saved))
  })

  it.effect(
    "a decimal is read from its digits and refuses a JSON number",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, EditValue> {
      // The value as it arrives, written as JSON text: its digits in a string, then the same digits as a JSON number.
      const fromJson = S.fromJsonString(EditValue).pipe(
        withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
      )
      const asserts = new TestSchema.Asserts(fromJson)
      yield* asserts.decoding().succeedEffect('{"_tag":"Decimal","value":"1.005"}', decimal("1.005"))
      // A JSON number is refused: were it read, its value would fail the test.
      yield* Effect.flip(fromJson.decodeEffect('{"_tag":"Decimal","value":1.005}'))
    })
  )

  it("12.5 retyped as 12.50 is no change, and 12.5 is not 12.51", () => {
    const same = S.toEquivalence(EditValue)
    expect(same(decimal("12.5"), decimal("12.50"))).toBe(true)
    expect(same(decimal("12.5"), decimal("12.51"))).toBe(false)
    expect(same(EditValue.cases.Blank.make({}), EditValue.cases.String.make({ value: "" }))).toBe(false)
  })

  it("a revision starts at 1", () => {
    assertFalse(S.is(Revision)(0))
    assertTrue(S.is(Revision)(1))
    assertFalse(S.is(Revision)(1.5))
  })

  it("an empty log has no edits, no rows written and none out", () => {
    const log = EditLog.make({})
    expect(log.edits).toEqual([])
    assertTrue(S.is(EditLog)(log))
  })

  it("a refusal says which case it is", () => {
    const gone = SaveRefused.Gone({ row: RecordKey.make("x") })
    expect(SaveRefused.$is("Gone")(gone)).toBe(true)
    expect(SaveRefused.$is("Invalid")(gone)).toBe(false)
  })
})
