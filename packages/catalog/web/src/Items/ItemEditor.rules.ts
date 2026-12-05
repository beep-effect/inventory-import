/**
 * The item editor shows pending changes, reconciles revisions and reads a conflicting saved item from a refusal.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { ItemChanged } from "@inventory/catalog-contract/Catalog.contract"
import type { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

/** The item with an edit's values in it: what the table shows the moment the person saves. */
export const withEdit: {
  (edit: ItemEdit): (item: StoredItem) => StoredItem
  (item: StoredItem, edit: ItemEdit): StoredItem
} = dual(2, (item: StoredItem, edit: ItemEdit): StoredItem => {
  const { revision: _revision, aisleLabel, ...values } = edit
  const pending = { ...item, ...values }
  return O.match(aisleLabel, {
    onNone: () => StoredItem.make(pending),
    onSome: (label) => StoredItem.make({ ...pending, aisleLabel: label })
  })
})

/** Every fetched page of items, with `item` in place of the row that has its id. */
export const putItem: {
  (item: StoredItem): (page: ItemPage) => ItemPage
  (page: ItemPage, item: StoredItem): ItemPage
} = dual(2, (page: ItemPage, item: StoredItem): ItemPage => ({
  ...page,
  data: A.map(page.data, (row) => (row.id === item.id ? item : row))
}))

const isItemChanged = S.is(ItemChanged)

/** `ItemChanged`: someone saved this item between the person opening it and saving it. */
export const changedMeanwhile = (error: unknown): O.Option<StoredItem> =>
  O.map(O.liftPredicate(isItemChanged)(error), (changed) => changed.item)
/** The newer of the item an editor was opened on and the server's answer to its last save: the base of the next. */
export const newerOf: {
  (saved: O.Option<StoredItem>): (base: StoredItem) => StoredItem
  (base: StoredItem, saved: O.Option<StoredItem>): StoredItem
} = dual(2, (base: StoredItem, saved: O.Option<StoredItem>): StoredItem =>
  O.match(saved, { onNone: () => base, onSome: (answer) => (answer.revision > base.revision ? answer : base) })
)
