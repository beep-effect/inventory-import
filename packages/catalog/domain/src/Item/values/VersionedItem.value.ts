/**
 * A stored item read together with the version the `Item` aggregate's row of it is on: what a confirm compares a row
 * with, and what it stages of the item it would replace. The one thing not to break: both halves come from one read,
 * so an edit is never in the version staged and missing from the values the person was shown.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { $I } from "../../internal/identity.ts"
import { Version } from "../ItemText.schema.ts"

/**
 * A stored item with the version its row in the model was on in the same read
 *
 * **Details**
 *
 * The version is none when the model holds no row of the item: one stored before the model, or one its import has not
 * written yet.
 *
 * @see {@link VersionedItem.Encoded} for the `stored` and `version` fields
 * @category models
 */
export class VersionedItem extends S.Opaque<VersionedItem, { readonly brand: unique symbol }>()(
  S.Struct({
    stored: StoredItem.pipe(S.annotateKey({ description: "The item's values, id and revision as stored" })),
    version: S.OptionFromNullOr(Version).pipe(
      S.annotateKey({ description: "The version of the model's row of the item; null when it holds none" })
    )
  }).pipe(
    $I.annotate("VersionedItem", {
      description: "A stored item with the version its row in the model was on in the same read"
    })
  )
) {}

export declare namespace VersionedItem {
  /**
   * The `VersionedItem` shape as it is encoded.
   *
   * @see {@link VersionedItem} for the schema that checks the `stored` and `version` fields
   * @category models
   */
  export interface Encoded {
    readonly stored: StoredItem.Encoded
    readonly version: Version.Encoded | null
  }
}
