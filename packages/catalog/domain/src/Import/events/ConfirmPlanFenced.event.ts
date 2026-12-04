/**
 * The import prevented a delayed confirm from using an unused plan.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"

import * as Domain from "@alchemy.run/domain"

import { ConfirmKey } from "../../Item/ItemText.schema.ts"
import { $I } from "../../internal/identity.ts"
import * as ImportState from "../Import.state.ts"
import { ConfirmPlanHistory, planToken } from "../values/ConfirmPlanHistory.value.ts"

/**
 * The import authorized expiry for this unused confirm id.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ConfirmPlanFenced",
  { plan: ConfirmKey },
  $I.named("ConfirmPlanFenced", { description: "A confirm id can no longer be accepted for this import" })
) {}

/**
 * The fence changes no counts, standing or review cursor.
 *
 * @category combinators
 */
export const evolve: {
  (event: Event): (state: ImportState.State) => ImportState.State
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
