/**
 * What a UoM pick says of the row's quantities before it saves.
 */
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { EditValue } from "@beep/table-schema/Edit"

import { itemNoticeOf, uomNotice, uomNoticeSentence } from "../../source/ItemNotices.rules.ts"
import type { ItemRow } from "../../source/ItemsSource.service.ts"

const unit = (value: string) => EditValue.cases.String.make({ value })

describe("a UoM pick's notice", () => {
  it("says both quantities in the decision's words, and Qty on hand alone where there is no reorder point", () => {
    expect(uomNoticeSentence({ unit: "EA", quantity: 2455, reorder: O.some(312) })).toBe(
      "Qty on hand will read 2,455 EA; Reorder point 312 EA"
    )
    expect(uomNoticeSentence({ unit: "EA", quantity: 12, reorder: O.none() })).toBe("Qty on hand will read 12 EA")
  })

  it("says nothing for the unit the row has, and only UoM has a notice", () => {
    const row: Pick<ItemRow, "uom" | "quantityOnHand" | "reorderPoint"> = {
      uom: "BX",
      quantityOnHand: 2455,
      reorderPoint: O.none()
    }
    expect(uomNotice(row, unit("BX"))).toEqual(O.none())
    expect(uomNotice(row, unit("EA"))).toEqual(O.some("Qty on hand will read 2,455 EA"))
    expect(A.map(["uom", "quantityOnHand", "name"], (name) => O.isSome(itemNoticeOf(name)))).toEqual([
      true,
      false,
      false
    ])
  })
})
