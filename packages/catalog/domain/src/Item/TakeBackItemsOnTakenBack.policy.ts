/**
 * Starts the walk of a take-back's items from the committed take-back, not from the request that sent it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import * as Domain from "@alchemy.run/domain"
import type { TriggerOf } from "@alchemy.run/domain/Policy"

import { Import } from "../Import/Import.aggregate.ts"
import * as ImportState from "../Import/Import.state.ts"
import * as ImportTakenBack from "../Import/events/ImportTakenBack.event.ts"
import { TakeBackItems } from "./TakeBackItems.saga.ts"

/**
 * Every committed take-back starts at most one walk, keyed by the import and the take-back's change.
 *
 * @category policies
 * @since 0.0.0
 */
export class TakeBackItemsOnTakenBack extends Domain.Policy(
  "TakeBackItemsOnTakenBack",
  { from: Import, on: [ImportTakenBack.Event] },
  { description: "Start walking the items of a committed take-back" }
) {}

/**
 * Starts the walk without waiting for its result, acting as the member who took the import back (the event's `by`).
 *
 * @category layers
 * @since 0.0.0
 */
export const TakeBackItemsOnTakenBackLive = TakeBackItemsOnTakenBack.toLayer(
  Effect.gen(function* () {
    const walker = yield* TakeBackItems
    const imports = yield* Import
    return Effect.fn("TakeBackItemsOnTakenBack.start")(function* ({
      source,
      event
    }: TriggerOf<typeof TakeBackItemsOnTakenBack>): Effect.fn.Return<void> {
      const state = yield* imports.get(source)
      if (ImportState.guards.Unstaged(state)) return
      yield* walker.start(`takeback:${source.id}:${event.change}`, {
        importId: source.id,
        organizationId: state.organizationId,
        change: event.change,
        since: event.since,
        by: event.by
      })
    })
  })
)
