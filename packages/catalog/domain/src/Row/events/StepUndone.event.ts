/**
 * One event of a row, and what it makes of a row.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../../internal/identity.ts"
import { SealedHistoryText } from "../../values/Below.value.ts"
import { Change } from "../../values/Change.value.ts"
import { Level } from "../../values/Level.value.ts"
import { Step } from "../../values/Step.value.ts"
import * as RowState from "../Row.state.ts"
import { Undone } from "../values/Undone.value.ts"

/**
 * A row's decision was taken back, and the one under it put back
 *
 * **Details**
 *
 * `next` goes under the decision put back, with `below` under it. `undo`, `step` and `by` say which change was taken
 * back, in which step and by whom: the row keeps them as its last undo.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "StepUndone",
  { next: Level, below: SealedHistoryText, undo: Change, step: Step, by: S.String },
  $I.named("StepUndone", { description: "A row's decision was taken back, and the one under it put back" })
) {
  static readonly is = S.is(this)
}

/**
 * What a row is after `StepUndone`: the decision under the one taken back, or none.
 *
 * **Details**
 *
 * When nothing was under the decision taken back, the row is `Undecided`. Either way the undo becomes the row's last.
 * A row that holds no decision is left as it is.
 *
 * **Example** (Put back the decision under)
 *
 * ```ts
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import * as Level from "@inventory/catalog-domain/values/Level.value"
 * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
 * import * as StepUndone from "@inventory/catalog-domain/Row/events/StepUndone.event"
 * import * as Undone from "@inventory/catalog-domain/Row/values/Undone.value"
 *
 * const decided = RowState.Decided.make({
 *   importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
 *   organizationId: "org-1",
 *   change: 4,
 *   by: "dana",
 *   step: "s-2",
 *   flags: '{"kept":false}',
 *   madeOn: 1,
 *   label: "Leave out",
 *   under: Level.Level.make({
 *     change: 3,
 *     by: "ana",
 *     step: "s-1",
 *     flags: '{"kept":true}',
 *     madeOn: 1,
 *     label: "Keep",
 *     bySize: 3,
 *     stepSize: 3,
 *     flagsSize: 13,
 *     labelSize: 4
 *   }),
 *   below: "",
 *   belowSize: 0,
 *   undone: Undone.noUndo
 * })
 *
 * const after = StepUndone.evolve(
 *   decided,
 *   StepUndone.Event.make({ next: Level.noLevel, below: "", undo: 4, step: "s-3", by: "dana" })
 * )
 *
 * RowState.guards.Decided(after) && after.by // => "ana"
 * after.undone.change // => 4
 * ```
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Restore the decision underneath)
   *
   * ```ts
   * import * as ImportKey from "@inventory/catalog-contract/values/ImportId.id"
   * import * as Level from "@inventory/catalog-domain/values/Level.value"
   * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
   * import * as StepUndone from "@inventory/catalog-domain/Row/events/StepUndone.event"
   * import * as Undone from "@inventory/catalog-domain/Row/values/Undone.value"
   *
   * const decided = RowState.Decided.make({
   *   importId: ImportKey.ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
   *   organizationId: "org-1",
   *   change: 4,
   *   by: "dana",
   *   step: "s-2",
   *   flags: '{"kept":false}',
   *   madeOn: 1,
   *   label: "Leave out",
   *   under: Level.Level.make({
   *     change: 3,
   *     by: "ana",
   *     step: "s-1",
   *     flags: '{"kept":true}',
   *     madeOn: 1,
   *     label: "Keep",
   *     bySize: 3,
   *     stepSize: 3,
   *     flagsSize: 13,
   *     labelSize: 4
   *   }),
   *   below: "",
   *   belowSize: 0,
   *   undone: Undone.noUndo
   * })
   * const event = StepUndone.Event.make({ next: Level.noLevel, below: "", undo: 4, step: "s-3", by: "dana" })
   * const after = StepUndone.evolve(event)(decided)
   *
   * RowState.guards.Decided(after) && after.by // => "ana"
   * after.undone.change // => 4
   * ```
   */
  (e: Event): (s: RowState.State) => RowState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Restore the decision underneath)
   *
   * ```ts
   * import * as ImportKey from "@inventory/catalog-contract/values/ImportId.id"
   * import * as Level from "@inventory/catalog-domain/values/Level.value"
   * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
   * import * as StepUndone from "@inventory/catalog-domain/Row/events/StepUndone.event"
   * import * as Undone from "@inventory/catalog-domain/Row/values/Undone.value"
   *
   * const decided = RowState.Decided.make({
   *   importId: ImportKey.ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
   *   organizationId: "org-1",
   *   change: 4,
   *   by: "dana",
   *   step: "s-2",
   *   flags: '{"kept":false}',
   *   madeOn: 1,
   *   label: "Leave out",
   *   under: Level.Level.make({
   *     change: 3,
   *     by: "ana",
   *     step: "s-1",
   *     flags: '{"kept":true}',
   *     madeOn: 1,
   *     label: "Keep",
   *     bySize: 3,
   *     stepSize: 3,
   *     flagsSize: 13,
   *     labelSize: 4
   *   }),
   *   below: "",
   *   belowSize: 0,
   *   undone: Undone.noUndo
   * })
   * const event = StepUndone.Event.make({ next: Level.noLevel, below: "", undo: 4, step: "s-3", by: "dana" })
   * const after = StepUndone.evolve(decided, event)
   *
   * RowState.guards.Decided(after) && after.by // => "ana"
   * after.undone.change // => 4
   * ```
   */
  (s: RowState.State, e: Event): RowState.State
} = dual(2, (s: RowState.State, e: Event): RowState.State =>
  !RowState.guards.Decided(s)
    ? s
    : s.under.change !== 0
      ? RowState.Decided.make({
          importId: s.importId,
          organizationId: s.organizationId,
          change: s.under.change,
          by: s.under.by,
          step: s.under.step,
          flags: s.under.flags,
          madeOn: s.under.madeOn,
          label: s.under.label,
          under: e.next,
          below: e.below,
          belowSize: e.below.length,
          undone: Undone.make({ change: e.undo, step: e.step, by: e.by })
        })
      : RowState.Undecided.make({
          importId: s.importId,
          organizationId: s.organizationId,
          undone: Undone.make({ change: e.undo, step: e.step, by: e.by })
        })
)
