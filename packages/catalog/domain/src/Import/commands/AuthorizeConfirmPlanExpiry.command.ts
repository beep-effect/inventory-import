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
 * Keep a plan with an accepted reference, or remove the unused plan fenced by the import
 *
 * **Details**
 *
 * The only two affirmative answers the sweep accepts.
 *
 * @see {@link Outcome.Encoded} for the cases tagged `KeepAccepted` and `FencedUnused`
 * @category models
 */
export const Outcome = S.TaggedUnion({ KeepAccepted: {}, FencedUnused: {} }).pipe(
  $I.annotate("ConfirmPlanExpiryOutcome", {
    description: "Keep a plan with an accepted reference, or remove the unused plan fenced by the import"
  })
)
export type Outcome = typeof Outcome.Type
export declare namespace Outcome {
  /**
   * The `Outcome` shape as it is encoded.
   *
   * @see {@link Outcome} for the schema that checks the cases tagged `KeepAccepted` and `FencedUnused`
   * @category models
   */
  export type Encoded = { readonly _tag: "KeepAccepted" } | { readonly _tag: "FencedUnused" }
}

/**
 * Authorize deletion only if this import never accepted the plan
 *
 * **Details**
 *
 * The command returns an {@link Outcome} that says whether it fenced the unused confirm id or kept a referenced plan.
 *
 * @see {@link Command.Encoded} for fields such as `_tag` and `importId`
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
  /**
   * The `Command` shape as it is encoded.
   *
   * @see {@link Command} for the schema that checks fields such as `_tag` and `importId`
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
 * @category programs
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Fence a plan the import never accepted)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/AuthorizeConfirmPlanExpiry.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), plan: "unused" })
   * const after = decide(command)(before).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.plan // => "unused"
   * ```
   */
  (command: Command): (state: ImportState.State) => Decision
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Fence a plan the import never accepted)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/AuthorizeConfirmPlanExpiry.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), plan: "unused" })
   * const after = decide(before, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.plan // => "unused"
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
   * **Example** (Tell the caller when an unused plan was fenced)
   *
   * ```ts
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import { reply } from "@inventory/catalog-domain/Import/commands/AuthorizeConfirmPlanExpiry.command"
   * import { Event } from "@inventory/catalog-domain/Import/events/ConfirmPlanFenced.event"
   *
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const events = [Event.make({ plan: "unused" })]
   * const after = reply(events)(before)
   *
   * after.outcome._tag // => "FencedUnused"
   * ```
   */
  (events: ReadonlyArray<unknown>): (state: ImportState.State) => { readonly outcome: Outcome }
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Tell the caller when an unused plan was fenced)
   *
   * ```ts
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import { reply } from "@inventory/catalog-domain/Import/commands/AuthorizeConfirmPlanExpiry.command"
   * import { Event } from "@inventory/catalog-domain/Import/events/ConfirmPlanFenced.event"
   *
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const events = [Event.make({ plan: "unused" })]
   * const after = reply(before, events)
   *
   * after.outcome._tag // => "FencedUnused"
   * ```
   */
  (state: ImportState.State, events: ReadonlyArray<unknown>): { readonly outcome: Outcome }
} = dual(2, (_state: ImportState.State, events: ReadonlyArray<unknown>) => ({
  outcome: A.some(events, ConfirmPlanFenced.Event.is)
    ? Outcome.cases.FencedUnused.make({})
    : Outcome.cases.KeepAccepted.make({})
}))
