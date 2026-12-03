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
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { categoryWords } from "@inventory/catalog-contract/values/Category.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Invariant } from "@inventory/kernel/Invariant"

import { Digest } from "../Import/values/Digest.value.ts"
import { ReviewedRow, RowOutcome } from "../Review/Review.rules.ts"
import { ownValue } from "../internal/ownValue.ts"
import { ConfirmReplacement } from "./values/ConfirmReplacement.value.ts"

const pictureStart = { row: RowId }
const pictureIdentity = { sku: S.String, name: S.String }
const pictureEnd = {
  compared: S.OptionFromNullOr(S.Tuple([ConfirmReplacement, ItemFields])),
  reasons: S.Array(S.String),
  leftOutFor: S.OptionFromNullOr(RowId)
}

class ReadyPictureRow extends S.Opaque<ReadyPictureRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ...pictureStart,
    outcome: S.tag("ready"),
    ...pictureIdentity,
    update: S.Boolean,
    item: S.OptionFromNullOr(ItemFields).pipe(S.refine(O.isSome<ItemFields>)),
    ...pictureEnd
  }).annotate({ description: "A ready row and the item to write in the confirm digest." })
) {}

const withoutItem = <Outcome extends Exclude<RowOutcome, "ready">>(outcome: Outcome) =>
  S.Struct({
    ...pictureStart,
    outcome: S.tag(outcome),
    ...pictureIdentity,
    update: S.tag(false),
    item: S.OptionFromNullOr(ItemFields).pipe(S.refine(O.isNone<ItemFields>)),
    ...pictureEnd
  })

class DecisionPictureRow extends S.Opaque<DecisionPictureRow, { readonly brand: unique symbol }>()(
  withoutItem("Decision").annotate({ description: "A reviewed row with the decision outcome in the confirm digest." })
) {}

class CannotPictureRow extends S.Opaque<CannotPictureRow, { readonly brand: unique symbol }>()(
  withoutItem("Cannot").annotate({ description: "A reviewed row with the cannot outcome in the confirm digest." })
) {}

class OutPictureRow extends S.Opaque<OutPictureRow, { readonly brand: unique symbol }>()(
  withoutItem("Out").annotate({ description: "A reviewed row with the out outcome in the confirm digest." })
) {}

class AlreadyPictureRow extends S.Opaque<AlreadyPictureRow, { readonly brand: unique symbol }>()(
  withoutItem("Already").annotate({ description: "A reviewed row with the already outcome in the confirm digest." })
) {}

/**
 * One reviewed row and its stored comparison, as captured for the digest.
 *
 * @category models
 */
export const ConfirmPictureRow = RowOutcome.mapMembers(() =>
  Tuple.make(ReadyPictureRow, DecisionPictureRow, CannotPictureRow, OutPictureRow, AlreadyPictureRow)
).pipe(
  S.annotate({ identifier: "ConfirmPictureRow", description: "One reviewed row captured for the confirm digest." }),
  S.toTaggedUnion("outcome")
)
export type ConfirmPictureRow = typeof ConfirmPictureRow.Type

export declare namespace ConfirmPictureRow {
  interface Row<Outcome extends RowOutcome.Encoded, Update extends boolean> {
    readonly row: RowId.Encoded
    readonly outcome: Outcome
    readonly sku: string
    readonly name: string
    readonly update: Update
    readonly item: ItemFields.Encoded | null
    readonly compared: readonly [ConfirmReplacement.Encoded, ItemFields.Encoded] | null
    readonly reasons: ReadonlyArray<string>
    readonly leftOutFor: RowId.Encoded | null
  }
  export type Encoded =
    | Row<"ready", boolean>
    | Row<"decision", false>
    | Row<"cannot", false>
    | Row<"out", false>
    | Row<"already", false>
}

type ConfirmPicture = ReadonlyArray<ConfirmPictureRow>
const byRow = Order.mapInput(Order.String, (entry: ConfirmPictureRow) => entry.row)
const encodePicture = S.encodeEffect(S.Array(ConfirmPictureRow))
const encodeJson = S.encodeEffect(S.fromJsonString(S.Unknown))

// Active tabs and staged plans already hold this hash. Keep the exact v1 words
// at the hash boundary so the same picture keeps the same digest across releases.
const digestItem = (item: ItemFields.Encoded) => ({
  ...item,
  category: categoryWords[item.category],
  stocking: { ...item.stocking, kind: Str.toLowerCase(item.stocking.kind) }
})
const encodeHex = S.encodeEffect(S.Uint8ArrayFromHex)

/**
 * Capture what the review shows and the exact stored items used for replacements and skips.
 *
 * @category getters
 */
export const confirmPicture = (input: {
  readonly rows: ReadonlyArray<ReviewedRow>
  readonly storedItems: ReadonlyArray<StoredItem>
}): ConfirmPicture => {
  const stored = HashMap.fromIterable(A.map(input.storedItems, (item) => Tuple.make(skuKey(item), item)))
  return A.map(input.rows, (row): ConfirmPictureRow => {
    const fields = {
      row: row.id,
      sku: row.values.sku,
      name: row.values.name,
      // A row still waiting for a decision is compared too: a Replace sent with the press replaces the item the screen
      // showed, so an edit of it on the Items page since then must change what the press names (decisions/2026-12-01-
      // confirm-asks-again-when-an-item-it-would-replace-changed-since-the-preview.md).
      compared:
        row.update || ReviewedRow.guards.already(row) || ReviewedRow.guards.decision(row)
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
    }
    return ReviewedRow.match(row, {
      ready: ({ item, update }) => ReadyPictureRow.make({ ...fields, item, update }),
      decision: ({ item }) => DecisionPictureRow.make({ ...fields, item }),
      cannot: ({ item }) => CannotPictureRow.make({ ...fields, item }),
      out: ({ item }) => OutPictureRow.make({ ...fields, item }),
      already: ({ item }) => AlreadyPictureRow.make({ ...fields, item })
    })
  })
}

/**
 * SHA-256 hex of rows sorted by row id (including part), with the reviewed SKU and name, outcome, replacement flag, every field
 * of the item to be written, reasons and the row kept instead, if any. For a replacement, an already-there
 * comparison or a row still waiting for a decision, it also covers the compared item's id, revision and every item field. Rows already imported by
 * this import are identified by their row id and already-there outcome. Author names and storage timestamps
 * are outside the digest.
 *
 * @category converting
 */
export const digestOf = Effect.fn("Confirm.digestOf")(function* (plan: ConfirmPicture): Effect.fn.Return<Digest> {
  // Each stage fails only when our own code is wrong: the picture is ours, and SHA-256 over bytes cannot refuse. No
  // caller can recover, so each is a defect named at its place, never an error a caller is asked to handle.
  const picture = yield* encodePicture(A.sort(plan, byRow)).pipe(
    ownValue("Confirm.digestOf: the confirm picture could not be encoded")
  )
  const legacyPicture = A.map(picture, (row) => ({
    ...row,
    outcome: Str.toLowerCase(row.outcome),
    item: row.item === null ? null : digestItem(row.item),
    compared: row.compared === null ? null : [row.compared[0], digestItem(row.compared[1])]
  }))
  const json = yield* encodeJson(legacyPicture).pipe(
    ownValue("Confirm.digestOf: the confirm picture could not be encoded")
  )
  const bytes = yield* Effect.tryPromise({
    try: () => crypto.subtle.digest("SHA-256", new TextEncoder().encode(json)),
    catch: () => Invariant.make({ message: "Confirm.digestOf: the confirm picture could not be hashed" })
  }).pipe(Effect.catchTag("Invariant", (invariant) => Effect.die(invariant)))
  const hex = yield* encodeHex(new Uint8Array(bytes)).pipe(
    ownValue("Confirm.digestOf: the confirm hash could not be encoded as hex")
  )
  return Digest.make(hex)
})
