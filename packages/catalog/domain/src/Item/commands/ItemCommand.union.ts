/**
 * Every command the item decides, as one union told by its `_tag`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import type {
  Aisle,
  ConfirmKey,
  Fields,
  OrganizationKey,
  ShelfCodeText,
  SkuKey,
  SourcePart,
  SourceRow,
  Version
} from "../ItemText.schema.ts"
import type { CreatedOn } from "../values/CreatedOn.value.ts"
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
   * @category models
   */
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
        readonly createdOn?: CreatedOn.Encoded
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
    | {
        readonly _tag: "EditItem"
        readonly organizationId: OrganizationKey.Encoded
        readonly sku: SkuKey.Encoded
        readonly expect: Version.Encoded
        readonly fields: Fields.Encoded
        readonly aisle: Aisle.Encoded
        readonly shelfCode?: ShelfCodeText.Encoded
        readonly version: Version.Encoded
      }
}
