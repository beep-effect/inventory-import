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

import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { englishReason } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { categoryWords } from "@inventory/catalog-contract/values/Category.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Invariant, ownValue } from "@inventory/kernel/Invariant"

import { Digest } from "../Import/values/Digest.value.ts"
import { ReviewedRow, RowOutcome } from "../Review/Review.rules.ts"
import { $I } from "../internal/identity.ts"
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
    outcome: S.tag("Ready"),
    ...pictureIdentity,
    update: S.Boolean,
    item: S.OptionFromNullOr(ItemFields).pipe(S.refine(O.isSome<ItemFields>)),
    ...pictureEnd
  }).pipe($I.annotate("ReadyPictureRow", { description: "A ready row and the item to write in the confirm digest." }))
) {}

const withoutItem = <Outcome extends Exclude<RowOutcome, "Ready">>(outcome: Outcome) =>
  S.Struct({
    ...pictureStart,
    outcome: S.tag(outcome),
    ...pictureIdentity,
    update: S.tag(false),
    item: S.OptionFromNullOr(ItemFields).pipe(S.refine(O.isNone<ItemFields>)),
    ...pictureEnd
  })

class DecisionPictureRow extends S.Opaque<DecisionPictureRow, { readonly brand: unique symbol }>()(
  withoutItem("Decision").pipe(
    $I.annotate("DecisionPictureRow", {
      description: "A reviewed row with the decision outcome in the confirm digest."
    })
  )
) {}

class CannotPictureRow extends S.Opaque<CannotPictureRow, { readonly brand: unique symbol }>()(
  withoutItem("Cannot").pipe(
    $I.annotate("CannotPictureRow", { description: "A reviewed row with the cannot outcome in the confirm digest." })
  )
) {}

class OutPictureRow extends S.Opaque<OutPictureRow, { readonly brand: unique symbol }>()(
  withoutItem("Out").pipe(
    $I.annotate("OutPictureRow", { description: "A reviewed row with the out outcome in the confirm digest." })
  )
) {}

class AlreadyPictureRow extends S.Opaque<AlreadyPictureRow, { readonly brand: unique symbol }>()(
  withoutItem("Already").pipe(
    $I.annotate("AlreadyPictureRow", { description: "A reviewed row with the already outcome in the confirm digest." })
  )
) {}

/**
 * One reviewed row captured for the confirm digest.
 *
 * **Details**
 *
 * One reviewed row and its stored comparison, as captured for the digest.
 *
 * @see {@link ConfirmPictureRow.Encoded} for the five row states and their allowed boolean flags
 * @category models
 */
export const ConfirmPictureRow = RowOutcome.mapMembers(() =>
  Tuple.make(ReadyPictureRow, DecisionPictureRow, CannotPictureRow, OutPictureRow, AlreadyPictureRow)
).pipe(
  $I.annotate("ConfirmPictureRow", { description: "One reviewed row captured for the confirm digest." }),
  S.toTaggedUnion("outcome"),
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema),
    Collection: schema.pipe(
      S.Array,
      withStatics((rows) => ({ encodeEffect: S.encodeEffect(rows) }))
    )
  }))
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
  /**
   * The `ConfirmPictureRow` shape as it is encoded.
   *
   * @see {@link ConfirmPictureRow} for the schema that checks the five row states and their allowed boolean flags
   * @category models
   */
  export type Encoded =
    | Row<"Ready", boolean>
    | Row<"Decision", false>
    | Row<"Cannot", false>
    | Row<"Out", false>
    | Row<"Already", false>
}

type ConfirmPicture = ReadonlyArray<ConfirmPictureRow>
const byRow = Order.mapInput(Order.String, (entry: ConfirmPictureRow) => entry.row)

// Active tabs and staged plans already hold this hash. Keep the exact v1 words
// at the hash boundary so the same picture keeps the same digest across releases.
const digestOutcome: Record<RowOutcome, string> = {
  Ready: "ready",
  Decision: "decision",
  Cannot: "cannot",
  Out: "out",
  Already: "already"
}
const digestStocking: Record<ItemFields.Encoded["stocking"]["kind"], string> = {
  Active: "active",
  Inactive: "inactive",
  Discontinued: "discontinued"
}
const absentFromDigest = (): null => null
const digestItem = (item: ItemFields.Encoded) => ({
  ...item,
  category: categoryWords[item.category],
  stocking: { ...item.stocking, kind: digestStocking[item.stocking.kind] }
})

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
      // showed, so an edit of it on the Items page since then must change what the press names.
      // decision: 2026-12-01-confirm-asks-again-when-an-item-it-would-replace-changed-since-the-preview
      compared:
        row.update || ReviewedRow.guards.Already(row) || ReviewedRow.guards.Decision(row)
          ? row.comparedSku.pipe(
              O.flatMap((key) => HashMap.get(stored, key)),
              O.map((item) =>
                Tuple.make(
                  ConfirmReplacement.make({ row: row.id, itemId: item.id, revision: item.revision }),
                  fieldsOf(item)
                )
              )
            )
          : O.none(),
      // The digest includes the original English bytes of an outstanding Confirm press.
      reasons: A.map(row.reasons, englishReason),
      leftOutFor: row.leftOutFor
    }
    return ReviewedRow.match(row, {
      Ready: ({ item, update }) => ReadyPictureRow.make({ ...fields, item, update }),
      Decision: ({ item }) => DecisionPictureRow.make({ ...fields, item }),
      Cannot: ({ item }) => CannotPictureRow.make({ ...fields, item }),
      Out: ({ item }) => OutPictureRow.make({ ...fields, item }),
      Already: ({ item }) => AlreadyPictureRow.make({ ...fields, item })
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
  const picture = yield* ConfirmPictureRow.Collection.encodeEffect(A.sort(plan, byRow)).pipe(
    ownValue("Confirm.digestOf: the confirm picture could not be encoded")
  )
  const legacyPicture = A.map(picture, (row) => ({
    ...row,
    outcome: digestOutcome[row.outcome],
    item: O.match(O.fromNullOr(row.item), { onNone: absentFromDigest, onSome: digestItem }),
    compared: O.match(O.fromNullOr(row.compared), {
      onNone: absentFromDigest,
      onSome: ([replacement, item]) => [replacement, digestItem(item)]
    })
  }))
  const json = yield* UnknownValue.FromJson.encodeEffect(legacyPicture).pipe(
    ownValue("Confirm.digestOf: the confirm picture could not be encoded")
  )
  const bytes = yield* Effect.tryPromise({
    try: () => crypto.subtle.digest("SHA-256", new TextEncoder().encode(json)),
    catch: () => Invariant.make({ message: "Confirm.digestOf: the confirm picture could not be hashed" })
  }).pipe(Effect.catchTag("Invariant", (invariant) => Effect.die(invariant)))
  const hex = yield* S.encodeEffect(S.Uint8ArrayFromHex)(new Uint8Array(bytes)).pipe(
    ownValue("Confirm.digestOf: the confirm hash could not be encoded as hex")
  )
  return Digest.make(hex)
})
