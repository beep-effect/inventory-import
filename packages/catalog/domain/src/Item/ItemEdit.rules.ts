/**
 * Apply an edit to the record the item actually holds.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"

import { Fields, heldAisle } from "./ItemText.schema.ts"
import { ItemValues } from "./values/ItemValues.value.ts"

const decodeAisle = S.decodeEffect(S.Struct(heldAisle()))

/**
 * Convert the form's optional label to the aisle held by a command. A missing label takes the stored aisle default.
 *
 * @category transformations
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
  O.filter(
    O.flatMap(readEdit(input), ({ item, edit }) => ItemFields.WriteFromJson.encodeOption(Struct.assign(item, edit))),
    fitsRecord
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
 * aisle-only change, since ItemRows writes the whole record. An edit that cannot be written leaves the stored
 * record as it is; ask canMergeItemValues first.
 *
 * @category combinators
 */
export const mergeItemValues = (input: Edit): string =>
  O.match(merged(input), { onNone: () => input.fields, onSome: identity })
