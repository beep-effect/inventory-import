/**
 * The server records that it finished writing the items for a confirmed plan.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { ImportNotFound, NotPermitted, requireOwnedImport } from "../Import.rejection.ts"
import * as ImportState from "../Import.state.ts"
import * as ItemsWritten from "../events/ItemsWritten.event.ts"
import { ItemWriteTotals } from "../values/ItemWriteTotals.value.ts"

/**
 * Record completion of the item writes for the import's confirmed plan
 *
 * **Details**
 *
 * Report completion for the plan staged under the confirm's command id.
 *
 * @see {@link Command.Encoded} for fields such as `_tag` and `importId`
 * @category models
 */
export class Command extends Domain.Command(
  "MarkItemsWritten",
  {
    middleware: [Session],
    input: {
      importId: ImportKey,
      plan: S.String.annotateKey({ description: "The command id under which the confirm plan was staged" }),
      ...ItemWriteTotals.fields
    },
    events: [ItemsWritten.Event],
    rejects: [NotPermitted, ImportNotFound]
  },
  $I.named("MarkItemsWritten", { description: "Record completion of the item writes for the import's confirmed plan" })
) {}

export declare namespace Command {
  /**
   * The `Command` shape as it is encoded.
   *
   * @see {@link Command} for the schema that checks fields such as `_tag` and `importId`
   * @category models
   */
  export interface Encoded extends ItemWriteTotals.Encoded {
    readonly _tag: "MarkItemsWritten"
    readonly importId: ImportKey.Encoded
    readonly plan: string
  }
}

type Decision = Effect.Effect<ReadonlyArray<ItemsWritten.Event>, ImportNotFound | NotPermitted, CurrentActor>

/**
 * Whether the items a completion says were written fit the confirmed plan: no more created or updated than it planned,
 * and what it planned but did not write no more than is in force or replaced.
 */
const fitsThePlan = (act: { readonly s: ImportState.Imported | ImportState.Open; readonly cmd: Command }): boolean => {
  const { s, cmd } = act
  const plannedCreates = ImportState.guards.Imported(s) ? s.created : s.pendingCreates
  const plannedUpdates = ImportState.guards.Imported(s) ? s.updated : s.pendingUpdates
  if (cmd.created > plannedCreates || cmd.updated > plannedUpdates) return false
  if (plannedCreates - cmd.created > s.inForce || plannedUpdates - cmd.updated > s.replaced) return false
  return true
}

/**
 * A repeated or superseded completion records nothing.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Record completion for the accepted plan)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/MarkItemsWritten.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const open = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const before = ImportConfirmed.evolve(open, ImportConfirmed.Event.make({
   *   change: 4, plan: "plan-1", created: 2, updated: 0, already: 0, notImported: 0, by: "ana"
   * }))
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), plan: "plan-1", created: 2, updated: 0, skipped: [] })
   * const after = decide(command)(before).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.plan // => "plan-1"
   * ```
   */
  (cmd: Command): (state: ImportState.State) => Decision
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Record completion for the accepted plan)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/MarkItemsWritten.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const open = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const before = ImportConfirmed.evolve(open, ImportConfirmed.Event.make({
   *   change: 4, plan: "plan-1", created: 2, updated: 0, already: 0, notImported: 0, by: "ana"
   * }))
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), plan: "plan-1", created: 2, updated: 0, skipped: [] })
   * const after = decide(before, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.plan // => "plan-1"
   * ```
   */
  (state: ImportState.State, cmd: Command): Decision
} = dual(
  2,
  Effect.fn("Import.MarkItemsWritten")(function* (
    before: ImportState.State,
    cmd: Command
  ): Effect.fn.Return<ReadonlyArray<ItemsWritten.Event>, ImportNotFound | NotPermitted, CurrentActor> {
    const actor = yield* CurrentActor
    const s = yield* requireOwnedImport({ state: before, actor })
    if (!ImportState.guards.Imported(s) && !ImportState.guards.Open(s)) return []
    if (O.isNone(s.confirmedPlan) || s.confirmedPlan.value !== cmd.plan) return []
    if (s.writtenAt === s.confirmedAt) return []
    if (!fitsThePlan({ s, cmd })) return []
    return [
      ItemsWritten.Event.make({
        plan: cmd.plan,
        created: cmd.created,
        updated: cmd.updated,
        skipped: cmd.skipped
      })
    ]
  })
)
