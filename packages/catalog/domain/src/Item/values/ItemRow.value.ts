/**
 * One stored item as its create wrote it. The one thing not to break: the origin always names the import that
 * created it, which tells "created by this import" from "was there".
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { ConfirmKey, Fields, OrganizationKey, SourcePart, SourceRow, Version } from "../ItemText.schema.ts"
import { ItemInstance } from "./ItemInstance.value.ts"

/**
 * One stored item: its origin, its record and its version
 *
 * **Details**
 *
 * One stored item as its create wrote it: whose it is, who confirmed it, where in which import's file it came from,
 * its record and its version. A replace and a restore change the record and the version only, so the origin always
 * names the import that created it, which is what tells "created by this import" from "was there".
 *
 * @category models
 */
export class ItemRow extends S.Opaque<ItemRow, { readonly brand: unique symbol }>()(
  S.Struct({
    item: ItemInstance.pipe(S.annotateKey({ description: "The item's instance" })),
    organizationId: OrganizationKey.pipe(S.annotateKey({ description: "The organization the item is" })),
    createdBy: S.String.pipe(S.annotateKey({ description: "The member whose confirm created it" })),
    importId: ImportKey.pipe(S.annotateKey({ description: "The import whose confirm created it" })),
    confirm: ConfirmKey.pipe(S.annotateKey({ description: "That confirm, as its sender names it" })),
    row: SourceRow.pipe(S.annotateKey({ description: "The number of the file's row it came from" })),
    part: SourcePart.pipe(S.annotateKey({ description: "Which item of that row it is; 0 when the row holds one" })),
    fields: Fields.pipe(S.annotateKey({ description: "Its whole record, as one text" })),
    version: Version.pipe(S.annotateKey({ description: "The id of the change that made this record" }))
  }).pipe($I.annotate("ItemRow", { description: "One stored item: its origin, its record and its version" }))
) {}
export declare namespace ItemRow {
  /**
   * The `ItemRow` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly item: ItemInstance.Encoded
    readonly organizationId: OrganizationKey.Encoded
    readonly createdBy: string
    readonly importId: string
    readonly confirm: ConfirmKey.Encoded
    readonly row: SourceRow.Encoded
    readonly part: SourcePart.Encoded
    readonly fields: Fields.Encoded
    readonly version: Version.Encoded
  }
}
