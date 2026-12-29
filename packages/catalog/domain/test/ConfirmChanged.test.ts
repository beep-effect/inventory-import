/**
 * What a Confirm refused for a changed stored item says: the one item it compares with is named as changed; with more,
 * the items it would replace are named for a look, and the sentence never claims more than the server knows.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { englishFailure } from "@inventory/catalog-contract/Import/ReviewFailure.catalog"
import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { StoredItem, fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { itemsChangedReason, storedSinceFailure } from "@inventory/catalog-domain/Confirm/ConfirmChanged.rules"
import { confirmPicture, digestOf } from "@inventory/catalog-domain/Confirm/ConfirmDigest.rules"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"

import { confirmStock, confirmTable, reviewForConfirm, stockWithCrate, unstocked } from "./confirmFixture.ts"

const fields = (stock: ReadonlyArray<StoredItem>) => A.map(stock, fieldsOf)

describe("a Confirm refused for a changed stored item", () => {
  it("names the one item it compares with as changed", () => {
    const bolt = A.take(confirmStock, 1)
    assertSome(
      itemsChangedReason({ rows: reviewForConfirm({ storedItems: bolt, out: false }).rows, storedItems: fields(bolt) }),
      "AAA-0002 (Older Bolt) changed since this review, so nothing was changed. Look at it again before you confirm."
    )
  })

  it("names the item it would replace for a look, not as changed, when it compares with another too", () => {
    assertSome(
      itemsChangedReason({
        rows: reviewForConfirm({ storedItems: confirmStock, out: false }).rows,
        storedItems: fields(confirmStock)
      }),
      "An item this import would replace, or one it compares with, changed since this review, so nothing was changed. Look again at AAA-0002 (Older Bolt) before you confirm."
    )
  })

  it("names the first of two items it would replace, and counts the other", () => {
    const stock = A.map(confirmStock, (item) =>
      item.sku === "AAA-0003" ? StoredItem.make(Struct.assign(item, { name: "Older Nut" })) : item
    )
    const rows = review({
      formatters: englishReviewFormatters,
      table: confirmTable,
      itemsOf: itemsOfRow,
      choices: [],
      createdIds: [],
      suggestions: [],
      storedItems: fields(stock),
      decisions: {
        "row-3": RowDecision.fromFlags({ stored: "Replace" }),
        "row-4": RowDecision.fromFlags({ stored: "Replace" })
      }
    }).rows
    assertSome(
      itemsChangedReason({ rows, storedItems: fields(stock) }),
      "An item this import would replace changed since this review, so nothing was changed. Look again at AAA-0002 (Older Bolt) and 1 other before you confirm."
    )
  })

  it("says nothing of its own when the confirm would replace no stored item", () => {
    assertNone(itemsChangedReason({ rows: unstocked.rows, storedItems: [] }))
  })
})

const rowsWith = (storedItems: ReadonlyArray<StoredItem>) => reviewForConfirm({ storedItems, out: false }).rows

/** What the refusal says to a screen that was shown the review over `before`, now that `now` is stored. */
const saidSince = Effect.fnUntraced(function* (input: {
  readonly before: ReadonlyArray<StoredItem>
  readonly now: ReadonlyArray<StoredItem>
}): Effect.fn.Return<O.Option<string>> {
  const shown = yield* digestOf(confirmPicture({ rows: rowsWith(input.before), storedItems: input.before }))
  const failure = yield* storedSinceFailure({ compared: input.now, rows: rowsWith(input.now), shown, rowsWith })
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
