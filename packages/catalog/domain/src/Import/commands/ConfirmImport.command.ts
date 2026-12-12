/**
 * One command of the import: the rejections only it returns, and what the import decides of it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as Domain from "@alchemy.run/domain"

import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { $I } from "../../internal/identity.ts"
import { operatorOf } from "../../internal/operatorOf.ts"
import { Change } from "../../values/Change.value.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import type { OpenImportRefusal } from "../Import.rejection.ts"
import {
  ImportNotFound,
  NotOpen,
  NotPermitted,
  ReviewMovedOn,
  StillBeingTakenBack,
  openSeenImport
} from "../Import.rejection.ts"
import type * as ImportState from "../Import.state.ts"
import * as ImportConfirmed from "../events/ImportConfirmed.event.ts"
import { containsPlanBoundary, planToken } from "../values/ConfirmPlanHistory.value.ts"
import { Digest } from "../values/Digest.value.ts"

/**
 * The confirm's plan was built before the import's last change
 *
 * **Details**
 *
 * `last` is the import's last change: the handler builds the plan again from rows written up to it.
 *
 * @category errors
 */
export class PlanBehind extends Domain.Rejection(
  "PlanBehind",
  { last: Change },
  $I.named("PlanBehind", { description: "The confirm's plan was built before the import's last change" })
) {
  static readonly is = S.is(this)
}

/**
 * The confirm would do something else than its button said
 *
 * **Details**
 *
 * The plan's digest is not the screen's: the stored items changed, with no change of this import between.
 *
 * @category errors
 */
export class NotWhatWasShown extends Domain.Rejection(
  "NotWhatWasShown",
  {},
  $I.named("NotWhatWasShown", { description: "The confirm would do something else than its button said" })
) {}

/**
 * The confirm's outcomes do not add up to the rows in the file
 *
 * **Details**
 *
 * A confirm also gets it when what it would create, with what is in force already, is more than the file has rows.
 *
 * @category errors
 */
export class CountsDoNotAddUp extends Domain.Rejection(
  "CountsDoNotAddUp",
  {},
  $I.named("CountsDoNotAddUp", { description: "The confirm's outcomes do not add up to the rows in the file" })
) {}

/**
 * The confirm plan expired. Confirm again with a fresh plan.
 *
 * **Details**
 *
 * An unused plan's old command id is fenced. A fresh press stages under a new id.
 *
 * @category errors
 */
export class ConfirmPlanExpired extends Domain.Rejection(
  "ConfirmPlanExpired",
  {},
  $I.named("ConfirmPlanExpired", { description: "The confirm plan expired. Confirm again with a fresh plan." })
) {}

/**
 * Confirm the import, naming the last change the screen received and what its button said
 *
 * **Details**
 *
 * `seen`: the screen has received every change up to this number, its own acts' included. `planAt`: the handler
 * built the plan from rows written up to this number. `shown` and `plan`: what every row becomes, as one digest, as
 * the screen had it and as the plan has it. `planId` names the staged plan. `created`, `updated`, `already` and `notImported` are the four outcomes,
 * and add up to the rows in the file.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "ConfirmImport",
  {
    middleware: [Session],
    input: {
      planId: S.String.annotateKey({ description: "The command id under which the confirm plan was staged" }),
      importId: ImportKey,
      seen: Change,
      planAt: Change,
      shown: Digest,
      plan: Digest,
      created: S.Natural,
      updated: S.Natural,
      already: S.Natural,
      notImported: S.Natural
    },
    events: [ImportConfirmed.Event],
    rejects: [
      NotPermitted,
      ImportNotFound,
      NotOpen,
      ReviewMovedOn,
      StillBeingTakenBack,
      PlanBehind,
      NotWhatWasShown,
      CountsDoNotAddUp,
      ConfirmPlanExpired
    ]
  },
  $I.named("ConfirmImport", {
    description: "Confirm the import, naming the last change the screen received and what its button said"
  })
) {}

/**
 * Events returned by `ConfirmImport`.
 *
 * @category models
 */
export type Decided = ReadonlyArray<ImportConfirmed.Event>

/**
 * Refusals returned by `ConfirmImport`.
 *
 * @category errors
 */
export type Refusal =
  | OpenImportRefusal
  | ConfirmPlanExpired
  | CountsDoNotAddUp
  | NotWhatWasShown
  | PlanBehind
  | ReviewMovedOn
  | StillBeingTakenBack

/**
 * The confirm's counts against the open import: its outcomes add up to the file's rows, and what it creates puts no
 * more items in force than the file has rows. Refuses `CountsDoNotAddUp` when either does not hold.
 */
const countsHold = Effect.fnUntraced(function* (act: {
  readonly s: ImportState.Open
  readonly cmd: Command
}): Effect.fn.Return<void, CountsDoNotAddUp> {
  const { s, cmd } = act
  if (cmd.created + cmd.updated + cmd.already + cmd.notImported !== s.rows) {
    return yield* CountsDoNotAddUp.make({})
  }
  // No more is ever in force than the file has rows.
  if (s.inForce + cmd.created > s.rows) return yield* CountsDoNotAddUp.make({})
})

/**
 * Confirms an open import whose sender has received every change and whose plan is the one shown, recording one
 * `ImportConfirmed` at the next change number.
 *
 * **Details**
 *
 * The checks run in this order, and the first that fails is the rejection: `NotPermitted` for a viewer; `ImportNotFound`
 * for an import never staged or another organization's; `NotOpen` for an import that is not open;
 * `ReviewMovedOn` when `seen` is not the last change; `StillBeingTakenBack` while the items of its last take-back are
 * not all back; `ConfirmPlanExpired` when its plan was fenced as expired; `PlanBehind` when `planAt` is not; `NotWhatWasShown` when `plan` is not `shown`; `CountsDoNotAddUp` when the
 * outcomes do not add up to the rows, or when what it creates would put more items in force than the file has rows.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Confirm the two rows the review showed)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), planId: "plan-1", seen: 0, planAt: 0, shown: "same", plan: "same", created: 2, updated: 0, already: 0, notImported: 0 })
   * const after = decide(command)(before).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.created // => 2
   * after[0]?.change // => 1
   * ```
   */
  (cmd: Command): (self: ImportState.State) => Effect.Effect<Decided, Refusal, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Confirm the two rows the review showed)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), planId: "plan-1", seen: 0, planAt: 0, shown: "same", plan: "same", created: 2, updated: 0, already: 0, notImported: 0 })
   * const after = decide(before, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.created // => 2
   * after[0]?.change // => 1
   * ```
   */
  (self: ImportState.State, cmd: Command): Effect.Effect<Decided, Refusal, CurrentActor>
} = dual(
  2,
  Effect.fn("Import.ConfirmImport")(function* (
    before: ImportState.State,
    cmd: Command
  ): Effect.fn.Return<Decided, Refusal, CurrentActor> {
    const { actor, state: s } = yield* openSeenImport(before, cmd)
    // The items of the last take-back are not all back yet.
    if (s.tookBackAt !== s.walkedAt) return yield* StillBeingTakenBack.make({})
    if (!containsPlanBoundary(cmd.planId) && Str.includes(planToken(cmd.planId))(s.planHistory.fenced)) {
      return yield* ConfirmPlanExpired.make({})
    }
    if (cmd.planAt !== s.changes) return yield* PlanBehind.make({ last: s.changes })
    if (cmd.plan !== cmd.shown) return yield* NotWhatWasShown.make({})
    yield* countsHold({ s, cmd })
    return [
      ImportConfirmed.Event.make({
        change: s.changes + 1,
        plan: cmd.planId,
        created: cmd.created,
        updated: cmd.updated,
        already: cmd.already,
        notImported: cmd.notImported,
        by: actor.memberId,
        ...operatorOf(actor)
      })
    ]
  })
)
