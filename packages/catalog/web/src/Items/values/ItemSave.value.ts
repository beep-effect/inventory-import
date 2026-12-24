/**
 * An item save carries its base revision and both snapshots of the form values.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { ItemPageRow, Version } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { OrganizationId, RequestId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"
import { ItemBoxes } from "../ItemEdit.form.ts"

/**
 * The item edit, its base item and both encoded form snapshots
 *
 * **Details**
 *
 * One save of an item: the base revision, the edit, and the encoded boxes before and after typing.
 *
 * @see {@link ItemSave.Encoded} for fields such as `base` and `commandId`
 * @category models
 */
export class ItemSave extends S.Opaque<ItemSave, { readonly brand: unique symbol }>()(
  S.Struct({
    base: ItemPageRow,
    commandId: RequestId.annotateKey({ description: "The same id for every delivery of this press" }),
    organizationId: OrganizationId.annotateKey({ description: "The organization that made this edit" }),
    expect: Version.annotateKey({ description: "The version the editor saw" }),
    edit: ItemEdit,
    opened: S.toEncoded(ItemBoxes),
    typed: S.toEncoded(ItemBoxes)
  }).pipe($I.annotate("ItemSave", { description: "The item edit, its base item and both encoded form snapshots" }))
) {
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace ItemSave {
  /**
   * The encoded form accepted by the `ItemSave` schema.
   *
   * @see {@link ItemSave} for the schema that checks fields such as `base` and `commandId`
   * @category models
   */
  export interface Encoded {
    readonly base: ItemPageRow.Encoded
    readonly commandId: RequestId.Encoded
    readonly organizationId: OrganizationId.Encoded
    readonly expect: Version.Encoded
    readonly edit: ItemEdit.Encoded
    readonly opened: ItemBoxes.Encoded
    readonly typed: ItemBoxes.Encoded
  }
}
