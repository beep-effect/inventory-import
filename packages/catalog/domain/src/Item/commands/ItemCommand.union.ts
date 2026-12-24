/**
 * Every command the item decides, as one union told by its `_tag`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import type { ConfirmKey, Fields, OrganizationKey, SkuKey, Version } from "../ItemText.schema.ts"
import * as CreateItem from "./CreateItem.command.ts"
import * as EditItem from "./EditItem.command.ts"
import * as RemoveItem from "./RemoveItem.command.ts"
import * as ReplaceItem from "./ReplaceItem.command.ts"
import * as RestoreItem from "./RestoreItem.command.ts"

/**
 * A command the item decides
 *
 * **Details**
 *
 * The cases are told by `_tag`. Only the server sends them: the model's own sagas for an import's confirm and
 * take-back, and the server's endpoint for a person's edit.
 *
 * @see {@link ItemCommand.Encoded} for the cases tagged `ReplaceItem` and `RestoreItem` among others
 * @category models
 */
export const ItemCommand = S.Union([
  CreateItem.Command,
  ReplaceItem.Command,
  RestoreItem.Command,
  RemoveItem.Command,
  EditItem.Command
]).pipe($I.annotate("ItemCommand", { description: "A command the item decides" }), S.toTaggedUnion("_tag"))
export type ItemCommand = typeof ItemCommand.Type
export declare namespace ItemCommand {
  /**
   * The `ItemCommand` shape as it is encoded.
   *
   * @see {@link ItemCommand} for the schema that checks the cases tagged `ReplaceItem` and `RestoreItem` among others
   * @category models
   */
  export type Encoded =
    | CreateItem.Command.Encoded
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
    | EditItem.Command.Encoded
}
