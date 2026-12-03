/**
 * Every event the item folds, as one union told by its `_tag`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import type { ConfirmKey, Fields, SourcePart, SourceRow, Version } from "../ItemText.schema.ts"
import * as ItemCreated from "./ItemCreated.event.ts"
import * as ItemRemoved from "./ItemRemoved.event.ts"
import * as ItemReplaced from "./ItemReplaced.event.ts"
import * as ItemRestored from "./ItemRestored.event.ts"

/**
 * **Details**
 *
 * The cases are told by `_tag`: each is recorded by one of the item's own commands.
 *
 * @category models
 * @since 0.0.0
 */
export const ItemEvent = S.Union([ItemCreated.Event, ItemReplaced.Event, ItemRestored.Event, ItemRemoved.Event])
  .pipe($I.annotate("ItemEvent", { description: "An event the item folds" }), S.toTaggedUnion("_tag"))
/**
 * An event the item folds, as `ItemEvent` decodes it.
 *
 * @category models
 * @since 0.0.0
 */
export type ItemEvent = typeof ItemEvent.Type
/**
 * The encoded side of `ItemEvent`: each case with its `_tag` and its fields as they are written.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace ItemEvent {
  export type Encoded =
    | {
        readonly _tag: "ItemCreated"
        readonly organizationId: string
        readonly createdBy: string
        readonly importId: string
        readonly confirm: ConfirmKey.Encoded
        readonly row: SourceRow.Encoded
        readonly part: SourcePart.Encoded
        readonly fields: Fields.Encoded
        readonly version: Version.Encoded
      }
    | {
        readonly _tag: "ItemReplaced"
        readonly importId: string
        readonly confirm: ConfirmKey.Encoded
        readonly fields: Fields.Encoded
        readonly version: Version.Encoded
        readonly was: Fields.Encoded
        readonly wasVersion: Version.Encoded
        readonly by: string
      }
    | {
        readonly _tag: "ItemRestored"
        readonly importId: string
        readonly fields: Fields.Encoded
        readonly version: Version.Encoded
      }
    | {
        readonly _tag: "ItemRemoved"
        readonly importId: string
      }
}
