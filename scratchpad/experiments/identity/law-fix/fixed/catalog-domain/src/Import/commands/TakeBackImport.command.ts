/**
 * One command of the import: the rejections only it returns, and what the import decides of it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { ImportNotFound, NotPermitted, ReviewMovedOn, requireOwnedImport } from "../Import.rejection.ts"
import * as ImportState from "../Import.state.ts"
import * as ImportTakenBack from "../events/ImportTakenBack.event.ts"

/**
 * **Details**
 *
 * There is nothing to take back. An import that is neither confirmed nor open gets it, and so does one with no
 * confirm standing.
 *
 * @category rejections
 * @since 0.0.0
 */
export class NotImported extends Domain.Rejection(
  "NotImported",
  {},
  $I.named("NotImported", { description: "No confirm of this import stands" })
) {}

/**
 * The last standing confirm has yet to finish writing its items.
 *
 * @category rejections
 * @since 0.0.0
 */
export class ItemsStillBeingWritten extends Domain.Rejection(
  "ItemsStillBeingWritten",
  {},
  $I.named("ItemsStillBeingWritten", { description: "The import is still writing the items from its last confirm" })
) {}

/**
 * **Details**
 *
 * A take-back also gets it when it says it keeps more replacements than its confirms made.
 *
 * @category rejections
 * @since 0.0.0
 */
export class MoreKeptThanInForce extends Domain.Rejection(
  "MoreKeptThanInForce",
  {},
  $I.named("MoreKeptThanInForce", { description: "A take-back keeps more items than the import has in force" })
) {}

/**
 * **Details**
 *
 * `kept` is how many of the items its confirms created are kept, because someone changed them; `keptReplaced` is
 * the same count of the replacements they made. `seen` is the last change the sender's screen received.
 *
 * @category commands
 * @since 0.0.0
 */
export class Command extends Domain.Command(
  "TakeBackImport",
  {
    middleware: [Session],
    input: { importId: ImportKey, seen: Change, kept: S.Natural, keptReplaced: S.Natural },
    events: [ImportTakenBack.Event],
    rejects: [NotPermitted, ImportNotFound, NotImported, ReviewMovedOn, ItemsStillBeingWritten, MoreKeptThanInForce]
  },
  $I.named("TakeBackImport", { description: "Take back everything the import has in force, keeping the items someone changed" })
) {}

/**
 * Takes back everything a confirmed or reopened import has in force, recording one `ImportTakenBack` at the next
 * change number: it removes what was not kept, and puts back what was replaced and not kept.
 *
 * **Details**
 *
 * The checks run in this order, and the first that fails is the rejection: `NotPermitted` for a viewer; `ImportNotFound`
 * for an import never staged or another organization's; `NotImported` for an import that
 * is neither confirmed nor open, and when no confirm stands; `ReviewMovedOn` when `seen` is not the last change;
 * `ItemsStillBeingWritten` while the last confirm is writing; `MoreKeptThanInForce` when `kept` is more than
 * is in force or `keptReplaced` more than was replaced.
 *
 * The event names the import's take-back before this one (`since`, 0 for none), so the walk of this one's items leaves
 * alone the replacements an earlier take-back already walked.
 *
 * @category behavior
 * @since 0.0.0
 */
export const decide: {
  (
    cmd: Command
  ): (
    self: ImportState.State
  ) => Effect.Effect<
    ReadonlyArray<ImportTakenBack.Event>,
    ImportNotFound | ItemsStillBeingWritten | MoreKeptThanInForce | NotImported | NotPermitted | ReviewMovedOn,
    CurrentActor
  >
  (
    self: ImportState.State,
    cmd: Command
  ): Effect.Effect<
    ReadonlyArray<ImportTakenBack.Event>,
    ImportNotFound | ItemsStillBeingWritten | MoreKeptThanInForce | NotImported | NotPermitted | ReviewMovedOn,
    CurrentActor
  >
} = dual(
  2,
  Effect.fn("Import.TakeBackImport")(function* (
    before: ImportState.State,
    cmd: Command
  ): Effect.fn.Return<
    ReadonlyArray<ImportTakenBack.Event>,
    ImportNotFound | ItemsStillBeingWritten | MoreKeptThanInForce | NotImported | NotPermitted | ReviewMovedOn,
    CurrentActor
  > {
    const actor = yield* CurrentActor
    const s = yield* requireOwnedImport({ state: before, actor })
    if (!ImportState.guards.Imported(s) && !ImportState.guards.Open(s)) return yield* NotImported.make({})
    if (s.standing < 1) return yield* NotImported.make({})
    if (cmd.seen !== s.changes) return yield* ReviewMovedOn.make({ last: s.changes })
    if (s.writtenAt !== s.confirmedAt) return yield* ItemsStillBeingWritten.make({})
    if (cmd.kept > s.inForce || cmd.keptReplaced > s.replaced) return yield* MoreKeptThanInForce.make({})
    return [
      ImportTakenBack.Event.make({
        change: s.changes + 1,
        removed: s.inForce - cmd.kept,
        kept: cmd.kept,
        restored: s.replaced - cmd.keptReplaced,
        keptReplaced: cmd.keptReplaced,
        by: actor.memberId,
        since: s.tookBackAt
      })
    ]
  })
)
