/**
 * What a Confirm refused for a changed stored item says: the one item it compares with is named as changed; with more,
 * the items it would replace are named for a look, and the sentence never claims more than the server knows.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertSome, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { englishFailure } from "@inventory/catalog-contract/Import/ReviewFailure.catalog"
import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { StoredItem, fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import {
  comparedKeysOf,
  itemsChangedReason,
  storedSinceFailure
} from "@inventory/catalog-domain/Confirm/ConfirmChanged.rules"
import { confirmPicture, digestOf } from "@inventory/catalog-domain/Confirm/ConfirmDigest.rules"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"

import { confirmStock, confirmTable, reviewForConfirm, stockWithCrate, unstocked } from "./confirmFixture.ts"

const fields = (stock: ReadonlyArray<StoredItem>) => A.map(stock, fieldsOf)

const replaceBolt = { "row-3": RowDecision.fromFlags({ stored: "Replace" }) }

/** What the refusal says for a file of these rows of the table: 2 the crate, 3 the bolt, 4 the nut, 5 with no name. */
const saidFor = (input: {
  readonly rowNumbers: ReadonlyArray<number>
  readonly stock: ReadonlyArray<StoredItem>
  readonly takenKeys: ReadonlyArray<string>
  readonly createdIds: ReadonlyArray<string>
  readonly decisions: Parameters<typeof review>[0]["decisions"]
}): O.Option<string> => {
  const kept = HashSet.fromIterable(input.rowNumbers)
  const storedItems = fields(input.stock)
  const { rows } = review({
    formatters: englishReviewFormatters,
    table: StagedTable.make(
      Struct.assign(confirmTable, { rows: A.filter(confirmTable.rows, (row) => HashSet.has(kept, row.rowNumber)) })
    ),
    itemsOf: itemsOfRow,
    choices: [],
    createdIds: input.createdIds,
    takenKeys: input.takenKeys,
    suggestions: [],
    storedItems,
    decisions: input.decisions
  })
  return itemsChangedReason({ rows, storedItems })
}

const bolt = A.take(confirmStock, 1)
const boltChanged =
  "AAA-0002 (Older Bolt) changed since this review, so nothing was changed. Look at it again before you confirm."

describe("a Confirm refused for a changed stored item", () => {
  it("names the one item it compares with as changed", () => {
    assertSome(
      saidFor({ rowNumbers: [3], stock: bolt, takenKeys: [], createdIds: [], decisions: replaceBolt }),
      boltChanged
    )
  })

  it("names it with a row the person left out beside it, which nothing stored can change", () => {
    assertSome(
      saidFor({
        rowNumbers: [2, 3],
        stock: bolt,
        takenKeys: [],
        createdIds: [],
        decisions: { ...replaceBolt, "row-2": RowDecision.fromFlags({ out: true }) }
      }),
      boltChanged
    )
  })

  it("names it with a row without a SKU beside it, and with a row this import made", () => {
    const rowNumbers = [2, 3]
    const noSku = { ...replaceBolt, "row-2": RowDecision.fromFlags({ edits: { sku: "" } }) }
    assertSome(saidFor({ rowNumbers, stock: bolt, takenKeys: [], createdIds: [], decisions: noSku }), boltChanged)
    assertSome(
      saidFor({ rowNumbers, stock: bolt, takenKeys: [], createdIds: ["row-2"], decisions: replaceBolt }),
      boltChanged
    )
  })

  it("names the item it would replace for a look, not as changed, when it compares with another too", () => {
    assertSome(
      saidFor({ rowNumbers: [3, 4], stock: confirmStock, takenKeys: [], createdIds: [], decisions: replaceBolt }),
      "An item this import would replace, or one it compares with, changed since this review, so nothing was changed. Look again at AAA-0002 (Older Bolt) before you confirm."
    )
  })

  it("names the first of two items it would replace, and counts the other", () => {
    const stock = A.map(confirmStock, (item) =>
      item.sku === "AAA-0003" ? StoredItem.make(Struct.assign(item, { name: "Older Nut" })) : item
    )
    assertSome(
      saidFor({
        rowNumbers: [3, 4],
        stock,
        takenKeys: [],
        createdIds: [],
        decisions: { ...replaceBolt, "row-4": RowDecision.fromFlags({ stored: "Replace" }) }
      }),
      "An item this import would replace changed since this review, so nothing was changed. Look again at AAA-0002 (Older Bolt) and 1 other before you confirm."
    )
  })

  it("names no item when another import stored the SKU typed on another row", () => {
    assertNone(
      saidFor({
        rowNumbers: [2, 3],
        stock: bolt,
        takenKeys: ["AAA-0009"],
        createdIds: [],
        decisions: { ...replaceBolt, "row-2": RowDecision.fromFlags({ edits: { sku: "AAA-0009" } }) }
      })
    )
  })

  it("names no item when another row is ready, as it is once its item was taken back", () => {
    assertNone(saidFor({ rowNumbers: [2, 3], stock: bolt, takenKeys: [], createdIds: [], decisions: replaceBolt }))
  })

  it("names no item when another row cannot be imported, as with no name once its item was taken back", () => {
    assertNone(saidFor({ rowNumbers: [3, 5], stock: bolt, takenKeys: [], createdIds: [], decisions: replaceBolt }))
  })

  it("names no item when other rows wait over one SKU that is stored nowhere", () => {
    const decisions = { ...replaceBolt, "row-2": RowDecision.fromFlags({ edits: { sku: "AAA-0003" } }) }
    assertNone(saidFor({ rowNumbers: [2, 3, 4], stock: bolt, takenKeys: [], createdIds: [], decisions }))
  })

  it("names no item when another row's stored item is not one the screen's press covers", () => {
    const stock = A.take(stockWithCrate, 2)
    const decisions = { ...replaceBolt, "row-2": RowDecision.fromFlags({ edits: { name: "" } }) }
    assertNone(saidFor({ rowNumbers: [2, 3], stock, takenKeys: [], createdIds: [], decisions }))
  })

  it("says nothing of its own when the confirm would replace no stored item", () => {
    assertNone(itemsChangedReason({ rows: unstocked.rows, storedItems: [] }))
  })
})

const rowsWith = (storedItems: ReadonlyArray<StoredItem>) => reviewForConfirm({ storedItems, out: false }).rows

const stagedAt = DateTime.makeUnsafe("2026-01-02T00:00:00Z")

/** What the refusal says to a screen that was shown the review over `before`, now that `now` is stored. */
const saidSince = Effect.fnUntraced(function* (input: {
  readonly before: ReadonlyArray<StoredItem>
  readonly now: ReadonlyArray<StoredItem>
}): Effect.fn.Return<O.Option<string>> {
  const shown = yield* digestOf(confirmPicture({ rows: rowsWith(input.before), storedItems: input.before }))
  const keys = comparedKeysOf(rowsWith(input.now))
  const failure = yield* storedSinceFailure({ compared: input.now, keys, shown, stagedAt, rowsWith })
  return O.map(failure, englishFailure)
})

const later = A.map(stockWithCrate, (item) =>
  item.sku === "AAA-0002"
    ? item
    : StoredItem.make(Struct.assign(item, { createdAt: DateTime.makeUnsafe("2026-01-02T00:00:00Z") }))
)

describe("a Confirm refused because another import stored an item since", () => {
  it.effect(
    "names the item, and counts the others stored since",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const one = yield* saidSince({ before: A.drop(later, 1), now: later })
      const two = yield* saidSince({ before: A.filter(later, (item) => item.sku === "AAA-0002"), now: later })
      assertSome(
        one,
        "Another import stored AAA-0001 (Crate) since this review, so nothing was imported. Look at it again before you confirm."
      )
      assertSome(
        two,
        "Another import stored AAA-0001 (Crate) and 1 other since this review, so nothing was imported. Look at it again before you confirm."
      )
    })
  )

  it.effect(
    "reviews nothing again when no item was stored after the file was staged",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const reviewed = MutableRef.make(0)
      const shown = yield* digestOf(confirmPicture({ rows: rowsWith(later), storedItems: A.drop(later, 1) }))
      const failure = yield* storedSinceFailure({
        compared: later,
        keys: comparedKeysOf(rowsWith(later)),
        shown,
        stagedAt: DateTime.add(stagedAt, { seconds: 1 }),
        rowsWith: (items) => {
          MutableRef.increment(reviewed)
          return rowsWith(items)
        }
      })
      assertNone(failure)
      strictEqual(MutableRef.get(reviewed), 0)
    })
  )

  it.effect(
    "never says an item was stored when a stored one was edited",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const edited = A.map(later, (item) =>
        item.sku === "AAA-0003" ? StoredItem.make(Struct.assign(item, { name: "Nut, edited", revision: 2 })) : item
      )
      const said = yield* saidSince({ before: later, now: edited })
      assertNone(said)
    })
  )
})
