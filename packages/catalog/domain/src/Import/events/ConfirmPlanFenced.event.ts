/**
 * The import prevented a delayed confirm from using an unused plan.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { ConfirmKey } from "../../Item/ItemText.schema.ts"
import { $I } from "../../internal/identity.ts"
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
  $I.named("ConfirmPlanFenced", { description: "A confirm id can no longer be accepted for this import" })
) {
  static readonly is = S.is(this)
}

/**
 * The fence changes no counts, standing or review cursor.
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Remember a fenced plan)
   *
   * ```ts
   * import { Event, evolve } from "@inventory/catalog-domain/Import/events/ConfirmPlanFenced.event"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const event = Event.make({plan: "plan-1"})
   * const after = evolve(event)(before)
   *
   * ImportState.guards.Open(after) && after.planHistory.fenced // => "|plan:plan-1|"
   * ```
   */
  (event: Event): (state: ImportState.State) => ImportState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Remember a fenced plan)
   *
   * ```ts
   * import { Event, evolve } from "@inventory/catalog-domain/Import/events/ConfirmPlanFenced.event"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const event = Event.make({plan: "plan-1"})
   * const after = evolve(before, event)
   *
   * ImportState.guards.Open(after) && after.planHistory.fenced // => "|plan:plan-1|"
   * ```
   */
  (state: ImportState.State, event: Event): ImportState.State
} = dual(2, (state: ImportState.State, event: Event) => {
  if (ImportState.guards.Unstaged(state)) return state
  const history = state.planHistory
  const planHistory = ConfirmPlanHistory.make(
    Struct.assign(history, { fenced: history.fenced + planToken(event.plan) })
  )
  return ImportState.State.match(state, {
    Unstaged: (before) => before,
    Open: (before) => ImportState.Open.make(Struct.assign(before, { planHistory })),
    Imported: (before) => ImportState.Imported.make(Struct.assign(before, { planHistory })),
    TakenBack: (before) => ImportState.TakenBack.make(Struct.assign(before, { planHistory })),
    Removed: (before) => ImportState.Removed.make(Struct.assign(before, { planHistory }))
  })
})
