/**
 * Arms the deadline of every suggestion pass when its press is recorded: one scheduled `ExpireSuggestionPass`, due
 * ten minutes after `SuggestionRecorded`.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"

import * as Domain from "@alchemy.run/domain"
import type { TriggerOf } from "@alchemy.run/domain/Policy"

import { ownValue } from "@inventory/kernel/Invariant"

import { Actor, actingAs } from "../Actor/Actor.context.ts"
import { Import } from "../Import/Import.aggregate.ts"
import * as ImportState from "../Import/Import.state.ts"
import * as ExpireSuggestionPass from "../Import/commands/ExpireSuggestionPass.command.ts"
import * as SuggestionRecorded from "../Import/events/SuggestionRecorded.event.ts"
import { $I } from "../internal/identity.ts"
import { passEndsAfter } from "./Suggest.rules.ts"
import { PassOutcome, PassOutcomeText } from "./values/PassOutcome.value.ts"

/**
 * End every suggestion pass that never reports back, ten minutes after its press
 *
 * **Details**
 *
 * Every recorded press that numbers a pass gets one deadline, named `suggestion-pass` on its import's own instance.
 * A pass that reported first is left as it ended: `ExpireSuggestionPass` records nothing there, so nothing is
 * unscheduled.
 *
 * @category models
 */
export class SuggestionDeadline extends Domain.Policy(
  "SuggestionDeadline",
  { from: Import, on: [SuggestionRecorded.Event] },
  $I.named("SuggestionDeadline", {
    description: "End every suggestion pass that never reports back, ten minutes after its press"
  })
) {}

// The id a pass's deadline is scheduled under, on its import's own instance. One pass runs at a time on an import,
// so the next press arms the same name again for its own pass.
const deadlineId = "suggestion-pass"

/**
 * Schedules the pass's `ExpireSuggestionPass`, as the member who pressed with the role the event carries.
 *
 * **Details**
 *
 * The deadline is counted from when the policy runs for `SuggestionRecorded`, `passEndsAfter` later, and says of the
 * pass what a pass that could not store says: nothing was made. A redelivery of the same event schedules under the
 * same id, so one deadline is armed however often the policy runs. An event stored before a pass had a number, or
 * with no name or role, arms nothing: it marked no pass as running.
 *
 * **Gotchas**
 *
 * The delay is given as a number of milliseconds and the id as a fixed text because the model's search follows a
 * schedule only when it reads both as plain values.
 *
 * @category layers
 */
export const SuggestionDeadlineLive = SuggestionDeadline.toLayer(
  Effect.gen(function* () {
    const imports = yield* Import
    const unreported = yield* PassOutcomeText.encodeEffect(PassOutcome.cases.Failed.make({})).pipe(
      ownValue("SuggestionDeadline: the outcome of a pass that never reported did not encode")
    )
    return Effect.fn("SuggestionDeadline.arm")(function* ({
      source,
      event
    }: TriggerOf<typeof SuggestionDeadline>): Effect.fn.Return<void> {
      if (event.pass === 0 || O.isNone(event.role) || O.isNone(event.byName)) return
      const state = yield* imports.get(source)
      if (ImportState.guards.Unstaged(state)) return
      const actor = Actor.make({
        organizationId: state.organizationId,
        memberId: event.by,
        name: event.byName.value,
        role: event.role.value,
        agent: O.none()
      })
      yield* imports
        .schedule(ExpireSuggestionPass.Command.make({ importId: source.id, pass: event.pass, outcome: unreported }), {
          after: Duration.toMillis(passEndsAfter),
          commandId: deadlineId
        })
        .pipe(actingAs(actor))
    })
  }),
  // A schedule that dies (the host's storage not reached) is tried three times more, 200 ms, 400 ms and 800 ms apart,
  // before the platform's redelivery. The deadline is named, so a try that did arm it and died after arms nothing twice.
  { retry: Schedule.max([Schedule.exponential("200 millis"), Schedule.recurs(3)]) }
)
