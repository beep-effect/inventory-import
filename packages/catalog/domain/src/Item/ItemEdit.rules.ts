/**
 * Apply an edit to the record the item actually holds.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"

import { Fields, heldAisle } from "./ItemText.schema.ts"
import { ItemValues } from "./values/ItemValues.value.ts"

const decodeAisle = S.decodeEffect(S.Struct(heldAisle()))

/**
 * Convert the form's optional label to the aisle held by a command. A missing label takes the stored aisle default.
 *
 * @category converting
 */
export const commandAisle = (aisle: O.Option<string>): Effect.Effect<string, S.SchemaError> =>
  decodeAisle(R.getSomes({ aisle })).pipe(Effect.map((held) => held.aisle))

interface Edit {
  readonly fields: string
  readonly values: string
}

const fitsRecord = S.is(Fields)

const readEdit = ({ fields, values }: Edit) =>
  O.all({ item: ItemFields.FromJson.decodeOption(fields), edit: ItemValues.FromJson.decodeOption(values) })

/**
 * Compare only the editable values. A cost with trailing zeros is still the same cost. A retry and a conflict
 * both leave storage alone, even for a legacy record that no longer passes the write codec.
 *
 * @category predicates
 */
export const sameItemValues = (input: Edit): boolean =>
  O.exists(readEdit(input), ({ item, edit }) => ItemValues.equivalence(item, edit))

const merged = (input: Edit): O.Option<string> =>
  readEdit(input).pipe(
    O.flatMap(({ item, edit }) => ItemFields.WriteFromJson.encodeOption(Struct.assign(item, edit))),
    O.filter(fitsRecord)
  )

/**
 * Whether the edit can be written: the stored record and the edit both read, and their merge passes the item write
 * rules. A legacy record that no longer passes them is refused, never written.
 *
 * @category predicates
 */
export const canMergeItemValues = (input: Edit): boolean => O.isSome(merged(input))

/**
 * The SKU, tags, dimensions and vendors come exclusively from storage. Apply the write rules even for an
 * aisle-only change, since ItemRows writes the whole record. An edit that cannot be written gives no record
 * (empty text): ask canMergeItemValues first, as EditItem does.
 *
 * @category combinators
 */
export const mergeItemValues = (input: Edit): string => merged(input).pipe(O.toArray, A.join(""))

/**
 * The Save id and the position before its event, scoped to this item's stream.
 *
 * **Details**
 *
 * The browser sends a 36-character UUID. Bound any other id to the same space. The stream position
 * distinguishes even two presses with the same prefix. The final segment contains an at sign, so no id,
 * including one with slashes, can turn this token into an import's confirm/row/part.
 *
 * @category constructors
 */
export const editVersion = ({ commandId, version }: { readonly commandId: string; readonly version: number }): string =>
  `edit/${Str.slice(0, 36)(commandId)}@${version}`
