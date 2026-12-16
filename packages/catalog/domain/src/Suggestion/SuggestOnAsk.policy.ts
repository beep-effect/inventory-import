/**
 * Start the pass that works out suggestions from the recorded press, never from the request that sent it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"

import * as Domain from "@alchemy.run/domain"
import type { TriggerOf } from "@alchemy.run/domain/Policy"

import { Import } from "../Import/Import.aggregate.ts"
import * as ImportState from "../Import/Import.state.ts"
import * as SuggestionRecorded from "../Import/events/SuggestionRecorded.event.ts"
import { $I } from "../internal/identity.ts"
import { SuggestionPass } from "./SuggestionPass.saga.ts"

/**
 * Start working out the suggestions a person asked for
 *
 * **Details**
 *
 * Every recorded suggestion that numbers a pass starts at most one run, keyed by the import and the place of the
 * event in its history. The run is given who pressed, with the name and the role the event carries.
 *
 * @category models
 */
export class SuggestOnAsk extends Domain.Policy(
  "SuggestOnAsk",
  { from: Import, on: [SuggestionRecorded.Event] },
  $I.named("SuggestOnAsk", { description: "Start working out the suggestions a person asked for" })
) {}

/**
 * Schedule the pass without waiting for its result.
 *
 * **Details**
 *
 * An event stored before a pass had a number, or with no name or role, starts nothing: it marked no pass as running,
 * so nothing waits for one.
 *
 * @category layers
 */
export const SuggestOnAskLive = SuggestOnAsk.toLayer(
  Effect.gen(function* () {
    const passes = yield* SuggestionPass
    const imports = yield* Import
    return Effect.fn("SuggestOnAsk.start")(function* ({
      source,
      event,
      envelope
    }: TriggerOf<typeof SuggestOnAsk>): Effect.fn.Return<void> {
      if (event.pass === 0 || O.isNone(event.role) || O.isNone(event.byName)) return
      const state = yield* imports.get(source)
      if (ImportState.guards.Unstaged(state)) return
      yield* passes.start(`${source.id}:${envelope.seq}`, {
        importId: source.id,
        organizationId: state.organizationId,
        by: event.by,
        byName: event.byName.value,
        role: event.role.value,
        pass: event.pass,
        opening: event.opening
      })
    })
  }),
  // A start that dies is tried three times more, 200 ms, 400 ms and 800 ms apart, before the platform's redelivery.
  // The start is keyed, so a try that did start the run and died after it starts nothing twice.
  { retry: Schedule.max([Schedule.exponential("200 millis"), Schedule.recurs(3)]) }
)
