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
 * Report completion for the plan staged under the confirm's command id.
 *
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
  export interface Encoded extends ItemWriteTotals.Encoded {
    readonly _tag: "MarkItemsWritten"
    readonly importId: ImportKey.Encoded
    readonly plan: string
  }
}

type Decision = Effect.Effect<ReadonlyArray<ItemsWritten.Event>, ImportNotFound | NotPermitted, CurrentActor>

/**
 * A repeated or superseded completion records nothing.
 *
 * @category combinators
 */
export const decide: {
  (cmd: Command): (state: ImportState.State) => Decision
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
    const plannedCreates = ImportState.guards.Imported(s) ? s.created : s.pendingCreates
    const plannedUpdates = ImportState.guards.Imported(s) ? s.updated : s.pendingUpdates
    if (cmd.created > plannedCreates || cmd.updated > plannedUpdates) return []
    if (plannedCreates - cmd.created > s.inForce || plannedUpdates - cmd.updated > s.replaced) return []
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
