import * as Context from "effect/Context"
import * as S from "effect/Schema"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { $I } from "../internal/identity.ts"
import type { Without } from "../table/Metadata.ts"
import type { TableSource } from "../table/TableSource.ts"
import { UntypedField } from "../table/UntypedField.schema.ts"

/** An item as the items table reads it: the catalog's stored item, its stocking left out. */
export type ItemRow = Without<StoredItem, "stocking">

/**
 * The items table's source of rows. The screen depends on this tag only: the held source is provided today, and a
 * source that asks the database replaces it without the screen changing.
 */
export class ItemsSource extends Context.Service<ItemsSource, TableSource<ItemRow>>()(
  "@inventory/scratchpad/experiments/data-table/source/ItemsSource.service/ItemsSource"
) {}

/** The items' metadata could not be derived, so no source of rows was made: the fields it could not type. */
export class ItemsMetadataRefused extends S.TaggedError<ItemsMetadataRefused, { readonly brand: unique symbol }>(
  $I.id("ItemsMetadataRefused")
)(
  "ItemsMetadataRefused",
  { fields: S.NonEmptyArray(UntypedField) },
  { description: "The items' metadata could not be derived: the fields it could not type." }
) {}
