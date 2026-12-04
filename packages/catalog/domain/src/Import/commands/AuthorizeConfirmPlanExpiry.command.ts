/**
 * Authorize a sweep against the import's committed history on its serialized command path.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as Domain from "@alchemy.run/domain"

import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { ConfirmKey } from "../../Item/ItemText.schema.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { ImportNotFound, NoImportThere, NotPermitted, requireOwnedImport } from "../Import.rejection.ts"
import * as ImportState from "../Import.state.ts"
import * as ConfirmPlanFenced from "../events/ConfirmPlanFenced.event.ts"
import { containsPlanBoundary, isUnrecordedPlanHistory, planToken } from "../values/ConfirmPlanHistory.value.ts"

/**
 * Keep a plan with an accepted reference, or remove the unused plan fenced by the import
 *
 * **Details**
 *
 * The only two affirmative answers the sweep accepts.
 *
 * @category models
 */
export const Outcome = S.TaggedUnion({ KeepAccepted: {}, FencedUnused: {} }).annotate({
  description: "Keep a plan with an accepted reference, or remove the unused plan fenced by the import"
})
export type Outcome = typeof Outcome.Type
export declare namespace Outcome {
  /**
   * The `Outcome` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = { readonly _tag: "KeepAccepted" } | { readonly _tag: "FencedUnused" }
}

/**
 * Authorize deletion only if this import never accepted the plan
 *
 * **Details**
 *
 * Internal command to fence an unused confirm id or keep a referenced plan.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "AuthorizeConfirmPlanExpiry",
  {
    middleware: [Session],
    input: { importId: ImportKey, plan: ConfirmKey },
    events: [ConfirmPlanFenced.Event],
    rejects: [ImportNotFound, NotPermitted],
    reply: { outcome: Outcome }
  },
  { description: "Authorize deletion only if this import never accepted the plan" }
) {}

export declare namespace Command {
  /**
   * The `Command` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "AuthorizeConfirmPlanExpiry"
    readonly importId: ImportKey.Encoded
    readonly plan: string
  }
}

type Decision = Effect.Effect<ReadonlyArray<ConfirmPlanFenced.Event>, ImportNotFound | NotPermitted, CurrentActor>

/**
 * Check the committed state in the same serialized path as ConfirmImport.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { decide } from "@inventory/catalog-domain/Import/commands/AuthorizeConfirmPlanExpiry.command"
   *
   * const apply = (state: Parameters<typeof decide>[0], command: Parameters<typeof decide>[1]) => decide(command)(state)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (command: Command): (state: ImportState.State) => Decision
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { decide } from "@inventory/catalog-domain/Import/commands/AuthorizeConfirmPlanExpiry.command"
   *
   * const apply = (state: Parameters<typeof decide>[0], command: Parameters<typeof decide>[1]) => decide(state, command)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (state: ImportState.State, command: Command): Decision
} = dual(
  2,
  Effect.fn("Import.AuthorizeConfirmPlanExpiry")(function* (
    state: ImportState.State,
    { plan }: Command
  ): Effect.fn.Return<ReadonlyArray<ConfirmPlanFenced.Event>, ImportNotFound | NotPermitted, CurrentActor> {
    const actor = yield* CurrentActor
    const owned = yield* requireOwnedImport({ state, actor })
    const { accepted } = owned.planHistory
    if (isUnrecordedPlanHistory(accepted) || containsPlanBoundary(plan)) {
      return yield* ImportNotFound.make({ reason: NoImportThere })
    }
    if (Str.isNonEmpty(accepted) && Str.includes(planToken(plan))(accepted)) return []
    return [ConfirmPlanFenced.Event.make({ plan })]
  })
)

/**
 * A new or replayed fence authorization has a fence event in its receipt.
 *
 * @category getters
 */
export const reply: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { reply } from "@inventory/catalog-domain/Import/commands/AuthorizeConfirmPlanExpiry.command"
   *
   * const apply = (state: Parameters<typeof reply>[0], events: Parameters<typeof reply>[1]) => reply(events)(state)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (events: ReadonlyArray<unknown>): (state: ImportState.State) => { readonly outcome: Outcome }
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { reply } from "@inventory/catalog-domain/Import/commands/AuthorizeConfirmPlanExpiry.command"
   *
   * const apply = (state: Parameters<typeof reply>[0], events: Parameters<typeof reply>[1]) => reply(state, events)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (state: ImportState.State, events: ReadonlyArray<unknown>): { readonly outcome: Outcome }
} = dual(2, (_state: ImportState.State, events: ReadonlyArray<unknown>) => ({
  outcome: A.some(events, S.is(ConfirmPlanFenced.Event))
    ? Outcome.cases.FencedUnused.make({})
    : Outcome.cases.KeepAccepted.make({})
}))
