/**
 * Checks the edits the item form sends, the validation messages beside each field, and the text and choices
 * shown when a stored item is opened. Recorded cases preserve the original form's behavior.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { UnknownValue } from "@beep/schema/Wire"

import { ItemEdit, maxDescriptionLength } from "@inventory/catalog-contract/Item/Item.read"
import { maxAisleLabelLength } from "@inventory/catalog-contract/Item/values/AisleLabel.value"
import { Count } from "@inventory/catalog-contract/Item/values/Count.value"
import { maxShelfCodeLength } from "@inventory/catalog-contract/Item/values/ShelfCode.value"
import { active, discontinued, inactive } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { uoms } from "@inventory/catalog-contract/Item/values/Uom.value"
import { categories } from "@inventory/catalog-contract/values/Category.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { Problems } from "@inventory/form/values/Problems.value"

import {
  ItemBoxes,
  activeAndDiscontinued,
  aisleLabelTooLong,
  boxesOf,
  costUnread,
  descriptionTooLong,
  itemEditForm,
  keepChangedBoxes,
  nameEmpty,
  quantityEmpty
} from "../../src/Items/ItemEdit.form.ts"
import type { DigestFailed } from "../support/promised.ts"
import { sha256 } from "../support/promised.ts"

/** Records the old verdicts in case order, with the field names sorted independently of the reader. */
const fingerprint = Effect.fnUntraced(function* (
  verdicts: ReadonlyArray<unknown>
): Effect.fn.Return<string, S.SchemaError | DigestFailed> {
  const json = yield* UnknownValue.FromJson.encodeEffect(verdicts)
  const bytes = new TextEncoder().encode(json)
  const digest = yield* sha256(bytes)
  return A.join(
    A.map(A.fromIterable(new Uint8Array(digest)), (byte) => Str.padStart(2, "0")(byte.toString(16))),
    ""
  )
})

const byField = Order.mapInput(Order.String, ([key]: readonly [string, unknown]) => key)

const revision = 3
/** The SKU an edit names: never a box, so the same whatever was typed. */
const sku = "HXB-0616"

const good: ItemBoxes.Encoded = itemEditForm.blank({
  name: "Steel Coil",
  category: "RawMaterials",
  uom: "KG",
  unitCost: "15.47",
  quantityOnHand: "1952"
})

describe("the boxes kept after another save", () => {
  it("keeps exactly what was typed, even if the edit codec reads it as the same amount", () => {
    expect(keepChangedBoxes({ ...good, unitCost: "15.470" }, good, { ...good, unitCost: "16" })).toEqual({
      ...good,
      unitCost: "15.470"
    })
  })

  it("takes the new text, switch and choice values for untouched boxes", () => {
    const latest: ItemBoxes.Encoded = { ...good, quantityOnHand: "2000", lotTracked: true, uom: "BX" }
    expect(keepChangedBoxes({ ...good }, good, latest)).toEqual(latest)
  })

  it("keeps the person's choice when both people changed the same box differently", () => {
    const typed: ItemBoxes.Encoded = { ...good, uom: "BX" }
    expect(keepChangedBoxes(typed, good, { ...good, uom: "EA" })).toEqual(typed)
  })

  it("shows the shared value when both people changed the same switch to the same value", () => {
    const typed: ItemBoxes.Encoded = { ...good, lotTracked: true }
    expect(keepChangedBoxes(typed, good, { ...typed })).toEqual(typed)
  })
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

/** The edit on the wire, as the browser's client sends it. */

describe("the item form against the recorded reader verdicts", () => {
  it.effect(
    `keeps the recorded field problems and wire edits (${sweep.length} cases)`,
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Problems | DigestFailed> {
      const verdicts = yield* Effect.forEach(
        sweep,
        Effect.fnUntraced(function* (boxes): Effect.fn.Return<unknown, S.SchemaError | Problems> {
          return yield* Result.match(itemEditForm.read(boxes), {
            onFailure: (problems) => {
              expect(problems.form).toEqual(O.none())
              return Effect.succeed(["problems", A.sort(R.toEntries(problems.fields), byField)])
            },
            onSuccess: (edited) =>
              // The aisle label, shelf code and SKU have their own assertions outside this recorded fingerprint.
              ItemEdit.encodeEffect(ItemEdit.make(Struct.assign(edited, { revision, sku }))).pipe(
                Effect.tap((wire) => Effect.sync(() => expect(wire.sku).toBe(sku))),
                Effect.map((wire) => ["edit", Struct.omit(wire, ["aisleLabel", "shelfCode", "sku"])])
              )
          })
        }),
        { concurrency: 1 }
      )
      const recorded = yield* fingerprint(verdicts)
      expect(
        recorded,
        "For a new field, omit that field from the verdicts before fingerprinting and add assertions for its validation and encoded value. If an existing field changed, compare its verdicts before updating the fingerprint."
      ).toBe("71e76ffc0afc8d1d4bbc7a84eea14c0aab17c24ce6a82a82f9a428e6fc826257")
    })
  )
})

const stored = StoredItem.make({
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
  revision
})

const storedCosts = A.map(["0", "12.50", "0.0001", "999999999999.9999", "3"], BigDecimal.fromStringUnsafe)
const storedCounts = [0, 120, 999_999_999_999]
const storedReorders = [O.none(), O.some(0), O.some(40)]
const storedDescriptions = [O.none(), O.some("Foam insert, pine"), O.some(Str.repeat(maxDescriptionLength + 9)("d"))]
const storedStockings = [active, inactive, discontinued(DateTime.makeUnsafe("2024-06-19"))]
const storedReceived = [O.none(), O.some(DateTime.makeUnsafe("2019-03-18"))]

/** Stored items with every kind of value an editor opens on, one import's long description among them. */
const items: ReadonlyArray<StoredItem> = A.flatMap(storedCosts, (unitCost) =>
  A.flatMap(storedCounts, (quantityOnHand) =>
    A.flatMap(storedReorders, (reorderPoint) =>
      A.flatMap(storedDescriptions, (description) =>
        A.flatMap(storedStockings, (stocking) =>
          A.flatMap(storedReceived, (firstReceivedOn) =>
            A.map(switches, (lotTracked) =>
              StoredItem.make(
                Struct.assign(stored, {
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
)

describe("a stored item's boxes against formOf", () => {
  it.effect(
    `opens on the boxes formOf gave, and reads back into the item's own values (${items.length} items)`,
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Problems | DigestFailed> {
      const verdicts = yield* Effect.forEach(
        items,
        Effect.fnUntraced(function* (item): Effect.fn.Return<unknown, S.SchemaError> {
          const boxes = yield* boxesOf(item)
          // The aisle label and shelf code have their own assertions below.
          return A.sort(R.toEntries(Struct.omit(boxes, ["aisleLabel", "shelfCode"])), byField)
        }),
        { concurrency: 1 }
      )
      const recorded = yield* fingerprint(verdicts)
      expect(
        recorded,
        "For a new box, omit that box from this fingerprint and add assertions for its initial value and round trip. If an existing box changed, compare its opened value before updating the fingerprint."
      ).toBe("e89c508e1812aa8e715b28f37db1d4e28b5fea1a5cb1c348e5d50c66e6489f91")
      // An item within what an edit may hold reads back as it is stored.
      yield* Effect.forEach(
        A.filter(items, (item) => !O.exists(item.description, (text) => Str.length(text) > maxDescriptionLength)),
        Effect.fnUntraced(function* (item): Effect.fn.Return<void, S.SchemaError | Problems> {
          const boxes = yield* boxesOf(item)
          const edited = yield* Effect.fromResult(itemEditForm.read(boxes))
          const back = yield* ItemEdit.encodeEffect(ItemEdit.make(Struct.assign(edited, { revision, sku: item.sku })))
          const asStored = yield* ItemEdit.encodeEffect(
            ItemEdit.make(Struct.assign(item, { revision, shelfCode: O.some(item.shelfCode) }))
          )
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

  it("names the aisle label and its limit when it is too long, and reads one at the limit", () => {
    expect(fields({ aisleLabel: Str.repeat(maxAisleLabelLength + 1)("a") })).toEqual({
      aisleLabel: "Aisle label is 65 characters long. It can hold 64: shorten it."
    })
    expect(aisleLabelTooLong(65)).toBe("Aisle label is 65 characters long. It can hold 64: shorten it.")
    expect(fields({ aisleLabel: Str.repeat(maxAisleLabelLength)("a") })).toEqual({})
  })

  it.effect(
    "reads an empty aisle label as none and sends null, and a typed one trimmed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Problems> {
      yield* Effect.forEach(
        ["", "   "],
        Effect.fnUntraced(function* (aisleLabel): Effect.fn.Return<void, S.SchemaError | Problems> {
          const edited = yield* Effect.fromResult(itemEditForm.read({ ...good, aisleLabel }))
          expect(edited.aisleLabel).toEqual(O.none())
          const sent = yield* ItemEdit.encodeEffect(ItemEdit.make(Struct.assign(edited, { revision: 1, sku })))
          expect(sent.aisleLabel).toBeNull()
        }),
        { concurrency: 1, discard: true }
      )
      const edited = yield* Effect.fromResult(itemEditForm.read({ ...good, aisleLabel: "  A3  " }))
      expect(edited.aisleLabel).toEqual(O.some("A3"))
      const sent = yield* ItemEdit.encodeEffect(ItemEdit.make(Struct.assign(edited, { revision: 1, sku })))
      expect(sent.aisleLabel).toBe("A3")
    })
  )

  it.effect(
    "opens a stored aisle label in its box and reads it back unchanged; an item with none opens empty",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Problems> {
      const labelled = StoredItem.make(Struct.assign(stored, { aisleLabel: O.some("Aisle 12, bay 4") }))
      const boxes = yield* boxesOf(labelled)
      expect(boxes.aisleLabel).toBe("Aisle 12, bay 4")
      const edited = yield* Effect.fromResult(itemEditForm.read(boxes))
      expect(edited.aisleLabel).toEqual(O.some("Aisle 12, bay 4"))
      expect((yield* boxesOf(stored)).aisleLabel).toBe("")
    })
  )

  it("reports an overlong shelf code at its box", () => {
    expect(fields({ shelfCode: Str.repeat(maxShelfCodeLength + 1)("x") })).toEqual({
      shelfCode: "Shelf code can hold up to 64 characters. Shorten it."
    })
    expect(fields({ shelfCode: Str.repeat(maxShelfCodeLength)("x") })).toEqual({})
  })

  it.effect(
    "opens the stored shelf code, sends it trimmed, and sends null when cleared",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Problems> {
      const coded = StoredItem.make(Struct.assign(stored, { shelfCode: O.some("B-04") }))
      const boxes = yield* boxesOf(coded)
      expect(boxes.shelfCode).toBe("B-04")
      expect((yield* boxesOf(stored)).shelfCode).toBe("")

      const edited = yield* Effect.fromResult(itemEditForm.read({ ...boxes, shelfCode: "  B-04  " }))
      const saved = yield* ItemEdit.encodeEffect(ItemEdit.make(Struct.assign(edited, { revision, sku })))
      expect(saved.shelfCode).toBe("B-04")

      const cleared = yield* Effect.fromResult(itemEditForm.read({ ...boxes, shelfCode: "" }))
      const clearedWire = yield* ItemEdit.encodeEffect(ItemEdit.make(Struct.assign(cleared, { revision, sku })))
      expect(clearedWire.shelfCode).toBeNull()
    })
  )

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
      const sent = yield* ItemEdit.encodeEffect(ItemEdit.make(Struct.assign(edited, { revision: 1, sku })))
      expect(sent.name).toBe("Steel Coil")
    })
  )
})

it.effect(
  "generates only counts for quantity and optional reorder point",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Arbitrary.SampleError> {
    const quantities = yield* Arbitrary.sampleEffect(Arbitrary.schema(ItemBoxes.fields.quantityOnHand), {
      seed: 42,
      count: 40
    })
    const reorder = yield* Arbitrary.sampleEffect(Arbitrary.schema(ItemBoxes.fields.reorderPoint), {
      seed: 42,
      count: 40
    })
    expect(A.every(quantities, Count.is)).toBe(true)
    expect(A.every(reorder, S.is(S.Option(Count)))).toBe(true)
  })
)
