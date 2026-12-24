/**
 * Every event an act on a group folds, as one union told by its `_tag`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { ActionNoticeText } from "../../Review/values/ActionNotice.value.ts"
import { $I } from "../../internal/identity.ts"
import type { Change } from "../../values/Change.value.ts"
import type { ImportKey } from "../../values/ImportKey.id.ts"
import type { Label } from "../../values/Label.value.ts"
import type { Patch } from "../../values/Patch.value.ts"
import type { Rows } from "../../values/Rows.value.ts"
import type { Size } from "../../values/Size.value.ts"
import type { Step } from "../../values/Step.value.ts"
import * as GroupDecided from "./GroupDecided.event.ts"
import * as GroupUndone from "./GroupUndone.event.ts"

/**
 * An event an act on a group of rows folds: the act, or its undo
 *
 * **Details**
 *
 * The cases are told apart by `_tag`: `GroupEvent.guards.GroupDecided` and `GroupEvent.guards.GroupUndone`.
 *
 * @see {@link GroupEvent.Encoded} for the cases tagged `GroupDecided` and `GroupUndone`
 * @category models
 */
export const GroupEvent = S.Union([GroupDecided.Event, GroupUndone.Event]).pipe(
  $I.annotate("GroupEvent", { description: "An event an act on a group of rows folds: the act, or its undo" }),
  S.toTaggedUnion("_tag")
)
export type GroupEvent = typeof GroupEvent.Type
export declare namespace GroupEvent {
  /**
   * The `GroupEvent` shape as it is encoded.
   *
   * @see {@link GroupEvent} for the schema that checks the cases tagged `GroupDecided` and `GroupUndone`
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "GroupDecided"
        readonly importId: ImportKey.Encoded
        readonly organizationId: string
        readonly change: Change.Encoded
        readonly by: string
        readonly byName?: string
        readonly step: Step.Encoded
        readonly patch: Patch.Encoded
        readonly rows: Rows.Encoded
        readonly count: Size.Encoded
        readonly madeOn: number
        readonly label: Label.Encoded
        readonly notice?: ActionNoticeText.Encoded
        readonly under: Change.Encoded
      }
    | { readonly _tag: "GroupUndone"; readonly change: Change.Encoded }
}
