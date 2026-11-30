/**
 * The item editor's form held to `readItemForm` and `formOf`, the rule and the opener it replaces (goals/forms, step
 * 6): on the same typed boxes, the form refuses exactly what the rule refused, each box with the rule's sentence, and
 * reads what the rule read into the same edit on the wire; and a stored item opens on the boxes `formOf` gave it. Then
 * the sentences written out.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ItemEdit, maxDescriptionLength } from "@inventory/catalog-contract/Item/Item.read"
import { active, discontinued, inactive } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { uoms } from "@inventory/catalog-contract/Item/values/Uom.value"
import { categories } from "@inventory/catalog-contract/values/Category.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { ItemFormReading, readItemForm } from "@inventory/catalog-domain/Item/ItemEdit.rules"
import { Problems } from "@inventory/form/Form"

import type { ItemBoxes } from "../src/ItemEdit.form.ts"
import {
  activeAndDiscontinued,
  boxesOf,
  costUnread,
  descriptionTooLong,
  itemEditForm,
  nameEmpty,
  quantityEmpty
} from "../src/ItemEdit.form.ts"
import { formOf } from "../src/ItemEditor.state.ts"

/** Records the old verdicts in case order, with the field names sorted independently of the reader. */
const fingerprint = (verdicts: ReadonlyArray<unknown>): Effect.Effect<string> =>
  Effect.promise(async () => {
    const bytes = new TextEncoder().encode(JSON.stringify(verdicts))
    const digest = await crypto.subtle.digest("SHA-256", bytes)
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
  })

const revision = 3

const good: ItemBoxes.Encoded = itemEditForm.blank({
  name: "Steel Coil",
  category: "raw-materials",
  uom: "KG",
  unitCost: "15.47",
  quantityOnHand: "1952"
})

/** Every box at once with something the rule refuses: the base the bad half of the sweep varies from. */
const bad: ItemBoxes.Encoded = {
  ...good,
  name: " ",
  description: Str.repeat(maxDescriptionLength + 1)("x"),
  unitCost: "3.65555",
  quantityOnHand: "",
  reorderPoint: "1.5",
  firstReceivedOn: "03/04/2026",
  discontinuedOn: "2026-02-30"
}

const names = ["", "   ", "Oak Foam Insert", "  Oak Foam Insert  ", Str.repeat(120)("n"), Str.repeat(121)("n")]
const descriptions = [
  "",
  "  ",
  "Foam insert, pine",
  "  padded  ",
  Str.repeat(maxDescriptionLength)("x"),
  ` ${Str.repeat(maxDescriptionLength)("x")} `,
  Str.repeat(maxDescriptionLength + 1)("x")
]
const costs = ["", " ", "abc", "0", "12.50", " 12.50 ", "3.65555", "1e3", "-1", "35,82", "00012.5", "999999999999.9999"]
const counts = ["", "  ", "0", "120", " 8 ", "1.5", "-3", "1,200", "999999999999", "1000000000000"]
const dates = ["", " ", "2026-03-04", " 2026-03-04 ", "03/04/2026", "2024-02-30", "2024-02-29", "0999-01-01"]
const switches = [true, false]

/** Each group of boxes varied together, every other box as in `base`: once from good boxes, once from bad ones. */
const sweep: ReadonlyArray<ItemBoxes.Encoded> = A.flatMap([good, bad], (base) => [
  ...A.flatMap(costs, (unitCost) =>
    A.flatMap(counts, (quantityOnHand) =>
      A.map(counts, (reorderPoint) => ({ ...base, unitCost, quantityOnHand, reorderPoint }))
    )
  ),
  ...A.flatMap(names, (name) =>
    A.flatMap(descriptions, (description) =>
      A.map(categories, (category) => ({ ...base, name, description, category }))
    )
  ),
  ...A.flatMap(dates, (firstReceivedOn) =>
    A.flatMap(dates, (discontinuedOn) =>
      A.flatMap(switches, (isActive) =>
        A.flatMap(switches, (lotTracked) =>
          A.map(uoms, (uom) => ({ ...base, firstReceivedOn, discontinuedOn, isActive, lotTracked, uom }))
        )
      )
    )
  )
])

/** The boxes a case is told by in a failure: every box but the description, which is given by its length. */
const labelOf = (boxes: ItemBoxes.Encoded): string =>
  A.join(
    [
      boxes.name,
      `description of ${Str.length(boxes.description)}`,
      boxes.unitCost,
      boxes.quantityOnHand,
      boxes.reorderPoint,
      boxes.firstReceivedOn,
      boxes.discontinuedOn,
      `${boxes.isActive}`
    ],
    " | "
  )

/** The edit on the wire, as the browser's client sends it. */
const onTheWire = S.encodeEffect(ItemEdit)

describe("the item form against readItemForm, on the same typed boxes", () => {
  it.effect(
    `refuses what the rule refuses with its sentences, and reads what it reads into the same edit (${sweep.length} cases)`,
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Problems> {
      const verdicts = yield* Effect.forEach(
        sweep,
        Effect.fnUntraced(function* (boxes): Effect.fn.Return<unknown, S.SchemaError | Problems> {
          const hand = readItemForm({ form: boxes, revision })
          const read = itemEditForm.read(boxes)
          if (ItemFormReading.$is("Problems")(hand)) {
            assertFailure(read, Problems.make({ form: O.none(), fields: hand.problems }))
            return ["problems", Object.entries(hand.problems).sort()]
          }
          const edited = yield* Effect.fromResult(read)
          const fromForm = yield* onTheWire(ItemEdit.make({ ...edited, revision }))
          const fromHand = yield* onTheWire(hand.edit)
          expect(fromForm, labelOf(boxes)).toEqual(fromHand)
          return ["edit", fromHand]
        }),
        { concurrency: 1 }
      )
      expect(yield* fingerprint(verdicts)).toBe("572507e88758aecd7db8c9ec934eb2d518958edb05e75019180bf5f73bac718f")
    })
  )
})

const stored = StoredItem.make({
  id: ItemId.make("5b0f8a3e-2c41-4c7e-9a55-0f3c1d2e4b6a"),
  sku: "HXB-0616",
  name: "Hex bolt M6",
  description: O.none(),
  category: "components",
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
  revision
})

const storedCosts = A.map(["0", "12.50", "0.0001", "999999999999.9999", "3"], BigDecimal.fromStringUnsafe)
const storedCounts = [0, 120, 999_999_999_999]
const storedReorders = [O.none(), O.some(0), O.some(40)]
const storedDescriptions = [O.none(), O.some("Foam insert, pine"), O.some(Str.repeat(maxDescriptionLength + 9)("d"))]
const storedStockings = [active, inactive, discontinued("2024-06-19")]
const storedReceived = [O.none(), O.some("2019-03-18")]

/** Stored items with every kind of value an editor opens on, one import's long description among them. */
const items: ReadonlyArray<StoredItem> = A.flatMap(storedCosts, (unitCost) =>
  A.flatMap(storedCounts, (quantityOnHand) =>
    A.flatMap(storedReorders, (reorderPoint) =>
      A.flatMap(storedDescriptions, (description) =>
        A.flatMap(storedStockings, (stocking) =>
          A.flatMap(storedReceived, (firstReceivedOn) =>
            A.map(switches, (lotTracked) =>
              StoredItem.make({
                ...stored,
                unitCost,
                quantityOnHand,
                reorderPoint,
                description,
                stocking,
                firstReceivedOn,
                lotTracked
              })
            )
          )
        )
      )
    )
  )
)

describe("a stored item's boxes against formOf", () => {
  it.effect(
    `opens on the boxes formOf gave, and reads back into the item's own values (${items.length} items)`,
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Problems> {
      const verdicts = yield* Effect.forEach(
        items,
        Effect.fnUntraced(function* (item): Effect.fn.Return<unknown, S.SchemaError> {
          const boxes = yield* boxesOf(item)
          expect(boxes).toEqual({ ...formOf(item) })
          return Object.entries(formOf(item)).sort()
        }),
        { concurrency: 1 }
      )
      expect(yield* fingerprint(verdicts)).toBe("3eb0105df1671e02f3e1c6c9004d51eb28fe9edb3469e35df955a81d80883528")
      // An item within what an edit may hold reads back as it is stored.
      yield* Effect.forEach(
        A.filter(items, (item) => !O.exists(item.description, (text) => Str.length(text) > maxDescriptionLength)),
        Effect.fnUntraced(function* (item): Effect.fn.Return<void, S.SchemaError | Problems> {
          const boxes = yield* boxesOf(item)
          const edited = yield* Effect.fromResult(itemEditForm.read(boxes))
          const back = yield* onTheWire(ItemEdit.make({ ...edited, revision }))
          const asStored = yield* onTheWire(ItemEdit.make({ ...item, revision }))
          expect(back).toEqual(asStored)
        }),
        { concurrency: 1, discard: true }
      )
    })
  )
})

describe("the item form's sentences", () => {
  const fields = (changed: Partial<ItemBoxes.Encoded>) =>
    Result.match(itemEditForm.read({ ...good, ...changed }), {
      onFailure: (said) => said.fields,
      onSuccess: () => ({})
    })

  it("names the description and its limit when it is too long, and reads one at the limit", () => {
    expect(fields({ description: Str.repeat(33_000)("x") })).toEqual({
      description: "Description is 33,000 characters long. It can hold 32,767: shorten it."
    })
    expect(descriptionTooLong(33_000)).toBe("Description is 33,000 characters long. It can hold 32,767: shorten it.")
    expect(fields({ description: Str.repeat(maxDescriptionLength)("x") })).toEqual({})
  })

  it("refuses an empty quantity and says so, and still reads a typed 0", () => {
    // Cleared, or spaces only: nothing is read as 0, so a slip never stores 0 for an item that holds 1952.
    A.forEach(["", "  "], (quantityOnHand) =>
      expect(fields({ quantityOnHand })).toEqual({ quantityOnHand: quantityEmpty })
    )
    expect(fields({ quantityOnHand: "0" })).toEqual({})
  })

  it("says every problem at once, the rule over two boxes on Active", () => {
    expect(fields({ name: "", unitCost: "abc", discontinuedOn: "2026-03-04" })).toEqual({
      name: nameEmpty,
      unitCost: costUnread,
      isActive: activeAndDiscontinued
    })
  })

  it.effect(
    "reads nothing the edit's own schema then refuses",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Problems> {
      const edited = yield* Effect.fromResult(
        itemEditForm.read({ ...good, description: Str.repeat(maxDescriptionLength)("x") })
      )
      const sent = yield* onTheWire(ItemEdit.make({ ...edited, revision: 1 }))
      expect(sent.name).toBe("Steel Coil")
    })
  )
})
