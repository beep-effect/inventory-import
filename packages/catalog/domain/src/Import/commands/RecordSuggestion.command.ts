/**
 * One command of the import, and what the import decides of it; it returns no rejection of its own.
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
import { ImportKey } from "../../values/ImportKey.id.ts"
import { ImportNotFound, NoImportThere, NotOpen, NotPermitted } from "../Import.rejection.ts"
import * as ImportState from "../Import.state.ts"
import * as SuggestionRecorded from "../events/SuggestionRecorded.event.ts"

/**
 * Record that a suggestion was asked for; it changes no decision
 *
 * **Details**
 *
 * It names only the import: the suggestion itself is not recorded, only that one was asked for.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "RecordSuggestion",
  {
    middleware: [Session],
    input: { importId: ImportKey },
    events: [SuggestionRecorded.Event],
    rejects: [NotPermitted, ImportNotFound, NotOpen]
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
 * then `NotOpen`. The event names the agent that acted for the person, and no agent when the person acted alone.
 *
 * @category combinators
 */
export const decide = Effect.fn("Import.RecordSuggestion")(function* (
  s: ImportState.State
): Effect.fn.Return<ReadonlyArray<SuggestionRecorded.Event>, ImportNotFound | NotOpen | NotPermitted, CurrentActor> {
  const actor = yield* CurrentActor
  yield* requireEditor(actor)
  if (ImportState.guards.Unstaged(s) || actor.organizationId !== s.organizationId) {
    return yield* ImportNotFound.make({ reason: NoImportThere })
  }
  if (!ImportState.guards.Open(s)) return yield* NotOpen.make({})
  return [
    SuggestionRecorded.Event.make(
      O.isSome(actor.agent)
        ? { by: actor.memberId, agent: O.some(actor.agent.value.agent) }
        : { by: actor.memberId, agent: O.none() }
    )
  ]
})
