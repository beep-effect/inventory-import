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
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

const sameEditableFields = S.toEquivalence(
  S.Struct({ ...Struct.omit(ItemEdit.fields, ["revision", "sku"]), shelfCode: StoredItem.fields.shelfCode })
)

/**
 * The shelf code after an edit. An omitted input keeps the stored value.
 *
 * @category getters
 */
export const shelfCodeAfter = ({
  edit,
  item
}: {
  readonly edit: ItemEdit
  readonly item: StoredItem
}): StoredItem["shelfCode"] => O.flatten(O.orElse(edit.shelfCode, () => O.some(item.shelfCode)))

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
   * import * as O from "effect/Option"
import * as S from "effect/Schema"
   * import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
   * import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
   * import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
   * import { sameAsEdit } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
   * import * as Effect from "effect/Effect"
   * import * as DateTime from "effect/DateTime"
   *
   * const edit = await Effect.runPromise(S.decodeEffect(ItemEdit)({
   *   revision: 1, sku: "BLT-0008", name: "Steel bolt", description: null, category: "Components", uom: "EA",
   *   unitCost: "1.25", quantityOnHand: 8, reorderPoint: null,
   *   stocking: { kind: "Active" }, lotTracked: false, firstReceivedOn: null, aisleLabel: null
   * }))
   * const item = StoredItem.make({
   *   ...edit, shelfCode: O.none(), id: ItemId.make("10000000-0000-4000-8000-000000000010"), sku: "BLT-0008",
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
   * import * as O from "effect/Option"
import * as S from "effect/Schema"
   * import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
   * import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
   * import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
   * import { sameAsEdit } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
   * import * as Effect from "effect/Effect"
   * import * as DateTime from "effect/DateTime"
   *
   * const edit = await Effect.runPromise(S.decodeEffect(ItemEdit)({
   *   revision: 1, sku: "BLT-0008", name: "Steel bolt", description: null, category: "Components", uom: "EA",
   *   unitCost: "1.25", quantityOnHand: 8, reorderPoint: null,
   *   stocking: { kind: "Active" }, lotTracked: false, firstReceivedOn: null, aisleLabel: null
   * }))
   * const item = StoredItem.make({
   *   ...edit, shelfCode: O.none(), id: ItemId.make("10000000-0000-4000-8000-000000000010"), sku: "BLT-0008",
   *   createdAt: DateTime.makeUnsafe(0), createdBy: "ana", tags: [], dimensions: O.none(), vendors: []
   * })
   * const after = sameAsEdit(edit)(item)
   *
   * after // => true
   * ```
   */
  (edit: ItemEdit): (item: StoredItem) => boolean
} = dual(2, (item: StoredItem, edit: ItemEdit): boolean =>
  sameEditableFields(item, Struct.assign(edit, { shelfCode: shelfCodeAfter({ edit, item }) }))
)

/**
 * Whether two stored items say the same in every field an edit can change.
 *
 * @category predicates
 */
export const sameEditable: {
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Two revisions of an item that an edit left as they were)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as O from "effect/Option"
import * as S from "effect/Schema"
   * import * as Struct from "effect/Struct"
   * import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
   * import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
   * import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
   * import { sameEditable } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
   *
   * const edit = await Effect.runPromise(S.decodeEffect(ItemEdit)({
   *   revision: 1, sku: "BLT-0008", name: "Steel bolt", description: null, category: "Components", uom: "EA",
   *   unitCost: "1.25", quantityOnHand: 8, reorderPoint: null,
   *   stocking: { kind: "Active" }, lotTracked: false, firstReceivedOn: null, aisleLabel: null
   * }))
   * const item = StoredItem.make({
   *   ...edit, shelfCode: O.none(), id: ItemId.make("10000000-0000-4000-8000-000000000010"), sku: "BLT-0008",
   *   createdAt: DateTime.makeUnsafe(0), createdBy: "ana", tags: [], dimensions: O.none(), vendors: []
   * })
   * const later = StoredItem.make(Struct.assign(item, { revision: 2 }))
   * const after = sameEditable(item, later)
   *
   * after // => true
   * ```
   */
  (self: StoredItem, that: StoredItem): boolean
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Tell a renamed item from the item it was)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as O from "effect/Option"
import * as S from "effect/Schema"
   * import * as Struct from "effect/Struct"
   * import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
   * import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
   * import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
   * import { sameEditable } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
   *
   * const edit = await Effect.runPromise(S.decodeEffect(ItemEdit)({
   *   revision: 1, sku: "BLT-0008", name: "Steel bolt", description: null, category: "Components", uom: "EA",
   *   unitCost: "1.25", quantityOnHand: 8, reorderPoint: null,
   *   stocking: { kind: "Active" }, lotTracked: false, firstReceivedOn: null, aisleLabel: null
   * }))
   * const item = StoredItem.make({
   *   ...edit, shelfCode: O.none(), id: ItemId.make("10000000-0000-4000-8000-000000000010"), sku: "BLT-0008",
   *   createdAt: DateTime.makeUnsafe(0), createdBy: "ana", tags: [], dimensions: O.none(), vendors: []
   * })
   * const renamed = StoredItem.make(Struct.assign(item, { name: "Steel bolt, long" }))
   * const after = sameEditable(item)(renamed)
   *
   * after // => false
   * ```
   */
  (that: StoredItem): (self: StoredItem) => boolean
} = dual(2, sameEditableFields)
