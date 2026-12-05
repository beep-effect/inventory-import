/**
 * The review digest ignores read order and changes with the reviewed result or its stored comparison.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ConfirmPictureRow, confirmPicture, digestOf } from "@inventory/catalog-domain/Confirm/ConfirmDigest.rules"
import { Review, ReviewedRow } from "@inventory/catalog-domain/Review/Review.rules"

import { confirmStock, reviewForConfirm } from "./confirmFixture.ts"

it.effect.prop(
  "hashes the same rows and stock in any order, and changes for an edited comparison or changed outcome",
  [S.Tuple([S.Int, S.Int, S.Int, S.Int]), S.Boolean, S.Int.check(S.isBetween({ minimum: 1, maximum: 10000 }))],
  Effect.fnUntraced(function* ([rowOrder, itemOrder, revisionIncrease]): Effect.fn.Return<void> {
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
      item.sku === "AAA-0002"
        ? StoredItem.make(Struct.assign(item, { revision: item.revision + revisionIncrease }))
        : item
    )
    const changed = A.map(confirmStock, (item) =>
      item.sku === "AAA-0002" ? StoredItem.make(Struct.assign(item, { name: `Other Bolt ${revisionIncrease}` })) : item
    )
    const changedSkip = A.map(confirmStock, (item) =>
      item.sku === "AAA-0003"
        ? StoredItem.make(Struct.assign(item, { revision: item.revision + revisionIncrease }))
        : item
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

it.effect(
  "retains the existing digest and includes the quantity of an otherwise identical ready row",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const current = reviewForConfirm({ storedItems: confirmStock, out: false })
    const ready = O.getOrThrow(A.findFirst(current.rows, ReviewedRow.guards.Ready))
    expect(ready.item.value.quantityOnHand).toBe(0)
    const item = O.some(ItemFields.make(Struct.assign(ready.item.value, { quantityOnHand: 12 })))
    assertTrue(O.isSome(item))
    const changed = ReviewedRow.cases.Ready.make(
      Struct.assign(ready, {
        item
      })
    )
    const edited = Review.make(
      Struct.assign(current, {
        rows: A.map(current.rows, (row) => (row.id === ready.id ? changed : row))
      })
    )
    expect([changed.outcome, changed.id, changed.values.sku, changed.values.name, changed.comparedSku]).toEqual([
      ready.outcome,
      ready.id,
      ready.values.sku,
      ready.values.name,
      ready.comparedSku
    ])
    const plan = confirmPicture({ rows: current.rows, storedItems: confirmStock })
    const editedPlan = confirmPicture({ rows: edited.rows, storedItems: confirmStock })
    const original = yield* digestOf(plan)
    expect(original).toBe("4839e3c5a0f4ffa2d6142ee9f044a88b60dffb12c2c8049a7867a21376228ebb")
    const changedDigest = yield* digestOf(editedPlan)
    expect(changedDigest).not.toBe(original)

    const sorted = A.sort(
      plan,
      Order.mapInput(Order.String, (entry: ConfirmPictureRow) => entry.row)
    )
    const json = yield* ConfirmPictureRow.pipe(S.Array, S.fromJsonString, S.encodeEffect)(sorted)
    expect(new TextEncoder().encode(json).byteLength).toBe(1786)
    const codec = new TestSchema.Asserts(ConfirmPictureRow).decoding()
    const readyPicture = A.findFirst(plan, ConfirmPictureRow.guards.Ready).pipe(O.getOrThrow)
    const cannotPicture = A.findFirst(plan, ConfirmPictureRow.guards.Cannot).pipe(O.getOrThrow)
    const wire = yield* S.encodeEffect(ConfirmPictureRow)(readyPicture)
    const cannot = yield* S.encodeEffect(ConfirmPictureRow)(cannotPicture)
    for (const input of [
      { ...wire, item: null },
      { ...cannot, update: true }
    ]) {
      const read = yield* codec.decodeUnknownEffect(input).pipe(Effect.result)
      expect(Result.isFailure(read)).toBe(true)
    }
  })
)
