/**
 * The editor's form says what is wrong with a box before anything is sent. The limit that hurt: a description
 * longer than an edit may hold was let through, and the browser then refused the edit without saying which box.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ItemEdit, maxDescriptionLength } from "@inventory/catalog-contract/Item/Item.read"
import type { ItemForm } from "@inventory/catalog-domain/Item/ItemEdit.rules"
import { ItemFormReading, readItemForm } from "@inventory/catalog-domain/Item/ItemEdit.rules"
import { Invariant } from "@inventory/kernel/Invariant"

const form: ItemForm = {
  name: "Steel Coil",
  description: "",
  category: "raw-materials",
  uom: "KG",
  unitCost: "15.47",
  quantityOnHand: "1952",
  reorderPoint: "",
  isActive: true,
  lotTracked: false,
  firstReceivedOn: "",
  discontinuedOn: ""
}

describe("the edit form", () => {
  it("names the description and its limit when it is too long, and reads one at the limit", () => {
    const tooLong = readItemForm({ form: { ...form, description: Str.repeat(33_000)("x") }, revision: 1 })
    expect(tooLong).toEqual(
      ItemFormReading.Problems({
        problems: { description: "Description is 33,000 characters long. It can hold 32,767: shorten it." }
      })
    )
    const atLimit = readItemForm({ form: { ...form, description: Str.repeat(maxDescriptionLength)("x") }, revision: 1 })
    expect(ItemFormReading.$is("Edit")(atLimit)).toBe(true)
  })

  it("refuses an empty quantity and says so, and still reads a typed 0", () => {
    const problem = "Quantity on hand is empty. Write it as digits, for example 120, or 0 when there is none."
    // Cleared, or spaces only: nothing is read as 0, so a slip never stores 0 for an item that holds 1952.
    for (const quantityOnHand of ["", "  "]) {
      expect(readItemForm({ form: { ...form, quantityOnHand }, revision: 1 })).toEqual(
        ItemFormReading.Problems({ problems: { quantityOnHand: problem } })
      )
    }
    expect(ItemFormReading.$is("Edit")(readItemForm({ form: { ...form, quantityOnHand: "0" }, revision: 1 }))).toBe(
      true
    )
  })

  it.effect(
    "reads nothing the edit's own schema then refuses",
    Effect.fnUntraced(function* (): Effect.fn.Return<undefined, S.SchemaError> {
      const read = readItemForm({ form: { ...form, description: Str.repeat(maxDescriptionLength)("x") }, revision: 1 })
      if (!ItemFormReading.$is("Edit")(read))
        return yield* Effect.die(Invariant.make({ message: "the form at its limits should read" }))
      // What the browser's client does before sending: encode the edit through the contract.
      const sent = yield* S.encodeEffect(ItemEdit)(read.edit)
      expect(sent.name).toBe("Steel Coil")
    })
  )
})
