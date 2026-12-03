/**
 * A check's name is `<table>_<column>_<rule>` in camelCase (TB-10): every name the schema generates is valid, reads
 * back into the same parts, and a name of any other form is not read as one.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { CheckName, CheckParts } from "@beep/d1/D1Check"

const names = new TestSchema.Asserts(CheckName)

describe("a check's name", () => {
  it("CheckName generates only valid values", () => {
    names.arbitrary().verifyGeneration()
    new TestSchema.Asserts(CheckParts).arbitrary().verifyGeneration()
  })

  it.effect("CheckName writes its parts back as the name they were read from", () => names.verifyRoundTripEffect())

  it.effect.each([
    ["item_uom_known", { table: "item", column: "uom", rule: "known" }],
    ["item_quantityOnHand_count", { table: "item", column: "quantityOnHand", rule: "count" }],
    ["importBatchRow_takeBack_together", { table: "importBatchRow", column: "takeBack", rule: "together" }],
    ["note2_body1_nonempty", { table: "note2", column: "body1", rule: "nonempty" }]
  ] as const)(
    "reads %s into its table, column and rule",
    Effect.fnUntraced(function* ([name, parts]): Effect.fn.Return<void> {
      yield* names.decoding().succeedEffect(name, CheckParts.make(parts))
    })
  )

  // Two parts, four parts, an empty part, a leading digit, snake_case and beep-effect's `_check` suffix.
  it.each([
    "note_body",
    "item_uom_known_check",
    "item__known",
    "1item_uom_known",
    "item_quantity-on-hand_count",
    "item uom known",
    ""
  ])("does not read %s as a check's name", (name) => {
    expect(S.decodeUnknownOption(CheckName)(name)).toEqual(O.none())
  })
})
