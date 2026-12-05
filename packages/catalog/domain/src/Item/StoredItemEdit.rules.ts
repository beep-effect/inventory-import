/**
 * Compares the editable fields of a stored item with a proposed edit.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { AisleLabel } from "@inventory/catalog-contract/Item/values/AisleLabel.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

const sameEditableFields = S.toEquivalence(S.Struct(Struct.omit(ItemEdit.fields, ["revision", "aisleLabel"])))

const sameLabel = S.toEquivalence(AisleLabel)

/**
 * Whether the stored item already says what the edit says.
 *
 * @category predicates
 */
export const sameAsEdit: {
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Recognize an edit that leaves the item as stored)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as S from "effect/Schema"
   * import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
   * import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
   * import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
   * import { sameAsEdit } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
   * import * as Effect from "effect/Effect"
   * import * as DateTime from "effect/DateTime"
   *
   * const edit = await Effect.runPromise(S.decodeEffect(ItemEdit)({
   *   revision: 1, name: "Steel bolt", description: null, category: "Components", uom: "EA",
   *   unitCost: "1.25", quantityOnHand: 8, reorderPoint: null,
   *   stocking: { kind: "Active" }, lotTracked: false, firstReceivedOn: null
   * }))
   * const item = StoredItem.make({
   *   ...edit, aisleLabel: O.flatten(edit.aisleLabel), id: ItemId.make("10000000-0000-4000-8000-000000000010"), sku: "BLT-0008",
   *   createdAt: DateTime.makeUnsafe(0), createdBy: "ana", tags: [], dimensions: O.none(), vendors: []
   * })
   * const after = sameAsEdit(item, edit)
   *
   * after // => true
   * ```
   */
  (item: StoredItem, edit: ItemEdit): boolean
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Recognize an edit that leaves the item as stored)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as S from "effect/Schema"
   * import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
   * import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
   * import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
   * import { sameAsEdit } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
   * import * as Effect from "effect/Effect"
   * import * as DateTime from "effect/DateTime"
   *
   * const edit = await Effect.runPromise(S.decodeEffect(ItemEdit)({
   *   revision: 1, name: "Steel bolt", description: null, category: "Components", uom: "EA",
   *   unitCost: "1.25", quantityOnHand: 8, reorderPoint: null,
   *   stocking: { kind: "Active" }, lotTracked: false, firstReceivedOn: null
   * }))
   * const item = StoredItem.make({
   *   ...edit, aisleLabel: O.flatten(edit.aisleLabel), id: ItemId.make("10000000-0000-4000-8000-000000000010"), sku: "BLT-0008",
   *   createdAt: DateTime.makeUnsafe(0), createdBy: "ana", tags: [], dimensions: O.none(), vendors: []
   * })
   * const after = sameAsEdit(edit)(item)
   *
   * after // => true
   * ```
   */
  (edit: ItemEdit): (item: StoredItem) => boolean
} = dual(
  2,
  (item: StoredItem, edit: ItemEdit): boolean =>
    sameEditableFields(item, edit) && !O.exists(edit.aisleLabel, (label) => !sameLabel(item.aisleLabel, label))
)
