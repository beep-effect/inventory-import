/**
 * One command of the import, and what the import decides of it; it returns no rejection of its own.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"

import type { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { commandText } from "../../CommandText.rules.ts"
import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { Step } from "../../values/Step.value.ts"
import type { OpenImportRefusal } from "../Import.rejection.ts"
import { ImportNotFound, NotOpen, NotPermitted, openImport } from "../Import.rejection.ts"
import type * as ImportState from "../Import.state.ts"
import * as ActWithdrawn from "../events/ActWithdrawn.event.ts"
import { isWithdrawn } from "../values/WithdrawnActs.value.ts"

/**
 * Withdraw a choice whose answer never came, so that no late copy of it is recorded
 *
 * **When to use**
 *
 * For an Undo of a choice that was sent and not answered: once this is accepted, the choice was either recorded before
 * it or never will be.
 *
 * **Details**
 *
 * `step` is the choice's own, on a `MatchColumn` or a `DecideRow`. It is read as a UUID, which every screen makes its
 * steps from, so a crafted step cannot be written into the import as another member's.
 *
 * **Gotchas**
 *
 * It takes nothing back: a choice recorded before it stays, and is undone by its own command.
 *
 * @see {@link Command.Encoded} for fields such as `_tag` and `importId`
 * @category models
 */
export class Command extends Domain.Command(
  "WithdrawAct",
  {
    middleware: [Session],
    input: { importId: ImportKey, step: Step.pipe(commandText(Uuid)) },
    events: [ActWithdrawn.Event],
    rejects: [NotPermitted, ImportNotFound, NotOpen]
  },
  $I.named("WithdrawAct", {
    description: "Withdraw a choice whose answer never came, so that no late copy of it is recorded"
  })
) {
  static readonly is = S.is(this)
}

export declare namespace Command {
  /**
   * The `Command` shape as it is encoded.
   *
   * @see {@link Command} for the schema that checks fields such as `_tag` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "WithdrawAct"
    readonly importId: ImportKey.Encoded
    readonly step: Step.Encoded
  }
}

/**
 * Events returned by `WithdrawAct`.
 *
 * @category models
 */
export type Decided = ReadonlyArray<ActWithdrawn.Event>

/**
 * Withdraws the sender's own step on an open import as one `ActWithdrawn`.
 *
 * **Details**
 *
 * It refuses `NotPermitted` for a viewer, `ImportNotFound` for an import never staged or another organization's, and
 * `NotOpen` for an import that is not open. A step the sender withdrew already records nothing. Whether the choice was
 * recorded before is not asked: the withdrawal is the same either way, and the sender reads the choice's own outcome.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the command before supplying the state.
   *
   * **Example** (Withdraw a step of the sender)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Actor, actingAs } from "@inventory/catalog-domain/Actor/Actor.context"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/WithdrawAct.command"
   *
   * const ana = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const open = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const step = "5b2f8a40-6c1d-4e7a-8f33-1a9c0d2e4b61"
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), step })
   * const events = decide(command)(open).pipe(actingAs(ana), Effect.runSync)
   *
   * events[0]?.step // => "5b2f8a40-6c1d-4e7a-8f33-1a9c0d2e4b61"
   * events[0]?.by // => "ana"
   * ```
   */
  (cmd: Command): (self: ImportState.State) => Effect.Effect<Decided, OpenImportRefusal, CurrentActor>
  /**
   * Data-first. Pass the state before the command.
   *
   * **Example** (A step withdrawn already records nothing)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Actor, actingAs } from "@inventory/catalog-domain/Actor/Actor.context"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/WithdrawAct.command"
   * import * as ActWithdrawn from "@inventory/catalog-domain/Import/events/ActWithdrawn.event"
   *
   * const ana = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const open = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const step = "5b2f8a40-6c1d-4e7a-8f33-1a9c0d2e4b61"
   * const withdrawn = ActWithdrawn.evolve(open, ActWithdrawn.Event.make({ step, by: "ana", operator: "" }))
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), step })
   * const events = decide(withdrawn, command).pipe(actingAs(ana), Effect.runSync)
   *
   * events.length // => 0
   * ```
   */
  (self: ImportState.State, cmd: Command): Effect.Effect<Decided, OpenImportRefusal, CurrentActor>
} = dual(
  2,
  Effect.fn("Import.WithdrawAct")(function* (
    before: ImportState.State,
    cmd: Command
  ): Effect.fn.Return<Decided, OpenImportRefusal, CurrentActor> {
    const { actor, state: s } = yield* openImport(before)
    if (isWithdrawn({ withdrawn: s.withdrawn, act: { by: actor.memberId, step: cmd.step } })) return []
    return [ActWithdrawn.Event.make({ step: cmd.step, by: actor.memberId, operator: actor.operator })]
  })
)
