/**
 * The line under the toolbar after a step of a cell's editor: a refused value or a conflict of a cell goes on Escape
 * and on Take; a saved edit's line, another cell's refusal and every other step leave the line as it was. A value on
 * the line reads as its cell prints it.
 */
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"

import { readerTags } from "@beep/locale/LocaleTag"
import { CellAt, EditValue, RecordKey } from "@beep/table-schema/Edit"
import { PropertyApiName } from "@beep/table-schema/Identifier"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import type { FileMoved } from "@inventory/client/File.browser"
import { cellSentence, lineAfterStep } from "@inventory/data-table/EditLine.rules"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import { EditLine } from "@inventory/data-table/values/EditLine.value"
import { Message } from "@inventory/data-table/values/Message.value"

import { itemsTable } from "../../DataTable.data.tsx"
import { itemsDerived } from "../../ItemsDerived.data.ts"
import { loadSampleItems } from "../../source/SampleItems.layer.ts"

// The moment every cell is drawn at.
const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
const reading = readerSettings(now, readerTags.english)

const cellOf: {
  (property: string): (row: string) => CellAt
  (row: string, property: string): CellAt
} = dual(2, (row: string, property: string): CellAt =>
  CellAt.make({ row: RecordKey.make(row), property: PropertyApiName.make(property) })
)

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

describe("a value on the line, as its cell prints it", () => {
  const items = Result.getOrThrow(itemsTable)
  const columnOf = (name: string) => O.getOrThrow(A.findFirst(items.columns, (column) => column.property.name === name))
  const decimal = (text: string) => EditValue.cases.Decimal.make({ value: BigDecimal.fromStringUnsafe(text) })

  it.effect(
    "money with its symbol, a count with the unit its cell shows, as the row's cells print them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | FileProblem | FileMoved | ChunkNotLoaded> {
      const { Messy } = yield* loadSampleItems()
      const wrap = itemsDerived.row(O.getOrThrow(A.findFirst(Messy, (item) => item.name === "Brass Pallet Wrap")))
      const cost = columnOf("unitCost")
      const quantity = columnOf("quantityOnHand")
      expect(cellSentence(cost, wrap, decimal("0.57"), reading)).toEqual(O.some("$0.57"))
      expect(cellSentence(cost, wrap, decimal("1.005"), reading)).toEqual(O.some("$1.005"))
      expect(cellSentence(quantity, wrap, EditValue.cases.Integer.make({ value: 1680 }), reading)).toEqual(
        O.some("1,680 BX")
      )
      // The cell itself prints the same.
      expect(O.getOrThrow(cost.previewAs(wrap, O.getOrThrow(cost.writes), reading))).toBe("$0.57")
    })
  )

  it.effect(
    "a blank, and a value not of the column's own, have no cell words: the line writes them its own way",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | FileProblem | FileMoved | ChunkNotLoaded> {
      const { Messy } = yield* loadSampleItems()
      const row = itemsDerived.row(O.getOrThrow(A.head(Messy)))
      expect(cellSentence(columnOf("unitCost"), row, EditValue.cases.Blank.make({}), reading)).toEqual(O.none())
      expect(
        cellSentence(columnOf("quantityOnHand"), row, EditValue.cases.NotOwn.make({ shown: "21.5" }), reading)
      ).toEqual(O.none())
    })
  )
})
