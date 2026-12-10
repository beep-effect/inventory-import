import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Str from "effect/String"

import * as English from "@beep/locale/English"
import { ValueTypeApiName } from "@beep/table-schema/Identifier"
import { scalarPropertyType } from "@beep/table-schema/PropertyBehavior"
import { UntypedField, UntypedReason } from "@beep/table-schema/UntypedField.schema"

import { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import {
  alignsRight,
  formatFloat,
  formatMoney,
  formatWhole,
  mismatchSentence
} from "@inventory/data-table/CellFormat.rules"
import { leftOutSentence, untypedFieldSentence } from "@inventory/data-table/UntypedNote.rules"

// The identifier the table gives the unit cost's column: the one the catalog's schema declares.
const unitCostIdentifier = O.fromNullishOr(SchemaAST.resolveIdentifier(UnitCost.ast))

const moneyOf = (digits: string) => Effect.map(S.decodeEffect(UnitCost)(digits), formatMoney(English.formatters))

describe("formatMoney", () => {
  it.effect(
    "reads a unit cost from its digits, keeping every one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const shown = yield* Effect.forEach(["874.07", "1.005", "12.3300", "999999999999.9999"], moneyOf, {
        concurrency: 1
      })
      expect(shown).toEqual(["$874.07", "$1.005", "$12.33", "$999,999,999,999.9999"])
    })
  )
})

describe("formatWhole", () => {
  it("separates thousands", () => {
    expect(formatWhole(1234567, English.formatters)).toBe("1,234,567")
    expect(formatWhole(12345678901234567890n, English.formatters)).toBe("12,345,678,901,234,567,890")
  })
})

describe("alignsRight", () => {
  it("lines numbers up on the right, and nothing else", () => {
    expect(alignsRight(scalarPropertyType("Integer"))).toBe(true)
    expect(alignsRight(scalarPropertyType("Decimal"))).toBe(true)
    expect(alignsRight(scalarPropertyType("String"))).toBe(false)
  })
})

describe("mismatchSentence", () => {
  it("says what the column expected, for a data type and for a value type", () => {
    expect(mismatchSentence("Integer")).toBe("Not a whole number")
    expect(O.map(unitCostIdentifier, mismatchSentence)).toEqual(O.some("Not a valid unit cost"))
  })
})

describe("untypedFieldSentence", () => {
  const reasons: ReadonlyArray<UntypedReason> = [
    UntypedReason.cases.UnknownDeclaration.make({ identifier: unitCostIdentifier }),
    UntypedReason.cases.UnknownDeclaration.make({ identifier: O.none() }),
    UntypedReason.cases.MixedUnion.make({ members: 3 }),
    UntypedReason.cases.NonStringLiterals.make({}),
    UntypedReason.cases.Tuple.make({}),
    UntypedReason.cases.IndexSignature.make({}),
    UntypedReason.cases.Recursive.make({}),
    UntypedReason.cases.NoTableType.make({ astTag: "Unknown" }),
    UntypedReason.cases.NestedAbsence.make({}),
    UntypedReason.cases.AbsentElement.make({}),
    UntypedReason.cases.SymbolKey.make({ description: O.some("probe") }),
    UntypedReason.cases.NotAName.make({ name: "" }),
    UntypedReason.cases.ValueTypeDisagrees.make({
      identity: ValueTypeApiName.make("Sku"),
      declared: "String",
      found: "Integer"
    }),
    UntypedReason.cases.NotAPrimaryKey.make({ found: "Struct" }),
    UntypedReason.cases.NotAField.make({}),
    UntypedReason.cases.NotARow.make({})
  ]

  it("covers every reason", () => {
    const firstOccurrences = A.map(R.values(UntypedReason.guards), (guard) =>
      A.findFirstIndex(reasons, guard).pipe(O.getOrThrow)
    )
    expect(firstOccurrences).toEqual(A.sort(firstOccurrences, Num.Order))
  })

  it("names the field in every sentence, and says something after it", () => {
    for (const reason of reasons) {
      const sentence = untypedFieldSentence(UntypedField.make({ path: ["vendors", "[]", "unitCost"], reason }))
      expect(Str.startsWith(sentence, "Vendors › each › Unit cost: ")).toBe(true)
      expect(sentence.length).toBeGreaterThan("Vendors › each › Unit cost: ".length + 10)
    }
  })

  it("tells the person writing the table what to do with stocking", () => {
    const field = UntypedField.make({ path: ["stocking"], reason: UntypedReason.cases.MixedUnion.make({ members: 3 }) })
    expect(untypedFieldSentence(field)).toBe(
      "Stocking: one of 3 different shapes. A column shows one kind of value: leave it out of the table by name."
    )
  })

  it("tells the person reading a working table what was left out, as what happened", () => {
    const field = UntypedField.make({ path: ["stocking"], reason: UntypedReason.cases.MixedUnion.make({ members: 3 }) })
    expect(leftOutSentence(field)).toBe("Stocking is not shown: it holds one of 3 different shapes.")
  })

  it("names the row when the path is empty", () => {
    const field = UntypedField.make({ path: [], reason: UntypedReason.cases.NotARow.make({}) })
    expect(untypedFieldSentence(field)).toBe("The row: not a row of named fields. Give the row's own schema.")
  })
})

describe("a single-precision number", () => {
  it("reads in its fewest digits, as it was written", () => {
    expect(
      A.map([Math.fround(1.1), Math.fround(2.2), Math.fround(1234.5), 0, Math.fround(-0.3)], (value) =>
        formatFloat(value, English.formatters)
      )
    ).toEqual(["1.1", "2.2", "1,234.5", "0", "-0.3"])
  })
})
