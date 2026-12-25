/**
 * One command of the import, what the import decides of it, and the one rejection only it returns.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import * as Domain from "@alchemy.run/domain"

import type { Actor } from "../../Actor/Actor.context.ts"
import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { $I } from "../../internal/identity.ts"
import { rejectionUnion } from "../../internal/rejectionUnion.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { ImportNotFound, NoImportThere, NotOpen, NotPermitted } from "../Import.rejection.ts"
import * as ImportState from "../Import.state.ts"
import * as SuggestionRecorded from "../events/SuggestionRecorded.event.ts"

/**
 * Suggestions are already being worked out for this file
 *
 * **Details**
 *
 * A pass asked for in this opening has not ended (`passAt` is not 0). The refused ask takes no call from the day's
 * allowance: the call is the pass's, and a refused ask starts none.
 *
 * @category errors
 */
export class SuggestionsStillRunning extends Domain.Rejection(
  "SuggestionsStillRunning",
  {},
  $I.named("SuggestionsStillRunning", { description: "Suggestions are already being worked out for this file" })
) {
  /** Whether a refusal is this one: a press while the import's pass still runs. */
  static readonly is = rejectionUnion([this]).is
}

/**
 * Record that a suggestion was asked for; it changes no decision
 *
 * **Details**
 *
 * It names only the import: the suggestion itself is not recorded, only that one was asked for. A pass then works
 * the suggestions out, and until that pass ends a second ask is refused.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "RecordSuggestion",
  {
    middleware: [Session],
    input: { importId: ImportKey },
    events: [SuggestionRecorded.Event],
    rejects: [NotPermitted, ImportNotFound, NotOpen, SuggestionsStillRunning]
  },
  $I.named("RecordSuggestion", { description: "Record that a suggestion was asked for; it changes no decision" })
) {}

/** Refuses `NotPermitted` for a viewer, or for an agent whose `maxRole` is viewer, in one condition. */
const requireEditor = Effect.fnUntraced(function* (actor: Actor): Effect.fn.Return<void, NotPermitted> {
  if (actor.role === "viewer" || (O.isSome(actor.agent) && actor.agent.value.maxRole === "viewer")) {
    return yield* NotPermitted.make({ required: "editor" })
  }
})

/**
 * Records one `SuggestionRecorded` on an open import, refusing `NotPermitted` first for a viewer or for an agent whose
 * `maxRole` is viewer, in one condition, then `ImportNotFound` for an import never staged or another organization's,
 * then `NotOpen`, then `SuggestionsStillRunning` while a pass asked for in this opening has not ended. The event names
 * the agent that acted for the person, and no agent when the person acted alone, and carries the person's name and
 * the role they hold themselves at the press, not the agent's lowered one, with the number of the suggestion and the
 * opening it was asked in.
 *
 * @category combinators
 */
export const decide = Effect.fn("Import.RecordSuggestion")(function* (
  s: ImportState.State
): Effect.fn.Return<
  ReadonlyArray<SuggestionRecorded.Event>,
  ImportNotFound | NotOpen | NotPermitted | SuggestionsStillRunning,
  CurrentActor
> {
  const actor = yield* CurrentActor
  yield* requireEditor(actor)
  if (ImportState.guards.Unstaged(s) || actor.organizationId !== s.organizationId) {
    return yield* ImportNotFound.make({ reason: NoImportThere })
  }
  if (!ImportState.guards.Open(s)) return yield* NotOpen.make({})
  if (s.passAt !== 0) return yield* SuggestionsStillRunning.make({})
  const pass = s.suggestions + 1
  return [
    SuggestionRecorded.Event.make(
      O.isSome(actor.agent)
        ? {
            by: actor.memberId,
            agent: O.some(actor.agent.value.agent),
            byName: O.some(actor.name),
            role: O.some(actor.agent.value.personRole),
            pass,
            opening: s.confirms
          }
        : {
            by: actor.memberId,
            agent: O.none(),
            byName: O.some(actor.name),
            role: O.some(actor.role),
            pass,
            opening: s.confirms
          }
    )
  ]
})
