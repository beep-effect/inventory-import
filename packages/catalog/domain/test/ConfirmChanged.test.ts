/**
 * What a Confirm refused for a changed stored item says: the one item it compares with is named as changed; with more,
 * the items it would replace are named for a look, and the sentence never claims more than the server knows
 * (goals/quality-shortlist-build/decisions/2026-12-01-a-confirm-refused-for-a-changed-item-names-what-it-knows.md).
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { StoredItem, fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { itemsChangedReason } from "@inventory/catalog-domain/Confirm/ConfirmChanged.rules"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"

import { confirmStock, confirmTable, reviewForConfirm, unstocked } from "./confirmFixture.ts"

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
      item.sku === "AAA-0003" ? StoredItem.make({ ...item, name: "Older Nut" }) : item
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
        "row-3": decisionFromFlags({ stored: "replace" }),
        "row-4": decisionFromFlags({ stored: "replace" })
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
