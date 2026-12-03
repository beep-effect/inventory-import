/**
 * Every command the item decides, as one union told by its `_tag`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import type { ConfirmKey, Fields, OrganizationKey, SkuKey, SourcePart, SourceRow, Version } from "../ItemText.schema.ts"
import * as CreateItem from "./CreateItem.command.ts"
import * as RemoveItem from "./RemoveItem.command.ts"
import * as ReplaceItem from "./ReplaceItem.command.ts"
import * as RestoreItem from "./RestoreItem.command.ts"

/**
 * **Details**
 *
 * The cases are told by `_tag`. Only the server sends them.
 *
 * @category models
 * @since 0.0.0
 */
export const ItemCommand = S.Union([CreateItem.Command, ReplaceItem.Command, RestoreItem.Command, RemoveItem.Command])
  .pipe($I.annotate("ItemCommand", { description: "A command the item decides" }), S.toTaggedUnion("_tag"))
/**
 * A command the item decides, as `ItemCommand` decodes it.
 *
 * @category models
 * @since 0.0.0
 */
export type ItemCommand = typeof ItemCommand.Type
/**
 * The encoded side of `ItemCommand`: each case with its `_tag` and its fields as they are written.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace ItemCommand {
  export type Encoded =
    | {
        readonly _tag: "CreateItem"
        readonly organizationId: OrganizationKey.Encoded
        readonly sku: SkuKey.Encoded
        readonly fields: Fields.Encoded
        readonly version: Version.Encoded
        readonly importId: string
        readonly confirm: ConfirmKey.Encoded
        readonly row: SourceRow.Encoded
        readonly part: SourcePart.Encoded
      }
    | {
        readonly _tag: "ReplaceItem"
        readonly organizationId: OrganizationKey.Encoded
        readonly sku: SkuKey.Encoded
        readonly expect: Version.Encoded
        readonly fields: Fields.Encoded
        readonly version: Version.Encoded
        readonly importId: string
        readonly confirm: ConfirmKey.Encoded
      }
    | {
        readonly _tag: "RestoreItem"
        readonly organizationId: OrganizationKey.Encoded
        readonly sku: SkuKey.Encoded
        readonly after: Version.Encoded
        readonly fields: Fields.Encoded
        readonly version: Version.Encoded
        readonly importId: string
      }
    | {
        readonly _tag: "RemoveItem"
        readonly organizationId: OrganizationKey.Encoded
        readonly sku: SkuKey.Encoded
        readonly after: Version.Encoded
        readonly importId: string
      }
}
