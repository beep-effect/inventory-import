/**
 * One command of the import: the rejections only it returns, and what the import decides of it.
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
import {
  ImportNotFound,
  NotPermitted,
  ReviewMovedOn,
  StillBeingTakenBack,
  requireOwnedImport
} from "../Import.rejection.ts"
import * as ImportState from "../Import.state.ts"
import * as ImportReopened from "../events/ImportReopened.event.ts"
import { ItemsStillBeingWritten } from "./TakeBackImport.command.ts"

/**
 * The import is still open
 *
 * **Details**
 *
 * Only a confirmed or taken-back import is opened again.
 *
 * **Gotchas**
 *
 * An import that was never staged, or was removed, gets it too, though it is not open.
 *
 * @category errors
 */
export class NotClosed extends Domain.Rejection("NotClosed", {}, { description: "The import is still open" }) {}

/**
 * Open a confirmed or taken-back import again, naming its last change
 *
 * **Details**
 *
 * `seen` is the last change the sender's screen received. The import opens again to fix rows its confirm did not
 * import; what is in force and what stands carry over.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "ReopenImport",
  {
    middleware: [Session],
    input: { importId: ImportKey, seen: Change },
    events: [ImportReopened.Event],
    rejects: [NotPermitted, ImportNotFound, NotClosed, StillBeingTakenBack, ReviewMovedOn, ItemsStillBeingWritten]
  },
  { description: "Open a confirmed or taken-back import again, naming its last change" }
) {}

/**
 * Opens a confirmed or taken-back import again, recording one `ImportReopened` at the next change number.
 *
 * **Details**
 *
 * The checks run in this order, and the first that fails is the rejection: `NotPermitted` for a viewer; `ImportNotFound`
 * for an import never staged or another organization's; `NotClosed` for an import neither
 * confirmed nor taken back; `StillBeingTakenBack` while the items of its last take-back are not all back;
 * `ReviewMovedOn` when `seen` is not the last change; `ItemsStillBeingWritten` while the last confirm is writing its items.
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
   * import { decide } from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
   *
   * const apply = (self: Parameters<typeof decide>[0], cmd: Parameters<typeof decide>[1]) => decide(cmd)(self)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (
    cmd: Command
  ): (
    self: ImportState.State
  ) => Effect.Effect<
    ReadonlyArray<ImportReopened.Event>,
    ImportNotFound | ItemsStillBeingWritten | NotClosed | NotPermitted | ReviewMovedOn | StillBeingTakenBack,
    CurrentActor
  >
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { decide } from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
   *
   * const apply = (self: Parameters<typeof decide>[0], cmd: Parameters<typeof decide>[1]) => decide(self, cmd)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (
    self: ImportState.State,
    cmd: Command
  ): Effect.Effect<
    ReadonlyArray<ImportReopened.Event>,
    ImportNotFound | ItemsStillBeingWritten | NotClosed | NotPermitted | ReviewMovedOn | StillBeingTakenBack,
    CurrentActor
  >
} = dual(
  2,
  Effect.fn("Import.ReopenImport")(function* (
    before: ImportState.State,
    cmd: Command
  ): Effect.fn.Return<
    ReadonlyArray<ImportReopened.Event>,
    ImportNotFound | ItemsStillBeingWritten | NotClosed | NotPermitted | ReviewMovedOn | StillBeingTakenBack,
    CurrentActor
  > {
    const actor = yield* CurrentActor
    const s = yield* requireOwnedImport({ state: before, actor })
    if (!ImportState.guards.Imported(s) && !ImportState.guards.TakenBack(s)) return yield* NotClosed.make({})
    // The items of the last take-back are not all back yet.
    if (s.tookBackAt !== s.walkedAt) return yield* StillBeingTakenBack.make({})
    if (cmd.seen !== s.changes) return yield* ReviewMovedOn.make({ last: s.changes })
    if (ImportState.guards.Imported(s) && s.writtenAt !== s.confirmedAt) return yield* ItemsStillBeingWritten.make({})
    return [ImportReopened.Event.make({ change: s.changes + 1, by: actor.memberId })]
  })
)
