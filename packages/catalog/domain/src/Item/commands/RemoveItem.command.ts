/**
 * One command of the item: what the item decides of it, and what it answers. Only the server sends it, when the
 * import that created the item is taken back.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { NotPermitted } from "../../Import/Import.rejection.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { ItemNotFound } from "../Item.rejection.ts"
import * as ItemState from "../Item.state.ts"
import { OrganizationKey, SkuKey, Version } from "../ItemText.schema.ts"
import type { ItemEvent } from "../events/ItemEvent.union.ts"
import * as ItemRemoved from "../events/ItemRemoved.event.ts"

/**
 * Whether the removal took the item out, or kept the item as it is
 *
 * **Details**
 *
 * What a removal answers: the item was removed, or it changed since the create, or is not stored, and was kept as
 * it is.
 *
 * @category models
 */
export const Outcome = LiteralKit(["Removed", "Kept"]).annotate({
  description: "Whether the removal took the item out, or kept the item as it is"
})
export type Outcome = typeof Outcome.Type
export declare namespace Outcome {
  /**
   * The `Outcome` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = "Removed" | "Kept"
}

/**
 * Remove the item an import created, unless the item changed since
 *
 * **Details**
 *
 * `after` is the version the create made: a take-back removes only an item nobody changed since. An item changed
 * since, or one that is not stored, is kept as it is: the command is accepted, records nothing and answers `Kept`, so
 * the take-back names the item and still removes the others.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "RemoveItem",
  {
    middleware: [Session],
    input: {
      organizationId: OrganizationKey.pipe(S.annotateKey({ description: "The organization the item is in" })),
      sku: SkuKey.pipe(S.annotateKey({ description: "The key of the item's SKU" })),
      after: Version.pipe(S.annotateKey({ description: "The version the create being taken back made" })),
      importId: ImportKey.pipe(S.annotateKey({ description: "The import whose create is taken back" }))
    },
    events: [ItemRemoved.Event],
    rejects: [NotPermitted, ItemNotFound],
    reply: { outcome: Outcome }
  },
  { description: "Remove the item an import created, unless the item changed since" }
) {}

/**
 * Removes a stored item still on the version its create made, recording one `ItemRemoved`; on an item changed
 * since, or one that is not stored, it records nothing.
 *
 * **Details**
 *
 * The checks run in this order, and the first that fails is the rejection: `NotPermitted` for a viewer;
 * `ItemNotFound` for a key that names another organization than the sender's, or an item another organization
 * holds.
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
   * import { decide } from "@inventory/catalog-domain/Item/commands/RemoveItem.command"
   *
   * const apply = (s: Parameters<typeof decide>[0], cmd: Parameters<typeof decide>[1]) => decide(cmd)(s)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (
    cmd: Command
  ): (s: ItemState.State) => Effect.Effect<ReadonlyArray<ItemRemoved.Event>, NotPermitted | ItemNotFound, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { decide } from "@inventory/catalog-domain/Item/commands/RemoveItem.command"
   *
   * const apply = (s: Parameters<typeof decide>[0], cmd: Parameters<typeof decide>[1]) => decide(s, cmd)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (
    s: ItemState.State,
    cmd: Command
  ): Effect.Effect<ReadonlyArray<ItemRemoved.Event>, NotPermitted | ItemNotFound, CurrentActor>
} = dual(
  2,
  Effect.fn("Item.RemoveItem")(function* (
    s: ItemState.State,
    cmd: Command
  ): Effect.fn.Return<ReadonlyArray<ItemRemoved.Event>, NotPermitted | ItemNotFound, CurrentActor> {
    const actor = yield* CurrentActor
    if (actor.role === "viewer") return yield* NotPermitted.make({ required: "editor" })
    if (actor.organizationId !== cmd.organizationId) return yield* ItemNotFound.make({})
    if (!ItemState.guards.Absent(s) && actor.organizationId !== s.organizationId) return yield* ItemNotFound.make({})
    // An item that is not stored, or one changed since, is kept as it is, and the reply says so.
    if (!ItemState.guards.Stored(s)) return []
    if (s.version !== cmd.after) return []
    return [ItemRemoved.Event.make({ importId: cmd.importId })]
  })
)

/**
 * What the removal answers, from what it recorded: `Removed`, or `Kept` when it recorded nothing.
 *
 * @category getters
 */
export const reply: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { reply } from "@inventory/catalog-domain/Item/commands/RemoveItem.command"
   *
   * const apply = (s: Parameters<typeof reply>[0], events: Parameters<typeof reply>[1]) => reply(events)(s)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (events: ReadonlyArray<ItemEvent>): (s: ItemState.State) => { readonly outcome: Outcome }
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { reply } from "@inventory/catalog-domain/Item/commands/RemoveItem.command"
   *
   * const apply = (s: Parameters<typeof reply>[0], events: Parameters<typeof reply>[1]) => reply(s, events)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (s: ItemState.State, events: ReadonlyArray<ItemEvent>): { readonly outcome: Outcome }
} = dual(2, (_: ItemState.State, events: ReadonlyArray<ItemEvent>): { readonly outcome: Outcome } => ({
  outcome: A.isReadonlyArrayNonEmpty(events) ? "Removed" : "Kept"
}))
