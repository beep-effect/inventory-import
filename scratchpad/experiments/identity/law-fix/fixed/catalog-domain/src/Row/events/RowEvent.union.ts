/**
 * Every event a row folds, as one union told by its `_tag`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import type { Change } from "../../values/Change.value.ts"
import type { Flags } from "../../values/Flags.value.ts"
import type { ImportKey } from "../../values/ImportKey.id.ts"
import type { Label } from "../../values/Label.value.ts"
import type { Level } from "../../values/Level.value.ts"
import type { Step } from "../../values/Step.value.ts"
import * as RowDecided from "./RowDecided.event.ts"
import * as StepUndone from "./StepUndone.event.ts"

/**
 * **Details**
 *
 * The cases are told apart by `_tag`: `RowEvent.guards.RowDecided` and `RowEvent.guards.StepUndone`.
 *
 * @category models
 * @since 0.0.0
 */
export const RowEvent = S.Union([RowDecided.Event, StepUndone.Event])
  .pipe($I.annotate("RowEvent", { description: "An event a row folds: a decision, or its undo" }), S.toTaggedUnion("_tag"))
/**
 * The decoded value of `RowEvent`: a `RowDecided` or a `StepUndone` event.
 *
 * @category models
 * @since 0.0.0
 */
export type RowEvent = typeof RowEvent.Type
/** `RowEvent` on the wire. */
export declare namespace RowEvent {
  export type Encoded =
    | {
        readonly _tag: "RowDecided"
        readonly importId: ImportKey.Encoded
        readonly organizationId: string
        readonly change: Change.Encoded
        readonly by: string
        readonly step: Step.Encoded
        readonly flags: Flags.Encoded
        readonly madeOn: number
        readonly label: Label.Encoded
      }
    | {
        readonly _tag: "StepUndone"
        readonly next: Level.Encoded
        readonly below: string
        readonly undo: Change.Encoded
        readonly step: Step.Encoded
        readonly by: string
      }
}
