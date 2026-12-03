/**
 * Every event an act on a group folds, as one union told by its `_tag`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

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
 * **Details**
 *
 * The cases are told apart by `_tag`: `GroupEvent.guards.GroupDecided` and `GroupEvent.guards.GroupUndone`.
 *
 * @category models
 * @since 0.0.0
 */
export const GroupEvent = S.Union([GroupDecided.Event, GroupUndone.Event])
  .pipe($I.annotate("GroupEvent", { description: "An event an act on a group of rows folds: the act, or its undo" }), S.toTaggedUnion("_tag"))
/**
 * The decoded value of `GroupEvent`: a `GroupDecided` or a `GroupUndone` event.
 *
 * @category models
 * @since 0.0.0
 */
export type GroupEvent = typeof GroupEvent.Type
/** `GroupEvent` on the wire. */
export declare namespace GroupEvent {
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
        readonly under: Change.Encoded
      }
    | { readonly _tag: "GroupUndone"; readonly change: Change.Encoded }
}
