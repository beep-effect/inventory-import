/**
 * The import prevented a delayed confirm from using an unused plan.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"

import * as Domain from "@alchemy.run/domain"

import { ConfirmKey } from "../../Item/ItemText.schema.ts"
import * as ImportState from "../Import.state.ts"
import { ConfirmPlanHistory, planToken } from "../values/ConfirmPlanHistory.value.ts"

/**
 * A confirm id can no longer be accepted for this import
 *
 * **Details**
 *
 * The import authorized expiry for this unused confirm id.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ConfirmPlanFenced",
  { plan: ConfirmKey },
  { description: "A confirm id can no longer be accepted for this import" }
) {}

/**
 * The fence changes no counts, standing or review cursor.
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { evolve } from "@inventory/catalog-domain/Import/events/ConfirmPlanFenced.event"
   *
   * const apply = (state: Parameters<typeof evolve>[0], event: Parameters<typeof evolve>[1]) => evolve(event)(state)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (event: Event): (state: ImportState.State) => ImportState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { evolve } from "@inventory/catalog-domain/Import/events/ConfirmPlanFenced.event"
   *
   * const apply = (state: Parameters<typeof evolve>[0], event: Parameters<typeof evolve>[1]) => evolve(state, event)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (state: ImportState.State, event: Event): ImportState.State
} = dual(2, (state: ImportState.State, event: Event) => {
  if (ImportState.guards.Unstaged(state)) return state
  const history = state.planHistory
  const planHistory = ConfirmPlanHistory.make({ ...history, fenced: history.fenced + planToken(event.plan) })
  return ImportState.State.match(state, {
    Unstaged: (before) => before,
    Open: (before) => ImportState.Open.make({ ...before, planHistory }),
    Imported: (before) => ImportState.Imported.make({ ...before, planHistory }),
    TakenBack: (before) => ImportState.TakenBack.make({ ...before, planHistory }),
    Removed: (before) => ImportState.Removed.make({ ...before, planHistory })
  })
})
