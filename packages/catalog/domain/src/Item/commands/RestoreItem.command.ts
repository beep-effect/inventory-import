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
import { $I } from "../../internal/identity.ts"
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
export const Outcome = LiteralKit(["Restored", "Kept"]).pipe(
  $I.annotate("Outcome", {
    description: "Whether the restore put the record back, or kept the item as it is"
  })
)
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
  $I.named("RestoreItem", { description: "Put back what an import's replace put aside, unless the item changed since" })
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
   * **Example** (Restore the version the replace put aside)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Item/commands/RestoreItem.command"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: '{"sku":"BOLT"}', version: "v1" })
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), organizationId: "org-1", sku: "BOLT", after: "v1", fields: before.fields, version: "v0" })
   * const after = decide(command)(before).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.version // => "v0"
   * ```
   */
  (
    cmd: Command
  ): (s: ItemState.State) => Effect.Effect<ReadonlyArray<ItemRestored.Event>, NotPermitted | ItemNotFound, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Restore the version the replace put aside)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Item/commands/RestoreItem.command"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: '{"sku":"BOLT"}', version: "v1" })
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), organizationId: "org-1", sku: "BOLT", after: "v1", fields: before.fields, version: "v0" })
   * const after = decide(before, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.version // => "v0"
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
   * **Example** (Report a changed replacement as kept)
   *
   * ```ts
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   * import { reply } from "@inventory/catalog-domain/Item/commands/RestoreItem.command"
   *
   * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: '{"sku":"BOLT"}', version: "v1" })
   * const after = reply([])(before)
   *
   * after.outcome // => "Kept"
   * ```
   */
  (events: ReadonlyArray<ItemEvent>): (s: ItemState.State) => { readonly outcome: Outcome }
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Report a changed replacement as kept)
   *
   * ```ts
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   * import { reply } from "@inventory/catalog-domain/Item/commands/RestoreItem.command"
   *
   * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: '{"sku":"BOLT"}', version: "v1" })
   * const after = reply(before, [])
   *
   * after.outcome // => "Kept"
   * ```
   */
  (s: ItemState.State, events: ReadonlyArray<ItemEvent>): { readonly outcome: Outcome }
} = dual(2, (_: ItemState.State, events: ReadonlyArray<ItemEvent>): { readonly outcome: Outcome } => ({
  outcome: A.isReadonlyArrayNonEmpty(events) ? "Restored" : "Kept"
}))
