/**
 * The pass that worked out suggestions for an import records that it ended.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { ImportNotFound, NotPermitted, requireOwnedImport } from "../Import.rejection.ts"
import * as ImportState from "../Import.state.ts"
import * as SuggestionPassEnded from "../events/SuggestionPassEnded.event.ts"

/**
 * Record that the pass working out suggestions for the import ended
 *
 * **Details**
 *
 * Sent by the pass itself, as the member who asked. It names the suggestion whose pass it was and the opening that
 * asked for it, and carries what the pass did.
 *
 * @see {@link Command.Encoded} for fields such as `_tag` and `importId`
 * @category models
 */
export class Command extends Domain.Command(
  "EndSuggestionPass",
  {
    middleware: [Session],
    input: {
      importId: ImportKey,
      pass: S.Int.annotateKey({ description: "The number of the suggestion whose pass ended" }),
      opening: S.Int.annotateKey({ description: "The import's count of confirms when the pass was asked for" }),
      outcome: S.String.annotateKey({ description: "What the pass did, as the text `PassOutcome` reads" })
    },
    events: [SuggestionPassEnded.Event],
    rejects: [NotPermitted, ImportNotFound]
  },
  $I.named("EndSuggestionPass", {
    description: "Record that the pass working out suggestions for the import ended"
  })
) {}

export declare namespace Command {
  /**
   * The `Command` shape as it is encoded.
   *
   * @see {@link Command} for the schema that checks fields such as `_tag` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "EndSuggestionPass"
    readonly importId: ImportKey.Encoded
    readonly pass: number
    readonly opening: number
    readonly outcome: string
  }
}

type Decision = Effect.Effect<ReadonlyArray<SuggestionPassEnded.Event>, ImportNotFound | NotPermitted, CurrentActor>

/**
 * Records the end of the pass the import is waiting for; the end of any other pass records nothing.
 *
 * **Details**
 *
 * It refuses `NotPermitted` for a viewer, then `ImportNotFound` for an import never staged or another organization's.
 * An import that is no longer open, an opening later than the one that asked, or a pass that is not the one running
 * answers with no event: a repeat, or an end that arrives after a confirm and a reopen, changes nothing.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the command before supplying the state.
   *
   * **Example** (End the pass an import waits for)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Actor, actingAs } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/EndSuggestionPass.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import * as SuggestionRecorded from "@inventory/catalog-domain/Import/events/SuggestionRecorded.event"
   *
   * const ana = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const open = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const asked = SuggestionRecorded.evolve(open, SuggestionRecorded.Event.make({ by: "ana", agent: O.none(), pass: 1 }))
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), pass: 1, opening: 0, outcome: "{}" })
   * const events = decide(command)(asked).pipe(actingAs(ana), Effect.runSync)
   *
   * events[0]?.pass // => 1
   * ```
   */
  (cmd: Command): (state: ImportState.State) => Decision
  /**
   * Data-first. Pass the state before the command.
   *
   * **Example** (A pass that is not the one running records nothing)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Actor, actingAs } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/EndSuggestionPass.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const ana = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const open = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), pass: 1, opening: 0, outcome: "{}" })
   * const events = decide(open, command).pipe(actingAs(ana), Effect.runSync)
   *
   * events.length // => 0
   * ```
   */
  (state: ImportState.State, cmd: Command): Decision
} = dual(
  2,
  Effect.fn("Import.EndSuggestionPass")(function* (
    before: ImportState.State,
    cmd: Command
  ): Effect.fn.Return<ReadonlyArray<SuggestionPassEnded.Event>, ImportNotFound | NotPermitted, CurrentActor> {
    const actor = yield* CurrentActor
    const s = yield* requireOwnedImport({ state: before, actor })
    if (!ImportState.guards.Open(s)) return []
    if (s.passAt === 0 || s.passAt !== cmd.pass || s.confirms !== cmd.opening) return []
    return [SuggestionPassEnded.Event.make({ pass: cmd.pass, by: actor.memberId, outcome: cmd.outcome })]
  })
)
