/**
 * One stored item as its create wrote it. The one thing not to break: the origin always names the import that
 * created it, which tells "created by this import" from "was there".
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import type { ConfirmKey, Fields, SourcePart, SourceRow } from "../ItemText.schema.ts"
import { Aisle, OrganizationKey, Version, createdFields } from "../ItemText.schema.ts"
import { ItemInstance } from "./ItemInstance.value.ts"

/**
 * One stored item: its origin, its record and its version
 *
 * **Details**
 *
 * One stored item as its create wrote it: whose it is, who confirmed it, where in which import's file it came from,
 * its record and its version. A replace and a restore change the record and the version only, so the origin always
 * names the import that created it, which is what tells "created by this import" from "was there". An edit changes
 * the record, the version and the aisle label, which a create starts empty.
 *
 * @category models
 */
export class ItemRow extends S.Opaque<ItemRow, { readonly brand: unique symbol }>()(
  S.Struct({
    item: ItemInstance.pipe(S.annotateKey({ description: "The item's instance" })),
    organizationId: OrganizationKey.pipe(S.annotateKey({ description: "The organization the item is" })),
    ...createdFields(),
    version: Version.pipe(S.annotateKey({ description: "The id of the change that made this record" })),
    aisle: Aisle.pipe(
      S.annotateKey({ description: "Where on the floor it is kept, as an edit gave it; empty when none did" }),
      S.withConstructorDefault(Effect.succeed("")),
      S.withDecodingDefaultTypeKey(Effect.succeed(""))
    )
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
    readonly aisle?: Aisle.Encoded
  }
}
