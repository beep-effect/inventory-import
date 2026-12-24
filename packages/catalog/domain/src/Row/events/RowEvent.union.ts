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
 * An event a row folds: a decision, or its undo
 *
 * **Details**
 *
 * The cases are told apart by `_tag`: `RowEvent.guards.RowDecided` and `RowEvent.guards.StepUndone`.
 *
 * @see {@link RowEvent.Encoded} for the cases tagged `RowDecided` and `StepUndone`
 * @category models
 */
export const RowEvent = S.Union([RowDecided.Event, StepUndone.Event]).pipe(
  $I.annotate("RowEvent", { description: "An event a row folds: a decision, or its undo" }),
  S.toTaggedUnion("_tag")
)
export type RowEvent = typeof RowEvent.Type
export declare namespace RowEvent {
  /**
   * The `RowEvent` shape as it is encoded.
   *
   * @see {@link RowEvent} for the schema that checks the cases tagged `RowDecided` and `StepUndone`
   * @category models
   */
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
