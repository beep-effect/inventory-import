/**
 * The review digest ignores read order and changes with the reviewed result or its stored comparison.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Order from "effect/Order"
import * as S from "effect/Schema"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { confirmPicture, digestOf } from "@inventory/catalog-domain/Confirm/ConfirmDigest.rules"
import type { ReviewedRow } from "@inventory/catalog-domain/Review/Review.rules"
import type { Invariant } from "@inventory/kernel/Invariant"

import { confirmStock, reviewForConfirm } from "./confirmFixture.ts"

it.effect.prop(
  "hashes the same rows and stock in any order, and changes for an edited comparison or changed outcome",
  [S.Tuple([S.Int, S.Int, S.Int, S.Int]), S.Boolean, S.Int.check(S.isBetween({ minimum: 1, maximum: 10000 }))],
  Effect.fnUntraced(function* ([rowOrder, itemOrder, revisionIncrease]: readonly [
    readonly [number, number, number, number],
    boolean,
    number
  ]): Effect.fn.Return<void, Invariant> {
    const current = reviewForConfirm({ storedItems: confirmStock, out: false })
    expect(current.counts.updates).toBe(1)
    expect(current.counts.already).toBe(1)

    const original = yield* digestOf(confirmPicture({ rows: current.rows, storedItems: confirmStock }))
    const byRank = Order.mapInput(Order.Number, (entry: readonly [ReviewedRow, number]) => entry[1])
    const rows = A.map(A.sort(A.zip(current.rows, rowOrder), byRank), ([row]) => row)
    const storedItems = itemOrder ? confirmStock : A.reverse(confirmStock)
    const reordered = yield* digestOf(confirmPicture({ rows, storedItems }))
    expect(original).toMatch(/^[0-9a-f]{64}$/)
    expect(reordered).toBe(original)

    const revised = A.map(confirmStock, (item) =>
      item.sku === "AAA-0002" ? StoredItem.make({ ...item, revision: item.revision + revisionIncrease }) : item
    )
    const changed = A.map(confirmStock, (item) =>
      item.sku === "AAA-0002" ? StoredItem.make({ ...item, name: `Other Bolt ${revisionIncrease}` }) : item
    )
    const changedSkip = A.map(confirmStock, (item) =>
      item.sku === "AAA-0003" ? StoredItem.make({ ...item, revision: item.revision + revisionIncrease }) : item
    )
    for (const stock of [revised, changed, changedSkip]) {
      const edited = reviewForConfirm({ storedItems: stock, out: false })
      const digest = yield* digestOf(confirmPicture({ rows: edited.rows, storedItems: stock }))
      expect(digest).not.toBe(original)
    }
    const leftOut = reviewForConfirm({ storedItems: confirmStock, out: true })
    const changedRow = yield* digestOf(confirmPicture({ rows: leftOut.rows, storedItems: confirmStock }))
    expect(changedRow).not.toBe(original)
  }),
  { arbitrary: { runs: 50 } }
)
