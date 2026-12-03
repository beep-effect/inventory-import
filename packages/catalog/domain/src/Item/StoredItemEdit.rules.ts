/**
 * Compares the editable fields of a stored item with a proposed edit.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

const sameEditableFields = S.toEquivalence(S.Struct(Struct.omit(ItemEdit.fields, ["revision"])))

/**
 * Whether the stored item already says what the edit says.
 *
 * @category predicates
 */
export const sameAsEdit: {
  (item: StoredItem, edit: ItemEdit): boolean
  (edit: ItemEdit): (item: StoredItem) => boolean
} = dual(2, sameEditableFields)
