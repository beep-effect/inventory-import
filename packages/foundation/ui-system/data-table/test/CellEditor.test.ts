/**
 * The harness's value: what "Save as someone else" stores for each kind.
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as O from "effect/Option"

import { EditValue } from "@beep/table-schema/Edit"

import { theirValue } from "@inventory/data-table/CellEditor.rules"

describe("what the harness saves as someone else", () => {
  const decimal = EditValue.cases.Decimal.make({ value: BigDecimal.fromStringUnsafe("26.99") })

  it("raises a whole number by one, turns a yes or no over, and takes the next of a list, round to the first", () => {
    expect(theirValue(EditValue.cases.Integer.make({ value: 8 }), O.none())).toEqual(
      O.some(EditValue.cases.Integer.make({ value: 9 }))
    )
    expect(theirValue(EditValue.cases.Boolean.make({ value: true }), O.none())).toEqual(
      O.some(EditValue.cases.Boolean.make({ value: false }))
    )
    const units = O.some(["BX", "EA", "KG"])
    expect(theirValue(EditValue.cases.String.make({ value: "EA" }), units)).toEqual(
      O.some(EditValue.cases.String.make({ value: "KG" }))
    )
    expect(theirValue(EditValue.cases.String.make({ value: "KG" }), units)).toEqual(
      O.some(EditValue.cases.String.make({ value: "BX" }))
    )
    expect(theirValue(EditValue.cases.String.make({ value: "Washer" }), O.none())).toEqual(
      O.some(EditValue.cases.String.make({ value: "Washer (theirs)" }))
    )
  })

  it("has no value for a blank, a decimal, a day or a value not of the column's own", () => {
    expect(
      A.map([EditValue.cases.Blank.make({}), decimal, EditValue.cases.NotOwn.make({ shown: "21.5" })], (value) =>
        theirValue(value, O.none())
      )
    ).toEqual([O.none(), O.none(), O.none()])
  })
})
