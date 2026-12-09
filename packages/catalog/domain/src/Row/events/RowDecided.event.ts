/**
 * One event of a row, and what it makes of a row.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../../internal/identity.ts"
import { CUT, MOST_BELOW } from "../../values/Below.value.ts"
import { Change } from "../../values/Change.value.ts"
import { Flags } from "../../values/Flags.value.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { Label } from "../../values/Label.value.ts"
import { Level, noLevel, seal } from "../../values/Level.value.ts"
import { Step } from "../../values/Step.value.ts"
import * as RowState from "../Row.state.ts"

/**
 * A row's decision was recorded, over the one it replaces
 *
 * **Details**
 *
 * It says by whom the row was decided, in which step, as which change of its import, with which flags and on which
 * matching.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "RowDecided",
  {
    importId: ImportKey,
    organizationId: S.String,
    change: Change,
    by: S.String,
    step: Step,
    flags: Flags,
    madeOn: S.Int,
    label: Label
  },
  $I.named("RowDecided", { description: "A row's decision was recorded, over the one it replaces" })
) {
  static readonly is = S.is(this)
}

/**
 * What a row is after `RowDecided`: the decision, over the one it replaces.
 *
 * **Details**
 *
 * The decision it replaces goes under it in full, and the one under that is sealed onto `below`. Once `below` is past
 * `MOST_BELOW` characters (asked of `belowSize`) the history is let go and `below` becomes `CUT`. The row's last undo is carried on.
 *
 * **Example** (A second decision keeps the first under it)
 *
 * ```ts
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
 * import * as RowDecided from "@inventory/catalog-domain/Row/events/RowDecided.event"
 * import * as Undone from "@inventory/catalog-domain/Row/values/Undone.value"
 *
 * const decided = (change: number, by: string, step: string) =>
 *   RowDecided.Event.make({
 *     importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
 *     organizationId: "org-1",
 *     change,
 *     by,
 *     step,
 *     flags: "{}",
 *     madeOn: 1,
 *     label: "Keep"
 *   })
 *
 * const first = RowDecided.evolve(RowState.Untouched.make({ undone: Undone.noUndo }), decided(1, "ana", "s-1"))
 * const second = RowDecided.evolve(first, decided(2, "dana", "s-2"))
 *
 * RowState.guards.Decided(second) && second.by // => "dana"
 * RowState.guards.Decided(second) && second.under.by // => "ana"
 * ```
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Keep the prior decision underneath)
   *
   * ```ts
   * import * as ImportKey from "@inventory/catalog-contract/values/ImportId.id"
   * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
   * import * as RowDecided from "@inventory/catalog-domain/Row/events/RowDecided.event"
   * import * as Undone from "@inventory/catalog-domain/Row/values/Undone.value"
   *
   * const decided = (change: number, by: string, step: string) =>
   *   RowDecided.Event.make({
   *     importId: ImportKey.ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
   *     organizationId: "org-1",
   *     change,
   *     by,
   *     step,
   *     flags: "{}",
   *     madeOn: 1,
   *     label: "Keep"
   *   })
   *
   * const first = RowDecided.evolve(RowState.Untouched.make({ undone: Undone.noUndo }), decided(1, "ana", "s-1"))
   * const event = decided(2, "dana", "s-2")
   * const after = RowDecided.evolve(event)(first)
   *
   * RowState.guards.Decided(after) && after.under.by // => "ana"
   * ```
   */
  (e: Event): (s: RowState.State) => RowState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Keep the prior decision underneath)
   *
   * ```ts
   * import * as ImportKey from "@inventory/catalog-contract/values/ImportId.id"
   * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
   * import * as RowDecided from "@inventory/catalog-domain/Row/events/RowDecided.event"
   * import * as Undone from "@inventory/catalog-domain/Row/values/Undone.value"
   *
   * const decided = (change: number, by: string, step: string) =>
   *   RowDecided.Event.make({
   *     importId: ImportKey.ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
   *     organizationId: "org-1",
   *     change,
   *     by,
   *     step,
   *     flags: "{}",
   *     madeOn: 1,
   *     label: "Keep"
   *   })
   *
   * const first = RowDecided.evolve(RowState.Untouched.make({ undone: Undone.noUndo }), decided(1, "ana", "s-1"))
   * const event = decided(2, "dana", "s-2")
   * const after = RowDecided.evolve(first, event)
   *
   * RowState.guards.Decided(after) && after.under.by // => "ana"
   * ```
   */
  (s: RowState.State, e: Event): RowState.State
} = dual(2, (s: RowState.State, e: Event): RowState.State => {
  const below =
    !RowState.guards.Decided(s) || s.under.change === 0
      ? ""
      : s.belowSize > MOST_BELOW
        ? CUT
        : seal({ level: s.under, below: s.below })
  return RowState.Decided.make({
    importId: e.importId,
    organizationId: e.organizationId,
    change: e.change,
    by: e.by,
    step: e.step,
    flags: e.flags,
    madeOn: e.madeOn,
    label: e.label,
    under: RowState.guards.Decided(s)
      ? Level.make({
          change: s.change,
          by: s.by,
          step: s.step,
          flags: s.flags,
          madeOn: s.madeOn,
          label: s.label,
          bySize: s.by.length,
          stepSize: s.step.length,
          flagsSize: s.flags.length,
          labelSize: s.label.length
        })
      : noLevel,
    below,
    belowSize: below.length,
    undone: s.undone
  })
})
