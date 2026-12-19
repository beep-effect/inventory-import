/**
 * The rejection several commands of the item return, and the checks every command of the item opens with.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import type { Actor } from "../Actor/Actor.context.ts"
import { CurrentActor } from "../Actor/Actor.context.ts"
import { NotPermitted } from "../Import/Import.rejection.ts"
import { $I } from "../internal/identity.ts"
import * as ItemState from "./Item.state.ts"

/**
 * No item is stored under this key in the sender's organization
 *
 * **Details**
 *
 * A replace found no item stored under the key (never created, or removed by a take-back), or the key names another
 * organization, whatever the command. A restore or a removal of an item that is not stored is not refused: it is
 * accepted and answers `Kept`. Both are answered alike, and before any state is told, so nothing stored is told to whoever names a
 * key that is not theirs. Only the server sends an item's commands, so no person reads it and it carries no sentence.
 *
 * @category errors
 */
export class ItemNotFound extends Domain.Rejection(
  "ItemNotFound",
  {},
  $I.named("ItemNotFound", {
    description: "No item is stored under this key in the sender's organization",
    httpApiStatus: 404
  })
) {
  /**
   * A refusal: one Info line naming who was refused what, with no stack (the error standard). A field, not a getter:
   * the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"

  static readonly is = S.is(this)
}

/**
 * The sender, read from `CurrentActor`, when they are an editor of the organization the command names.
 *
 * **Details**
 *
 * A viewer is refused `NotPermitted`; a member of another organization is answered `ItemNotFound`, as for an item
 * that is not there.
 *
 * @category programs
 */
export const requireItemEditor = Effect.fn("Item.requireItemEditor")(function* (
  organizationId: string
): Effect.fn.Return<Actor, NotPermitted | ItemNotFound, CurrentActor> {
  const actor = yield* CurrentActor
  if (actor.role === "viewer") return yield* NotPermitted.make({ required: "editor" })
  if (actor.organizationId !== organizationId) return yield* ItemNotFound.make({})
  return actor
})

/**
 * The sender, as `requireItemEditor` reads them, when the item is absent or their organization's.
 *
 * @category programs
 */
export const openItem = Effect.fn("Item.openItem")(function* ({
  state,
  organizationId
}: {
  readonly state: ItemState.State
  readonly organizationId: string
}): Effect.fn.Return<Actor, NotPermitted | ItemNotFound, CurrentActor> {
  const actor = yield* requireItemEditor(organizationId)
  if (!ItemState.guards.Absent(state) && actor.organizationId !== state.organizationId) {
    return yield* ItemNotFound.make({})
  }
  return actor
})

/**
 * Whether a take-back may act on the item: the sender opens it as `openItem` reads them, and it is stored on the
 * version the take-back names. An item not stored, or changed since, is kept as it is, and the reply says so.
 *
 * @category programs
 */
export const openUnchangedItem = Effect.fn("Item.openUnchangedItem")(function* ({
  state,
  organizationId,
  after
}: {
  readonly state: ItemState.State
  readonly organizationId: string
  readonly after: string
}): Effect.fn.Return<boolean, NotPermitted | ItemNotFound, CurrentActor> {
  yield* openItem({ state, organizationId })
  if (!ItemState.State.isAnyOf(["Stored"])(state)) return false
  return state.version === after
})

/**
 * The sender, as `requireItemEditor` reads them, and the item, when it is stored and their organization's.
 *
 * **Details**
 *
 * An item that is not stored (never created, or removed by a take-back), and one another organization holds, are
 * both answered `ItemNotFound`. A replace and an edit open the item through it.
 *
 * @category programs
 */
export const openStoredItem = Effect.fn("Item.openStoredItem")(function* ({
  state,
  organizationId
}: {
  readonly state: ItemState.State
  readonly organizationId: string
}): Effect.fn.Return<
  { readonly actor: Actor; readonly item: ItemState.Stored },
  NotPermitted | ItemNotFound,
  CurrentActor
> {
  const actor = yield* requireItemEditor(organizationId)
  if (!ItemState.State.isAnyOf(["Stored"])(state)) return yield* ItemNotFound.make({})
  if (actor.organizationId !== state.organizationId) return yield* ItemNotFound.make({})
  return { actor, item: state }
})
