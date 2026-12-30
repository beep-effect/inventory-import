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
import { $I } from "../../internal/identity.ts"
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
 * `takeBack` is the change the take-back was recorded at; the rest is what its walk did ({@link TakeBackWalk}). Only the
 * saga that walks the items sends it, as its last step, and only the server's Api serves it. Named as
 * `MarkItemsWritten` is: the confirm's items marked written, the take-back's items marked taken back.
 *
 * @see {@link Command.Encoded} for fields such as `_tag` and `importId`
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
  $I.named("MarkItemsTakenBack", {
    description: "Record what the walk of a take-back's items removed, put back and kept"
  })
) {}

export declare namespace Command {
  /**
   * The `Command` shape as it is encoded.
   *
   * @see {@link Command} for the schema that checks fields such as `_tag` and `importId`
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
 * rows, with those earlier take-backs kept, which no walk of this import can.
 *
 * @category programs
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Record an unfinished take-back walk)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/MarkItemsTakenBack.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, changes: 5, tookBackAt: 5, columns: "{}" })
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), takeBack: 5, removed: 2, restored: 0, kept: 0, keptReplaced: 0, keptRows: [] })
   * const after = decide(command)(before).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.takeBack // => 5
   * ```
   */
  (cmd: Command): (state: ImportState.State) => Decision
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Record an unfinished take-back walk)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/MarkItemsTakenBack.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, changes: 5, tookBackAt: 5, columns: "{}" })
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), takeBack: 5, removed: 2, restored: 0, kept: 0, keptReplaced: 0, keptRows: [] })
   * const after = decide(before, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.takeBack // => 5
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
    if (s.keptEarlier + cmd.kept > s.rows) return []
    return [
      ItemsTakenBack.Event.make({
        takeBack: cmd.takeBack,
        removed: cmd.removed,
        restored: cmd.restored,
        kept: cmd.kept,
        keptReplaced: cmd.keptReplaced,
        keptRows: cmd.keptRows,
        undoneRows: cmd.undoneRows,
        by: actor.memberId
      })
    ]
  })
)
