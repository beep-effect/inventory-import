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
import type { OpenImportRefusal } from "../Import.rejection.ts"
import { ImportNotFound, NotOpen, NotPermitted, ReviewMovedOn, openSeenImport } from "../Import.rejection.ts"
import type * as ImportState from "../Import.state.ts"
import * as ImportRemoved from "../events/ImportRemoved.event.ts"

/**
 * The import has items in force, so it is not removed
 *
 * **Details**
 *
 * Items it created are in force, or a confirm of it was not taken back: it stays with them.
 *
 * @category errors
 */
export class HasItemsInForce extends Domain.Rejection(
  "HasItemsInForce",
  {},
  { description: "The import has items in force, so it is not removed" }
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
 * A confirmed import is removed only after a take-back that kept nothing, and only while it is open: a take-back of
 * a confirmed import closes it, so it is opened again first.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "RemoveImport",
  {
    middleware: [Session],
    input: { importId: ImportKey, seen: Change },
    events: [ImportRemoved.Event],
    rejects: [NotPermitted, ImportNotFound, NotOpen, ReviewMovedOn, HasItemsInForce]
  },
  { description: "Remove an open import with nothing in force, naming its last change" }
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
export type Refusal = OpenImportRefusal | HasItemsInForce | ReviewMovedOn

/**
 * Removes an open import with nothing in force, recording one `ImportRemoved` at the next change number.
 *
 * **Details**
 *
 * The checks run in this order, and the first that fails is the rejection: `NotPermitted` for a viewer; `ImportNotFound`
 * for an import never staged or another organization's; `NotOpen` for an import that is not open;
 * `ReviewMovedOn` when `seen` is not the last change;
 * `HasItemsInForce` when an item it created is in force or a confirm of it stands.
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
   * import { decide } from "@inventory/catalog-domain/Import/commands/RemoveImport.command"
   *
   * const apply = (self: Parameters<typeof decide>[0], cmd: Parameters<typeof decide>[1]) => decide(cmd)(self)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (cmd: Command): (self: ImportState.State) => Effect.Effect<Decided, Refusal, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { decide } from "@inventory/catalog-domain/Import/commands/RemoveImport.command"
   *
   * const apply = (self: Parameters<typeof decide>[0], cmd: Parameters<typeof decide>[1]) => decide(self, cmd)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (self: ImportState.State, cmd: Command): Effect.Effect<Decided, Refusal, CurrentActor>
} = dual(
  2,
  Effect.fn("Import.RemoveImport")(function* (
    before: ImportState.State,
    cmd: Command
  ): Effect.fn.Return<Decided, Refusal, CurrentActor> {
    const { actor, state: s } = yield* openSeenImport(before, cmd)
    if (s.inForce !== 0 || s.standing !== 0) return yield* HasItemsInForce.make({})
    return [ImportRemoved.Event.make({ change: s.changes + 1, by: actor.memberId })]
  })
)
