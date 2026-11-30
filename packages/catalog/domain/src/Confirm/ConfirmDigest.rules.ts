/**
 * The same confirm digest for the review screen and the press handler.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Invariant } from "@inventory/kernel/Invariant"

import { Digest } from "../Import/values/Digest.value.ts"
import type { ReviewedRow } from "../Review/Review.rules.ts"
import { RowOutcome } from "../Review/Review.rules.ts"
import { RowStatus } from "../values/RowStatus.value.ts"
import { ConfirmReplacement } from "./values/ConfirmReplacement.value.ts"

/** One reviewed row and its stored comparison, as captured for the digest. */
export class ConfirmPictureRow extends S.Opaque<ConfirmPictureRow, { readonly brand: unique symbol }>()(
  S.Struct({
    row: RowId,
    outcome: RowOutcome,
    sku: S.String,
    name: S.String,
    update: S.Boolean,
    item: S.OptionFromNullOr(ItemFields),
    compared: S.OptionFromNullOr(S.Tuple([ConfirmReplacement, ItemFields])),
    reasons: S.Array(S.String),
    leftOutFor: S.OptionFromNullOr(RowId)
  }).annotate({ identifier: "ConfirmPictureRow", description: "One reviewed row captured for the confirm digest" })
) {}

/** The reviewed row as encoded in the confirm digest's JSON. */
export declare namespace ConfirmPictureRow {
  export interface Encoded {
    readonly row: RowId.Encoded
    readonly outcome: RowOutcome.Encoded
    readonly sku: string
    readonly name: string
    readonly update: boolean
    readonly item: ItemFields.Encoded | null
    readonly compared: readonly [ConfirmReplacement.Encoded, ItemFields.Encoded] | null
    readonly reasons: ReadonlyArray<string>
    readonly leftOutFor: RowId.Encoded | null
  }
}

type ConfirmPicture = ReadonlyArray<ConfirmPictureRow>
const byRow = Order.mapInput(Order.String, (entry: ConfirmPictureRow) => entry.row)
const encodePicture = S.encodeEffect(ConfirmPictureRow.pipe(S.Array, S.fromJsonString))
const encodeHex = S.encodeEffect(S.Uint8ArrayFromHex)

/** Capture what the review shows and the exact stored items used for replacements and skips. */
export const confirmPicture = (input: {
  readonly rows: ReadonlyArray<ReviewedRow>
  readonly storedItems: ReadonlyArray<StoredItem>
}): ConfirmPicture => {
  const stored = HashMap.fromIterable(A.map(input.storedItems, (item) => Tuple.make(skuKey(item), item)))
  return A.map(input.rows, (row) =>
    ConfirmPictureRow.make(
      {
        row: row.id,
        outcome: row.outcome,
        sku: row.values.sku,
        name: row.values.name,
        update: row.update,
        item: RowStatus.is.ready(row.status) ? row.item : O.none(),
        compared:
          row.update || RowStatus.is.already(row.status)
            ? O.map(
                O.flatMap(row.comparedSku, (key) => HashMap.get(stored, key)),
                (item) =>
                  Tuple.make(
                    ConfirmReplacement.make({ row: row.id, itemId: item.id, revision: item.revision }),
                    fieldsOf(item)
                  )
              )
            : O.none(),
        reasons: row.reasons,
        leftOutFor: row.leftOutFor
      },
      { disableChecks: true }
    )
  )
}

/**
 * SHA-256 hex of rows sorted by row id (including part), with the reviewed SKU and name, outcome, replacement flag, every field
 * of the item to be written, reasons and the row kept instead, if any. For a replacement or an already-there
 * comparison, it also covers the compared item's id, revision and every item field. Rows already imported by
 * this import are identified by their row id and already-there outcome. Author names and storage timestamps
 * are outside the digest.
 */
export const digestOf = Effect.fn("Confirm.digestOf")(function* (
  plan: ConfirmPicture
): Effect.fn.Return<Digest, Invariant> {
  const json = yield* encodePicture(A.sort(plan, byRow)).pipe(
    Effect.mapError(() => Invariant.make({ message: "The confirm picture could not be encoded" }))
  )
  const bytes = yield* Effect.tryPromise({
    try: () => globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(json)),
    catch: () => Invariant.make({ message: "The confirm picture could not be hashed" })
  })
  const hex = yield* encodeHex(new Uint8Array(bytes)).pipe(
    Effect.mapError(() => Invariant.make({ message: "The confirm hash could not be encoded as hex" }))
  )
  return Digest.make(hex)
})
