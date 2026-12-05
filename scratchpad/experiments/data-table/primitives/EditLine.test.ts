/**
 * The line under the toolbar after a step of a cell's editor: a refused value or a conflict of a cell goes on Escape
 * and on Take; a saved edit's line, another cell's refusal and every other step leave the line as it was.
 */
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { CellAt, RecordKey } from "../table/Edit.ts"
import { Message } from "./CellEdit.state.ts"
import { EditLine } from "./EditLine.ts"
import { lineAfterStep } from "./EditLine.rules.ts"

const cellOf = (row: string, property: string) =>
  CellAt.make({ row: RecordKey.make(row), property: PropertyApiName.make(property) })

const quantity = cellOf("00000001-0000-4000-8000-000000000012", "quantityOnHand")
const cost = cellOf("00000001-0000-4000-8000-000000000012", "unitCost")

const refused = O.some(
  EditLine.make({
    lead: "Brass Pallet Wrap · Quantity on hand is not a whole number. Write it as digits, for example 120.",
    undo: false,
    after: [],
    about: O.some(quantity)
  })
)
const conflict = O.some(
  EditLine.make({
    lead: "Brass Pallet Wrap · Someone saved this item meanwhile: Qty on hand is now 1,681.",
    undo: false,
    after: [],
    about: O.some(quantity)
  })
)
const saved = O.some(
  EditLine.make({ lead: "Brass Pallet Wrap · Qty on hand: 1,680 to 12", undo: true, after: [], about: O.none() })
)

describe("the line after a step of a cell's editor", () => {
  it("a refused value's sentence goes on Escape", () => {
    expect(lineAfterStep(refused, quantity, Message.cases.Abandoned.make({}))).toEqual(O.none())
  })

  it("the conflict's sentence goes on Take, and on Escape", () => {
    expect(lineAfterStep(conflict, quantity, Message.cases.TookStored.make({}))).toEqual(O.none())
    expect(lineAfterStep(conflict, quantity, Message.cases.Abandoned.make({}))).toEqual(O.none())
  })

  it("Escape in another cell's editor leaves a refusal of this one, and a saved edit's line stays", () => {
    expect(lineAfterStep(refused, cost, Message.cases.Abandoned.make({}))).toBe(refused)
    expect(lineAfterStep(saved, quantity, Message.cases.Abandoned.make({}))).toBe(saved)
    expect(lineAfterStep(saved, quantity, Message.cases.TookStored.make({}))).toBe(saved)
    expect(lineAfterStep(O.none(), quantity, Message.cases.Abandoned.make({}))).toEqual(O.none())
  })

  it("every other step leaves the line as it was: typing, keeping one's own value", () => {
    const steps = [Message.cases.Typed.make({ text: "12" }), Message.cases.KeptMine.make({})]
    expect(A.map(steps, (message) => lineAfterStep(quantity, message)(conflict))).toEqual([conflict, conflict])
  })
})
