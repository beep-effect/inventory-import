/**
 * Every event the item folds, as one union told by its `_tag`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import type { Aisle, ConfirmKey, Fields, Version } from "../ItemText.schema.ts"
import type { EditAudit } from "../values/EditAudit.value.ts"
import * as ItemCreated from "./ItemCreated.event.ts"
import * as ItemEdited from "./ItemEdited.event.ts"
import * as ItemRemoved from "./ItemRemoved.event.ts"
import * as ItemReplaced from "./ItemReplaced.event.ts"
import * as ItemRestored from "./ItemRestored.event.ts"

/**
 * An event the item folds
 *
 * **Details**
 *
 * The cases are told by `_tag`: each is recorded by one of the item's own commands.
 *
 * @see {@link ItemEvent.Encoded} for the event shapes on the wire
 * @category models
 */
export const ItemEvent = S.Union([
  ItemCreated.Event,
  ItemReplaced.Event,
  ItemRestored.Event,
  ItemRemoved.Event,
  ItemEdited.Event
]).pipe($I.annotate("ItemEvent", { description: "An event the item folds" }), S.toTaggedUnion("_tag"))
export type ItemEvent = typeof ItemEvent.Type
export declare namespace ItemEvent {
  /**
   * The `ItemEvent` shape as it is encoded.
   *
   * @see {@link ItemEvent} for the decoded events
   * @category models
   */
  export type Encoded =
    | ItemCreated.Event.Encoded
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
    | {
        readonly _tag: "ItemEdited"
        readonly fields: Fields.Encoded
        readonly aisle: Aisle.Encoded
        readonly version: Version.Encoded
        readonly by: string
        readonly audit?: EditAudit.Encoded
      }
}
