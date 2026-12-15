/**
 * Editor transitions preserve the opening boxes, the person's latest input, and the revision a save submits.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import * as ItemEditorState from "@inventory/catalog-web/Items/ItemEditor.state"
import { ItemSave } from "@inventory/catalog-web/Items/values/ItemSave.value"
import { noProblems, saidOfForm } from "@inventory/form/values/Problems.value"

import { EditedItem, encodeBoxesOf } from "../../src/Items/ItemEdit.form.ts"

const item = StoredItem.make({
  id: ItemId.make("5b0f8a3e-2c41-4c7e-9a55-0f3c1d2e4b6a"),
  sku: "HXB-0616",
  name: "Hex bolt M6",
  description: O.none(),
  category: "Components",
  uom: "BX",
  unitCost: BigDecimal.make(19n, 2),
  quantityOnHand: 500,
  reorderPoint: O.none(),
  stocking: active,
  lotTracked: false,
  tags: [],
  firstReceivedOn: O.none(),
  dimensions: O.none(),
  vendors: [],
  createdAt: DateTime.makeUnsafe("2026-11-19T05:06:15.445Z"),
  createdBy: "Dana Whitfield",
  revision: 3
})

const opened = Result.getOrThrow(encodeBoxesOf(item))
const kept = { ...opened, name: "Partly typed name" }
const typed = { ...opened, name: "Final name", quantityOnHand: "007" }
const edited = EditedItem.make(
  Struct.assign(item, { name: typed.name, quantityOnHand: 7, shelfCode: O.some(item.shelfCode) })
)
const clean = ItemEditorState.State.cases.Open.make({
  base: item,
  opened,
  initial: opened,
  problems: noProblems,
  notice: O.none()
})
const retried = ItemEditorState.State.cases.Open.make({
  base: StoredItem.make(Struct.assign(item, { revision: item.revision + 1 })),
  opened,
  initial: kept,
  problems: saidOfForm("Review the changed item."),
  notice: O.some("Another person saved changes.")
})
const save = ItemEditorState.Message.cases.Saved.make({ edited, typed })

describe("item editor transitions", () => {
  it("Opened replaces a previous draft and clears its refusal and notice", () => {
    const message = ItemEditorState.Message.cases.Opened.make({ base: item, opened })
    expect(ItemEditorState.update(retried, message)).toEqual({ state: clean, intents: [] })
  })

  it("Reopened restores the prepared revision, typed boxes, refusal and notice", () => {
    const message = ItemEditorState.Message.cases.Reopened.make({ editor: retried })
    expect(ItemEditorState.update(ItemEditorState.initial, message)).toEqual({ state: retried, intents: [] })
  })

  it("DraftKept changes only the current inputs", () => {
    const message = ItemEditorState.Message.cases.DraftKept.make({ initial: typed })
    expect(ItemEditorState.update(retried, message)).toEqual({ state: { ...retried, initial: typed }, intents: [] })
  })

  it("Saved closes the editor and sends the current revision and the SKU with the original and submitted boxes", () => {
    const expected = ItemSave.make({
      base: retried.base,
      edit: ItemEdit.make(Struct.assign(edited, { revision: retried.base.revision, sku: retried.base.sku })),
      opened,
      typed
    })
    expect(ItemEditorState.update(retried, save)).toEqual({
      state: ItemEditorState.initial,
      intents: [ItemEditorState.Intent.cases.Send.make({ save: expected })]
    })
  })

  it("Closed discards an open draft without submitting it", () => {
    const message = ItemEditorState.Message.cases.Closed.make({})
    expect(ItemEditorState.update(retried, message)).toEqual({ state: ItemEditorState.initial, intents: [] })
  })

  it("a closed editor ignores late draft and submit messages", () => {
    const message = ItemEditorState.Message.cases.DraftKept.make({ initial: typed })
    const closed = { state: ItemEditorState.State.cases.Closed.make({}), intents: [] }
    expect(ItemEditorState.update(ItemEditorState.initial, message)).toEqual(closed)
    expect(ItemEditorState.update(ItemEditorState.initial, save)).toEqual(closed)
  })
})
