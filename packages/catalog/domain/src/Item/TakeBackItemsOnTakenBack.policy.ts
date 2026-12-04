/**
 * Starts the walk of a take-back's items from the committed take-back, not from the request that sent it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Schedule from "effect/Schedule"

import * as Domain from "@alchemy.run/domain"
import type { TriggerOf } from "@alchemy.run/domain/Policy"

import { Import } from "../Import/Import.aggregate.ts"
import * as ImportState from "../Import/Import.state.ts"
import * as ImportTakenBack from "../Import/events/ImportTakenBack.event.ts"
import { $I } from "../internal/identity.ts"
import { TakeBackItems } from "./TakeBackItems.saga.ts"

/**
 * Start walking the items of a committed take-back
 *
 * **Details**
 *
 * Every committed take-back starts at most one walk, keyed by the import and the take-back's change.
 *
 * @category models
 */
export class TakeBackItemsOnTakenBack extends Domain.Policy(
  "TakeBackItemsOnTakenBack",
  { from: Import, on: [ImportTakenBack.Event] },
  $I.named("TakeBackItemsOnTakenBack", { description: "Start walking the items of a committed take-back" })
) {}

/**
 * Starts the walk without waiting for its result, acting as the member who took the import back (the event's `by`).
 *
 * @category layers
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
  }),
  // A start that dies (the host's storage, the workflow engine not reached) is tried three times more, 200 ms, 400 ms
  // and 800 ms apart, before the platform's redelivery. The start is keyed, so a try that did start the run and died
  // after it starts nothing twice.
  { retry: Schedule.max([Schedule.exponential("200 millis"), Schedule.recurs(3)]) }
)
