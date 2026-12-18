/**
 * Apply an edit to the record the item actually holds.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { Invariant } from "@inventory/kernel/Invariant"

import { ItemValues } from "./values/ItemValues.value.ts"

const readRecord = S.decodeOption(ItemFields.FromJson)
const writeRecord = S.encodeOption(ItemFields.WriteFromJson)

interface Edit {
  readonly fields: string
  readonly values: string
}

const readEdit = ({ fields, values }: Edit) => {
  const item = O.getOrThrowWith(readRecord(fields), () =>
    Invariant.make({ message: "The stored item's record could not be read" })
  )
  const edit = O.getOrThrowWith(ItemValues.FromJson.decodeOption(values), () =>
    Invariant.make({ message: "The edit did not carry the editable item values" })
  )
  return { item, edit }
}

/**
 * Compare only the editable values. A cost with trailing zeros is still the same cost. A retry and a conflict
 * both leave storage alone, even for a legacy record that no longer passes the write codec.
 *
 * @category predicates
 */
export const sameItemValues = (input: Edit): boolean => {
  const { item, edit } = readEdit(input)
  return ItemValues.equivalence(item, edit)
}

/**
 * The SKU, tags, dimensions and vendors come exclusively from storage. Apply the write rules even for an
 * aisle-only change, since ItemRows writes the whole record.
 *
 * @category combinators
 */
export const fieldsAfterEdit = (input: Edit): string => {
  const { item, edit } = readEdit(input)
  return O.getOrThrowWith(writeRecord(ItemFields.make(Struct.assign(item, edit))), () =>
    Invariant.make({ message: "The edited item failed the item write rules" })
  )
}
