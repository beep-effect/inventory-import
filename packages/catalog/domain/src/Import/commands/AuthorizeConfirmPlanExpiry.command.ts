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
import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { ImportNotFound, NoImportThere, NotPermitted, requireOwnedImport } from "../Import.rejection.ts"
import * as ImportState from "../Import.state.ts"
import * as ConfirmPlanFenced from "../events/ConfirmPlanFenced.event.ts"
import { containsPlanBoundary, isUnrecordedPlanHistory, planToken } from "../values/ConfirmPlanHistory.value.ts"

/**
 * The only two affirmative answers the sweep accepts.
 *
 * @category models
 */
export const Outcome = S.TaggedUnion({ KeepAccepted: {}, FencedUnused: {} }).pipe(
  $I.annotate("ConfirmPlanExpiryOutcome", {
    description: "Keep a plan with an accepted reference, or remove the unused plan fenced by the import"
  })
)
export type Outcome = typeof Outcome.Type
export declare namespace Outcome {
  export type Encoded = { readonly _tag: "KeepAccepted" } | { readonly _tag: "FencedUnused" }
}

/**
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
  $I.named("AuthorizeConfirmPlanExpiry", {
    description: "Authorize deletion only if this import never accepted the plan"
  })
) {}

export declare namespace Command {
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
  (command: Command): (state: ImportState.State) => Decision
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
  (events: ReadonlyArray<unknown>): (state: ImportState.State) => { readonly outcome: Outcome }
  (state: ImportState.State, events: ReadonlyArray<unknown>): { readonly outcome: Outcome }
} = dual(2, (_state: ImportState.State, events: ReadonlyArray<unknown>) => ({
  outcome: A.some(events, S.is(ConfirmPlanFenced.Event))
    ? Outcome.cases.FencedUnused.make({})
    : Outcome.cases.KeepAccepted.make({})
}))
