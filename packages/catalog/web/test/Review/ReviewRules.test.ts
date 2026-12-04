/**
 * Rules of the review where a wrong result hides a row or stores a wrong value: a stored SKU on a row that does not
 * read yet, an item named "Total", a year written with two digits, a tags cell of separators only, a vendor cost in
 * quotes, and what an edit of one item may not say.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { discontinued, inactive, stockingOf } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import type { Review } from "@inventory/catalog-domain/Review/Review.rules"
import { noHistory, review } from "@inventory/catalog-domain/Review/Review.rules"

import { cost, digits } from "../support/cost.ts"
import { stage, textFile } from "../support/files.ts"

const head =
  "sku,name,description,category,uom,unit_cost,quantity_on_hand,reorder_point,is_active,lot_tracked,tags,first_received_on,discontinued_on,dimensions,vendors"

/** One row under the schema's own headings; the values given replace the plain ones. */
const lineStart = { sku: "ABC-0001", name: "Steel Tube", cost: "9.5", tags: "", received: "", vendors: "" }
const line = (values: typeof lineStart): string =>
  A.join(
    [
      values.sku,
      values.name,
      "",
      "components",
      "EA",
      values.cost,
      "4",
      "",
      "true",
      "false",
      values.tags,
      values.received,
      "",
      "",
      values.vendors
    ],
    ","
  )

const reviewed: {
  (storedItems: ReadonlyArray<ItemFields>): (rows: ReadonlyArray<string>) => Effect.Effect<Review>
  (rows: ReadonlyArray<string>, storedItems: ReadonlyArray<ItemFields>): Effect.Effect<Review>
} = dual(2, (rows: ReadonlyArray<string>, storedItems: ReadonlyArray<ItemFields>): Effect.Effect<Review> =>
  Effect.map(stage(textFile(A.join([head, ...rows], "\n"))), (table) =>
    review({ formatters: englishReviewFormatters, ...noHistory, table, choices: [], decisions: {}, storedItems })
  )
)

const rowOf: {
  (rowNumber: number): (result: Review) => Review["rows"][number]
  (result: Review, rowNumber: number): Review["rows"][number]
} = dual(2, (result: Review, rowNumber: number): Review["rows"][number] => {
  const expectedSome1 = A.findFirst(result.rows, (row) => row.rowNumber === rowNumber)
  assertTrue(O.isSome(expectedSome1), "expected A.findFirst(result.rows, (row) => row.rowNumber === rowNumber)")
  return expectedSome1.value
})

describe("a second import", () => {
  it.effect(
    "counts a row whose SKU reads and is stored as Already there though another cell does not read, and keeps a SKU that does not read yet waiting",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const first = yield* reviewed(
        [line({ ...lineStart, sku: "AWP-1853" }), line({ ...lineStart, sku: "TBD-0002" })],
        []
      )
      const stored = A.filterMap(
        first.rows,
        Filter.fromPredicateOption((row) => row.item)
      )
      expect(stored.length).toBe(2)
      // The same two SKUs again: one in lower case (its own proposal is open), one with a cost nobody can read.
      const again = yield* reviewed(
        [line({ ...lineStart, sku: "awp-1853" }), line({ ...lineStart, sku: "TBD-0002", cost: "TBD" })],
        stored
      )
      expect([again.counts.already, again.counts.decision, again.counts.cannot]).toEqual([1, 1, 0])
      const expectedSome2 = rowOf(again, 2).reason
      assertTrue(O.isSome(expectedSome2), "expected rowOf(again, 2).reason")
      expect(expectedSome2.value).toEqual(RowReason.cases.InvalidSku.make({ cell: "awp-1853" }))
      // The item is stored: the row adds nothing, and its unread cost is not asked for.
      expect([rowOf(again, 3).status, rowOf(again, 3).reason, rowOf(again, 3).item]).toEqual([
        "Already",
        O.some(RowReason.cases.AlreadyThere.make({ sku: "TBD-0002" })),
        O.none()
      ])
    })
  )
})

describe("a total row", () => {
  it.effect(
    'is a row that says "Total" and has no SKU; an item named Total is an item, and counted',
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* reviewed(
        [line({ ...lineStart, name: "Total" }), line({ ...lineStart, sku: "", name: "Total" })],
        []
      )
      expect([result.counts.rows, result.counts.ready, result.totalRows]).toEqual([1, 1, [3]])
      const expectedSome3 = rowOf(result, 2).item
      assertTrue(O.isSome(expectedSome3), "expected rowOf(result, 2).item")
      expect(expectedSome3.value.name).toBe("Total")
    })
  )
})

describe("a date whose year has two digits", () => {
  it.effect(
    "gets no proposal: the row cannot be imported until the person types the date",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* reviewed([line({ ...lineStart, received: "13/04/98" })], [])
      const row = rowOf(result, 2)
      expect([row.outcome, row.values.firstReceivedOn, row.changes]).toEqual(["Cannot", "13/04/98", []])
      expect([row.problems[0]?.proposal, row.proposals]).toEqual([O.none(), []])
      const expectedSome4 = row.reason
      assertTrue(O.isSome(expectedSome4), "expected row.reason")
      expect(expectedSome4.value).toEqual(RowReason.cases.ShortYear.make({ field: "firstReceivedOn", raw: "13/04/98" }))
    })
  )
})

describe("reasons", () => {
  it.effect(
    'reads a tags cell of separators only as empty, and a vendor cost in quotes ("7.50") from its digits',
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const vendors = '"[{""vendor_name"":""Acme Industrial"",""unit_cost"":""7.50"",""is_preferred"":false}]"'
      const result = yield* reviewed(
        [line({ ...lineStart, tags: "|" }), line({ ...lineStart, sku: "ABC-0002", vendors })],
        []
      )
      const expectedSome5 = rowOf(result, 2).item
      assertTrue(O.isSome(expectedSome5), "expected rowOf(result, 2).item")
      expect([rowOf(result, 2).status, expectedSome5.value.tags]).toEqual(["Ready", []])
      const expectedSome6 = rowOf(result, 3).item
      assertTrue(O.isSome(expectedSome6), "expected rowOf(result, 3).item")
      const vendor = A.head(expectedSome6.value.vendors)
      assertTrue(O.isSome(vendor), "the reviewed row has its expected vendor")
      expect([rowOf(result, 3).status, digits(vendor.value.unitCost)]).toEqual(["Ready", "7.5"])
    })
  )
})

describe("a unit cost", () => {
  const costs = new TestSchema.Asserts(UnitCost)
  // Two costs are the same when their values are, as the codec's own equivalence says: never by the fields a decimal
  // happens to keep inside it.
  const sameCost = S.toEquivalence(UnitCost)

  it.effect.each([
    { text: "12.50", shortest: "12.5" },
    { text: "012.5", shortest: "12.5" },
    { text: "0.0100", shortest: "0.01" },
    { text: "7", shortest: "7" }
  ])(
    "reads $text as the decimal it says, and writes it as $shortest",
    Effect.fnUntraced(function* ({ text, shortest }): Effect.fn.Return<void, S.SchemaError> {
      const read = yield* S.decodeEffect(UnitCost)(text)
      assertTrue(sameCost(read, cost(text)), `${text} reads as ${digits(read)}`)
      yield* costs.encoding().succeedEffect(cost(text), shortest)
    })
  )

  it.effect("writes every cost and reads it back as the same decimal", () => costs.verifyRoundTripEffect())

  it.effect.each([
    { refused: "a negative cost", text: "-1" },
    { refused: "five decimals", text: "1.23456" },
    { refused: "an empty cell", text: "" },
    { refused: "an exponent", text: "1e3" },
    { refused: "a decimal comma", text: "35,82" },
    { refused: "thirteen whole digits", text: "1234567890123" }
  ])("refuses $refused ($text)", ({ text }) => S.decodeEffect(UnitCost)(text).pipe(Effect.flip))
})

describe("an edit of one item", () => {
  // An edit as a request sends it.
  const edit = {
    revision: 1,
    name: "Steel Tube",
    description: null,
    category: "Components",
    uom: "EA",
    unitCost: "9.5",
    quantityOnHand: 4,
    reorderPoint: null,
    stocking: { kind: "Active" },
    lotTracked: false,
    firstReceivedOn: null
  }
  // The request field a refused edit names, or "accepted".
  const refusedOn = (sent: unknown) =>
    Effect.match(S.decodeUnknownEffect(ItemEdit)(sent), {
      onSuccess: () => "accepted",
      onFailure: (error) => Str.replace(/^[^]*at \["([^"]+)"\][^]*$/, "$1")(String(error))
    })
  it.effect(
    "is refused by its schema, naming the field: a name of only spaces and a day off the calendar",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const plain = yield* refusedOn(edit)
      const discontinuedOk = yield* refusedOn({ ...edit, stocking: { kind: "Discontinued", on: "2024-06-19" } })
      const blankName = yield* refusedOn({ ...edit, name: "   " })
      const noSuchDay = yield* refusedOn({ ...edit, firstReceivedOn: "2024-13-45" })
      const noSuchLeapDay = yield* refusedOn({ ...edit, firstReceivedOn: "2023-02-29" })
      const badDiscontinued = yield* refusedOn({ ...edit, stocking: { kind: "Discontinued", on: "2024-13-45" } })
      // Discontinued and active at once has no way to be written: the old pair of fields is not read.
      const oldPair = yield* refusedOn({ ...edit, stocking: undefined, isActive: true, discontinuedOn: "2024-06-19" })
      expect(
        [plain, discontinuedOk, blankName, noSuchDay, noSuchLeapDay, badDiscontinued, oldPair],
        "If an accepted case now names a new ItemEdit field, include that field in the wire edit fixture with its encoded value, such as null for an empty nullable field."
      ).toEqual([
        "accepted",
        "accepted",
        "name",
        "firstReceivedOn",
        "firstReceivedOn",
        "stocking",
        "stocking"
      ])
    })
  )
  it("the two values an item is stored with read as one: a date wins over the flag, so no item is both", () => {
    expect(stockingOf({ isActive: true, discontinuedOn: O.some(DateTime.makeUnsafe("2024-06-19")) })).toEqual(
      discontinued(DateTime.makeUnsafe("2024-06-19"))
    )
    expect([stockingOf({ isActive: true, discontinuedOn: O.none() }).kind, inactive.kind]).toEqual([
      "Active",
      "Inactive"
    ])
  })
})
