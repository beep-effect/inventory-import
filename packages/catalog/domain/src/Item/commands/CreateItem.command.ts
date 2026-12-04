/**
 * One command of the item: what the item decides of it, and what it answers. Only the server sends it, for a row of a
 * confirmed import; no Api a browser reaches lists it.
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
import { ConfirmKey, Fields, OrganizationKey, SkuKey, SourcePart, SourceRow, Version } from "../ItemText.schema.ts"
import * as ItemCreated from "../events/ItemCreated.event.ts"
import type { ItemEvent } from "../events/ItemEvent.union.ts"

/**
 * Whether the create made the item, or one was stored already
 *
 * **Details**
 *
 * What a create answers: the item was created, or one was stored under the SKU already and nothing changed.
 *
 * @category models
 */
export const Outcome = LiteralKit(["Created", "AlreadyThere"]).annotate({
  description: "Whether the create made the item, or one was stored already"
})
export type Outcome = typeof Outcome.Type
export declare namespace Outcome {
  /**
   * The `Outcome` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = "Created" | "AlreadyThere"
}

/**
 * Create the item of a confirmed import's row, unless its SKU is stored already
 *
 * **Details**
 *
 * The organization and the SKU's key are inputs so the command finds its instance: `decide` refuses an organization
 * that is not the sender's. `version` is the id of this create, new for it. A create of a stored SKU is accepted and
 * changes nothing, so a second import of the same file adds nothing; the reply says which happened.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "CreateItem",
  {
    middleware: [Session],
    input: {
      organizationId: OrganizationKey.pipe(S.annotateKey({ description: "The organization the item is created in" })),
      sku: SkuKey.pipe(S.annotateKey({ description: "The key of the item's SKU" })),
      fields: Fields.pipe(S.annotateKey({ description: "The item's whole record, as one text" })),
      version: Version.pipe(S.annotateKey({ description: "The id of this create" })),
      importId: ImportKey.pipe(S.annotateKey({ description: "The import whose confirm creates it" })),
      confirm: ConfirmKey.pipe(S.annotateKey({ description: "That confirm, as its sender names it" })),
      row: SourceRow.pipe(S.annotateKey({ description: "The number of the file's row it comes from" })),
      part: SourcePart.pipe(S.annotateKey({ description: "Which item of that row it is; 0 when the row holds one" }))
    },
    events: [ItemCreated.Event],
    rejects: [NotPermitted, ItemNotFound],
    reply: { outcome: Outcome }
  },
  { description: "Create the item of a confirmed import's row, unless its SKU is stored already" }
) {}

/**
 * Creates an item that is not stored, recording one `ItemCreated` in the sender's organization; on a stored item it
 * records nothing.
 *
 * **Details**
 *
 * The checks run in this order, and the first that fails is the rejection: `NotPermitted` for a viewer;
 * `ItemNotFound` for a key that names another organization than the sender's, or an item another organization holds.
 * A removed item is created again.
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
   * import { decide } from "@inventory/catalog-domain/Item/commands/CreateItem.command"
   *
   * const apply = (s: Parameters<typeof decide>[0], cmd: Parameters<typeof decide>[1]) => decide(cmd)(s)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (
    cmd: Command
  ): (s: ItemState.State) => Effect.Effect<ReadonlyArray<ItemCreated.Event>, NotPermitted | ItemNotFound, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { decide } from "@inventory/catalog-domain/Item/commands/CreateItem.command"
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
  ): Effect.Effect<ReadonlyArray<ItemCreated.Event>, NotPermitted | ItemNotFound, CurrentActor>
} = dual(
  2,
  Effect.fn("Item.CreateItem")(function* (
    s: ItemState.State,
    cmd: Command
  ): Effect.fn.Return<ReadonlyArray<ItemCreated.Event>, NotPermitted | ItemNotFound, CurrentActor> {
    const actor = yield* CurrentActor
    if (actor.role === "viewer") return yield* NotPermitted.make({ required: "editor" })
    if (actor.organizationId !== cmd.organizationId) return yield* ItemNotFound.make({})
    if (!ItemState.guards.Absent(s) && actor.organizationId !== s.organizationId) return yield* ItemNotFound.make({})
    // A second import of the same file adds nothing.
    if (ItemState.guards.Stored(s)) return []
    return [
      ItemCreated.Event.make({
        organizationId: actor.organizationId,
        createdBy: actor.memberId,
        importId: cmd.importId,
        confirm: cmd.confirm,
        row: cmd.row,
        part: cmd.part,
        fields: cmd.fields,
        version: cmd.version
      })
    ]
  })
)

/**
 * What the create answers, from what it recorded: `Created`, or `AlreadyThere` when it recorded nothing.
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
   * import { reply } from "@inventory/catalog-domain/Item/commands/CreateItem.command"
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
   * import { reply } from "@inventory/catalog-domain/Item/commands/CreateItem.command"
   *
   * const apply = (s: Parameters<typeof reply>[0], events: Parameters<typeof reply>[1]) => reply(s, events)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (s: ItemState.State, events: ReadonlyArray<ItemEvent>): { readonly outcome: Outcome }
} = dual(2, (_: ItemState.State, events: ReadonlyArray<ItemEvent>): { readonly outcome: Outcome } => ({
  outcome: A.isReadonlyArrayNonEmpty(events) ? "Created" : "AlreadyThere"
}))
