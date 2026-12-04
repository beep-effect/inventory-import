/**
 * One command of the item: what the item decides of it, and what it answers. Only the server sends it, when an
 * import that replaced the item is taken back.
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
import { Fields, OrganizationKey, SkuKey, Version } from "../ItemText.schema.ts"
import type { ItemEvent } from "../events/ItemEvent.union.ts"
import * as ItemRestored from "../events/ItemRestored.event.ts"

/**
 * Whether the restore put the record back, or kept the item as it is
 *
 * **Details**
 *
 * What a restore answers: the record was put back, or the item changed since the replace, or is not stored, and was
 * kept as it is.
 *
 * @category models
 */
export const Outcome = LiteralKit(["Restored", "Kept"]).annotate({
  description: "Whether the restore put the record back, or kept the item as it is"
})
export type Outcome = typeof Outcome.Type
export declare namespace Outcome {
  /**
   * The `Outcome` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = "Restored" | "Kept"
}

/**
 * Put back what an import's replace put aside, unless the item changed since
 *
 * **Details**
 *
 * `after` is the version the replace made; `fields` and `version` are what the replace found, as its event carries
 * them. An item changed since, or one that is not stored, is kept as it is: the command is accepted, records nothing
 * and answers `Kept`, so the take-back names the item and still restores the others. A refusal would be decided again
 * on a resend.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "RestoreItem",
  {
    middleware: [Session],
    input: {
      organizationId: OrganizationKey.pipe(S.annotateKey({ description: "The organization the item is in" })),
      sku: SkuKey.pipe(S.annotateKey({ description: "The key of the item's SKU" })),
      after: Version.pipe(S.annotateKey({ description: "The version the replace being taken back made" })),
      fields: Fields.pipe(S.annotateKey({ description: "The record that replace put aside, as one text" })),
      version: Version.pipe(S.annotateKey({ description: "The version of the record that replace put aside" })),
      importId: ImportKey.pipe(S.annotateKey({ description: "The import whose replace is taken back" }))
    },
    events: [ItemRestored.Event],
    rejects: [NotPermitted, ItemNotFound],
    reply: { outcome: Outcome }
  },
  { description: "Put back what an import's replace put aside, unless the item changed since" }
) {}

/**
 * Restores a stored item still on the version the replace made, recording one `ItemRestored`; on an item changed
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
   * import { decide } from "@inventory/catalog-domain/Item/commands/RestoreItem.command"
   *
   * const apply = (s: Parameters<typeof decide>[0], cmd: Parameters<typeof decide>[1]) => decide(cmd)(s)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (
    cmd: Command
  ): (s: ItemState.State) => Effect.Effect<ReadonlyArray<ItemRestored.Event>, NotPermitted | ItemNotFound, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { decide } from "@inventory/catalog-domain/Item/commands/RestoreItem.command"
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
  ): Effect.Effect<ReadonlyArray<ItemRestored.Event>, NotPermitted | ItemNotFound, CurrentActor>
} = dual(
  2,
  Effect.fn("Item.RestoreItem")(function* (
    s: ItemState.State,
    cmd: Command
  ): Effect.fn.Return<ReadonlyArray<ItemRestored.Event>, NotPermitted | ItemNotFound, CurrentActor> {
    const actor = yield* CurrentActor
    if (actor.role === "viewer") return yield* NotPermitted.make({ required: "editor" })
    if (actor.organizationId !== cmd.organizationId) return yield* ItemNotFound.make({})
    if (!ItemState.guards.Absent(s) && actor.organizationId !== s.organizationId) return yield* ItemNotFound.make({})
    // An item that is not stored, or one changed since, is kept as it is, and the reply says so.
    if (!ItemState.guards.Stored(s)) return []
    if (s.version !== cmd.after) return []
    return [ItemRestored.Event.make({ importId: cmd.importId, fields: cmd.fields, version: cmd.version })]
  })
)

/**
 * What the restore answers, from what it recorded: `Restored`, or `Kept` when it recorded nothing.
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
   * import { reply } from "@inventory/catalog-domain/Item/commands/RestoreItem.command"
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
   * import { reply } from "@inventory/catalog-domain/Item/commands/RestoreItem.command"
   *
   * const apply = (s: Parameters<typeof reply>[0], events: Parameters<typeof reply>[1]) => reply(s, events)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (s: ItemState.State, events: ReadonlyArray<ItemEvent>): { readonly outcome: Outcome }
} = dual(2, (_: ItemState.State, events: ReadonlyArray<ItemEvent>): { readonly outcome: Outcome } => ({
  outcome: A.isReadonlyArrayNonEmpty(events) ? "Restored" : "Kept"
}))
