/**
 * The server records what the walk of a take-back's items did.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"

import * as Domain from "@alchemy.run/domain"

import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { Change } from "../../values/Change.value.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { ImportNotFound, NotPermitted, requireOwnedImport } from "../Import.rejection.ts"
import * as ImportState from "../Import.state.ts"
import * as ItemsTakenBack from "../events/ItemsTakenBack.event.ts"
import { TakeBackWalk } from "../values/TakeBackWalk.value.ts"

/**
 * Record what the walk of a take-back's items removed, put back and kept
 *
 * **Details**
 *
 * `takeBack` is the change the take-back was recorded at; the rest is what its walk did (`TakeBackWalk`). Only the
 * saga that walks the items sends it, as its last step, and only the server's Api serves it. Named as
 * `MarkItemsWritten` is: the confirm's items marked written, the take-back's items marked taken back.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "MarkItemsTakenBack",
  {
    middleware: [Session],
    input: {
      importId: ImportKey,
      takeBack: Change.annotateKey({ description: "The change of the take-back whose items were walked" }),
      ...TakeBackWalk.fields
    },
    events: [ItemsTakenBack.Event],
    rejects: [NotPermitted, ImportNotFound]
  },
  { description: "Record what the walk of a take-back's items removed, put back and kept" }
) {}

export declare namespace Command {
  /**
   * The `Command` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded extends TakeBackWalk.Encoded {
    readonly _tag: "MarkItemsTakenBack"
    readonly importId: ImportKey.Encoded
    readonly takeBack: Change.Encoded
  }
}

type Decision = Effect.Effect<ReadonlyArray<ItemsTakenBack.Event>, ImportNotFound | NotPermitted, CurrentActor>

/**
 * Records one `ItemsTakenBack` for the import's last take-back, once; anything else records nothing.
 *
 * **Details**
 *
 * The checks run in this order: `NotPermitted` for a viewer, `ImportNotFound` for an import never staged or another
 * organization's. Then it records nothing for a removed import; for a take-back that is not the import's last (one
 * it never had, or one a later take-back superseded), so the record of that later one is not overwritten; for a
 * repeat, once the last take-back's walk is recorded; and for a walk that says it kept more items than the file has
 * rows, which no walk of this import can.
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
   * import { decide } from "@inventory/catalog-domain/Import/commands/MarkItemsTakenBack.command"
   *
   * const apply = (state: Parameters<typeof decide>[0], cmd: Parameters<typeof decide>[1]) => decide(cmd)(state)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (cmd: Command): (state: ImportState.State) => Decision
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { decide } from "@inventory/catalog-domain/Import/commands/MarkItemsTakenBack.command"
   *
   * const apply = (state: Parameters<typeof decide>[0], cmd: Parameters<typeof decide>[1]) => decide(state, cmd)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (state: ImportState.State, cmd: Command): Decision
} = dual(
  2,
  Effect.fn("Import.MarkItemsTakenBack")(function* (
    before: ImportState.State,
    cmd: Command
  ): Effect.fn.Return<ReadonlyArray<ItemsTakenBack.Event>, ImportNotFound | NotPermitted, CurrentActor> {
    const actor = yield* CurrentActor
    const s = yield* requireOwnedImport({ state: before, actor })
    if (ImportState.guards.Removed(s)) return []
    if (cmd.takeBack !== s.tookBackAt) return []
    if (s.walkedAt === s.tookBackAt) return []
    if (cmd.kept > s.rows) return []
    return [
      ItemsTakenBack.Event.make({
        takeBack: cmd.takeBack,
        removed: cmd.removed,
        restored: cmd.restored,
        kept: cmd.kept,
        keptReplaced: cmd.keptReplaced,
        keptRows: cmd.keptRows,
        by: actor.memberId
      })
    ]
  })
)
