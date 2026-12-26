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
 * No confirm of this import stands
 *
 * **Details**
 *
 * There is nothing to take back. An import that is neither confirmed nor open gets it, and so does one with no
 * confirm standing.
 *
 * @category errors
 */
export class NotImported extends Domain.Rejection(
  "NotImported",
  {},
  $I.named("NotImported", { description: "No confirm of this import stands" })
) {}

/**
 * The import is still writing the items from its last confirm
 *
 * **Details**
 *
 * The last standing confirm has yet to finish writing its items.
 *
 * @category errors
 */
export class ItemsStillBeingWritten extends Domain.Rejection(
  "ItemsStillBeingWritten",
  {},
  $I.named("ItemsStillBeingWritten", { description: "The import is still writing the items from its last confirm" })
) {}

/**
 * A take-back keeps more items than the import has in force
 *
 * **Details**
 *
 * A take-back also gets it when it says it keeps more replacements than its confirms made.
 *
 * @category errors
 */
export class MoreKeptThanInForce extends Domain.Rejection(
  "MoreKeptThanInForce",
  {},
  $I.named("MoreKeptThanInForce", { description: "A take-back keeps more items than the import has in force" })
) {}

/**
 * Take back everything the import has in force, keeping the items someone changed
 *
 * **Details**
 *
 * `kept` is how many of the items its confirms created are kept, because someone changed them; `keptReplaced` is
 * the same count of the replacements they made. An item an earlier take-back kept is in neither: it stays in force, and
 * this take-back does not reach it. `seen` is the last change the sender's screen received.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "TakeBackImport",
  {
    middleware: [Session],
    input: { importId: ImportKey, seen: Change, kept: S.Natural, keptReplaced: S.Natural },
    events: [ImportTakenBack.Event],
    rejects: [NotPermitted, ImportNotFound, NotImported, ReviewMovedOn, ItemsStillBeingWritten, MoreKeptThanInForce]
  },
  $I.named("TakeBackImport", {
    description: "Take back everything the import has in force, keeping the items someone changed"
  })
) {}

/**
 * Refuses `MoreKeptThanInForce` when a take-back keeps more items than are in force beside those earlier take-backs
 * kept, or more replaced items than were replaced.
 */
const keptFits = Effect.fnUntraced(function* (act: {
  readonly s: ImportState.Imported | ImportState.Open
  readonly cmd: Command
}): Effect.fn.Return<void, MoreKeptThanInForce> {
  const { s, cmd } = act
  if (s.keptEarlier + cmd.kept > s.inForce || cmd.keptReplaced > s.replaced) return yield* MoreKeptThanInForce.make({})
})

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
 * is in force beside what earlier take-backs kept, or `keptReplaced` more than was replaced.
 *
 * The event names the import's take-back before this one (`since`, 0 for none), so the walk of this one's items leaves
 * alone the items and replacements an earlier take-back already walked. `removed` counts none of those items either.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Keep the item that changed since confirmation)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
   * import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const open = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const closed = ImportConfirmed.evolve(open, ImportConfirmed.Event.make({
   *   change: 4, plan: "plan-1", created: 2, updated: 0, already: 0, notImported: 0, by: "ana"
   * }))
   * const before = ItemsWritten.evolve(closed, ItemsWritten.Event.make({ plan: "plan-1", created: 2, updated: 0, skipped: [] }))
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), seen: 4, kept: 1, keptReplaced: 0 })
   * const after = decide(command)(before).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.removed // => 1
   * after[0]?.kept // => 1
   * ```
   */
  (
    cmd: Command
  ): (
    self: ImportState.State
  ) => Effect.Effect<
    ReadonlyArray<ImportTakenBack.Event>,
    ImportNotFound | ItemsStillBeingWritten | MoreKeptThanInForce | NotImported | NotPermitted | ReviewMovedOn,
    CurrentActor
  >
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Keep the item that changed since confirmation)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
   * import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const open = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const closed = ImportConfirmed.evolve(open, ImportConfirmed.Event.make({
   *   change: 4, plan: "plan-1", created: 2, updated: 0, already: 0, notImported: 0, by: "ana"
   * }))
   * const before = ItemsWritten.evolve(closed, ItemsWritten.Event.make({ plan: "plan-1", created: 2, updated: 0, skipped: [] }))
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), seen: 4, kept: 1, keptReplaced: 0 })
   * const after = decide(before, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.removed // => 1
   * after[0]?.kept // => 1
   * ```
   */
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
    yield* keptFits({ s, cmd })
    return [
      ImportTakenBack.Event.make({
        change: s.changes + 1,
        removed: s.inForce - s.keptEarlier - cmd.kept,
        kept: cmd.kept,
        restored: s.replaced - cmd.keptReplaced,
        keptReplaced: cmd.keptReplaced,
        by: actor.memberId,
        since: s.tookBackAt,
        operator: actor.operator
      })
    ]
  })
)
