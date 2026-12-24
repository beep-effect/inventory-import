/**
 * One command of an import, and what the import decides of it. Nobody presses it: a pass's deadline sends it.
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
import * as ImportState from "../Import.state.ts"
import * as SuggestionPassEnded from "../events/SuggestionPassEnded.event.ts"

/**
 * End a suggestion pass that never reported back, at its deadline
 *
 * **Details**
 *
 * It is scheduled when a press of Suggest fixes is recorded and sent when the pass's deadline comes, as the member
 * who pressed. It never rejects, as a scheduled command must not: for a pass that already ended, another pass, an
 * import that is no longer open, another organization's member or a viewer it records nothing.
 *
 * @see {@link Command.Encoded} for fields such as `_tag` and `importId`
 * @category models
 */
export class Command extends Domain.Command(
  "ExpireSuggestionPass",
  {
    middleware: [Session],
    input: {
      importId: ImportKey,
      pass: S.Int.annotateKey({ description: "The number of the suggestion whose pass the deadline is for" }),
      outcome: S.String.annotateKey({
        description: "What is said of a pass that never reported, as the text `PassOutcome` reads"
      })
    },
    events: [SuggestionPassEnded.Event],
    rejects: []
  },
  $I.named("ExpireSuggestionPass", {
    description: "End a suggestion pass that never reported back, at its deadline"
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
    readonly _tag: "ExpireSuggestionPass"
    readonly importId: ImportKey.Encoded
    readonly pass: number
    readonly outcome: string
  }
}

type Decision = Effect.Effect<ReadonlyArray<SuggestionPassEnded.Event>, never, CurrentActor>

/**
 * Ends the pass the import still waits for with one `SuggestionPassEnded`; anything else records nothing.
 *
 * **Details**
 *
 * A pass that reported before its deadline cleared the import's wait itself, so the deadline finds no pass of its
 * number running and leaves the import as it is. Nothing is refused: nobody waits for a deadline's answer.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the command before supplying the state.
   *
   * **Example** (End a pass that never reported)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Actor, actingAs } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/ExpireSuggestionPass.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import * as SuggestionRecorded from "@inventory/catalog-domain/Import/events/SuggestionRecorded.event"
   *
   * const ana = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const open = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const asked = SuggestionRecorded.evolve(open, SuggestionRecorded.Event.make({ by: "ana", agent: O.none(), pass: 1 }))
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), pass: 1, outcome: "{}" })
   * const events = decide(command)(asked).pipe(actingAs(ana), Effect.runSync)
   *
   * events[0]?.pass // => 1
   * ```
   */
  (cmd: Command): (state: ImportState.State) => Decision
  /**
   * Data-first. Pass the state before the command.
   *
   * **Example** (A pass that already ended is left as it ended)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Actor, actingAs } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/ExpireSuggestionPass.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const ana = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const open = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), pass: 1, outcome: "{}" })
   * const events = decide(open, command).pipe(actingAs(ana), Effect.runSync)
   *
   * events.length // => 0
   * ```
   */
  (state: ImportState.State, cmd: Command): Decision
} = dual(
  2,
  Effect.fn("Import.ExpireSuggestionPass")(function* (
    before: ImportState.State,
    cmd: Command
  ): Effect.fn.Return<ReadonlyArray<SuggestionPassEnded.Event>, never, CurrentActor> {
    const actor = yield* CurrentActor
    if (!ImportState.guards.Open(before)) return []
    if (actor.organizationId !== before.organizationId || actor.role === "viewer") return []
    if (before.passAt === 0 || before.passAt !== cmd.pass) return []
    return [SuggestionPassEnded.Event.make({ pass: cmd.pass, by: actor.memberId, outcome: cmd.outcome })]
  })
)
