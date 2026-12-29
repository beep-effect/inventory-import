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
import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import * as Rejection from "../Import.rejection.ts"
import * as ImportState from "../Import.state.ts"
import * as ImportRemoved from "../events/ImportRemoved.event.ts"
import { ItemsStillBeingWritten } from "./TakeBackImport.command.ts"

/**
 * The import has items in force, so it is not removed
 *
 * **Details**
 *
 * Items it created are in force, or items it replaced were not put back: it stays with them.
 *
 * @category errors
 */
export class HasItemsInForce extends Domain.Rejection(
  "HasItemsInForce",
  {},
  $I.named("HasItemsInForce", { description: "The import has items in force, so it is not removed" })
) {}

/**
 * Remove an open import with nothing in force, naming its last change
 *
 * **Details**
 *
 * `seen` is the last change the sender's screen received.
 *
 * **Gotchas**
 *
 * An import is removed only while it is open, so a confirmed or taken-back one is opened again first. One whose confirm
 * wrote an item is taken back before that, with nothing kept. One whose confirms wrote nothing needs no take-back, once
 * the last of them is recorded as written.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "RemoveImport",
  {
    middleware: [Session],
    input: { importId: ImportKey, seen: Change },
    events: [ImportRemoved.Event],
    rejects: [
      Rejection.NotPermitted,
      Rejection.ImportNotFound,
      Rejection.NotOpen,
      Rejection.ReviewMovedOn,
      Rejection.StillBeingTakenBack,
      ItemsStillBeingWritten,
      HasItemsInForce
    ]
  },
  $I.named("RemoveImport", { description: "Remove an open import with nothing in force, naming its last change" })
) {}

/**
 * Events returned by `RemoveImport`.
 *
 * @category models
 */
export type Decided = ReadonlyArray<ImportRemoved.Event>

/**
 * Refusals returned by `RemoveImport`.
 *
 * @category errors
 */
export type Refusal =
  | Rejection.OpenImportRefusal
  | HasItemsInForce
  | ItemsStillBeingWritten
  | Rejection.ReviewMovedOn
  | Rejection.StillBeingTakenBack

/**
 * Removes an open import with nothing in force, recording one `ImportRemoved` at the next change number.
 *
 * **Details**
 *
 * The checks run in this order, and the first that fails is the rejection: `NotPermitted` for a viewer; `ImportNotFound`
 * for an import never staged, already removed or another organization's; `NotOpen` for one confirmed or taken back;
 * `ReviewMovedOn` when `seen` is not the last change;
 * `StillBeingTakenBack` until the last take-back has recorded its walk;
 * `ItemsStillBeingWritten` until its last confirm is recorded as written;
 * `HasItemsInForce` when an item it created is in force or one it replaced was not put back.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Remove an open import with no items in force)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/RemoveImport.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), seen: 0 })
   * const after = decide(command)(before).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.change // => 1
   * ```
   */
  (cmd: Command): (self: ImportState.State) => Effect.Effect<Decided, Refusal, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Remove an open import with no items in force)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/RemoveImport.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), seen: 0 })
   * const after = decide(before, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.change // => 1
   * ```
   */
  (self: ImportState.State, cmd: Command): Effect.Effect<Decided, Refusal, CurrentActor>
} = dual(
  2,
  Effect.fn("Import.RemoveImport")(function* (
    before: ImportState.State,
    cmd: Command
  ): Effect.fn.Return<Decided, Refusal, CurrentActor> {
    // Removed by another press: gone, as for one never staged. The stored draft can still read open.
    if (ImportState.guards.Removed(before)) {
      yield* Rejection.requireOwnedImport({ state: before, actor: yield* CurrentActor })
      return yield* Rejection.ImportNotFound.make({ reason: Rejection.NoImportThere })
    }
    // The press clears standing before the walk removes and restores items. HasItemsInForce can let D1 remove
    // the draft on its own, so the unfinished walk must take precedence.
    const { actor, state: s } = yield* Rejection.openSeenAfterTakeBack({ before, cmd })
    // What a confirm planned is counted until its writing is recorded, and only then is it known that it wrote nothing.
    if (s.writtenAt !== s.confirmedAt) return yield* ItemsStillBeingWritten.make({})
    if (s.inForce !== 0 || s.replaced !== 0) return yield* HasItemsInForce.make({})
    return [ImportRemoved.Event.make({ change: s.changes + 1, by: actor.memberId, operator: actor.operator })]
  })
)
