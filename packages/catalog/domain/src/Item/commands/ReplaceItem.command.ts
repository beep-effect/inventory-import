/**
 * One command of the item: the rejection only it returns, and what the item decides of it. Only the server sends it,
 * for a row of a confirmed import whose stored item the person chose to replace.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import { dual } from "effect/Function"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { NotPermitted } from "../../Import/Import.rejection.ts"
import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { ItemNotFound } from "../Item.rejection.ts"
import * as ItemState from "../Item.state.ts"
import { ConfirmKey, Fields, OrganizationKey, SkuKey, Version } from "../ItemText.schema.ts"
import * as ItemReplaced from "../events/ItemReplaced.event.ts"

/**
 * The item changed after the version this replace names
 *
 * **Details**
 *
 * `version` is the version the item has now, so the sender can read the item again before anything is written over
 * it.
 *
 * @category errors
 */
export class ChangedSince extends Domain.Rejection(
  "ChangedSince",
  { version: Version.pipe(S.annotateKey({ description: "The version the item has now" })) },
  $I.named("ChangedSince", { description: "The item changed after the version this replace names", httpApiStatus: 409 })
) {
  /**
   * A refusal: one Warn line naming who was refused what, with no stack (the error standard). A field, not a getter:
   * the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Warn"
}

/**
 * Replace a stored item with a confirmed import's row, only on the version the plan saw
 *
 * **Details**
 *
 * `expect` is the version the confirm's plan saw: a replace of anything else is refused. `version` is the id of this
 * replace, new for it.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "ReplaceItem",
  {
    middleware: [Session],
    input: {
      organizationId: OrganizationKey.pipe(S.annotateKey({ description: "The organization the item is in" })),
      sku: SkuKey.pipe(S.annotateKey({ description: "The key of the item's SKU" })),
      expect: Version.pipe(S.annotateKey({ description: "The version the confirm's plan saw the item at" })),
      fields: Fields.pipe(S.annotateKey({ description: "The record to store, as one text" })),
      version: Version.pipe(S.annotateKey({ description: "The id of this replace" })),
      importId: ImportKey.pipe(S.annotateKey({ description: "The import whose confirm replaces it" })),
      confirm: ConfirmKey.pipe(S.annotateKey({ description: "That confirm, as its sender names it" }))
    },
    events: [ItemReplaced.Event],
    rejects: [NotPermitted, ItemNotFound, ChangedSince]
  },
  $I.named("ReplaceItem", {
    description: "Replace a stored item with a confirmed import's row, only on the version the plan saw"
  })
) {}

/**
 * Replaces a stored item that is on the version named, recording one `ItemReplaced` that carries what it put aside.
 *
 * **Details**
 *
 * The checks run in this order, and the first that fails is the rejection: `NotPermitted` for a viewer;
 * `ItemNotFound` for a key that names another organization than the sender's, an item that is not stored, or one
 * another organization holds; `ChangedSince` when the item is on another version than `expect`.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Record the previous version for a later take-back)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Item/commands/ReplaceItem.command"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: '{"sku":"BOLT"}', version: "v1" })
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), organizationId: "org-1", sku: "BOLT", expect: "v1", fields: '{"sku":"BOLT","name":"Steel bolt"}', version: "v2", confirm: "plan-2" })
   * const after = decide(command)(before).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.wasVersion // => "v1"
   * after[0]?.version // => "v2"
   * ```
   */
  (
    cmd: Command
  ): (
    s: ItemState.State
  ) => Effect.Effect<ReadonlyArray<ItemReplaced.Event>, NotPermitted | ItemNotFound | ChangedSince, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Record the previous version for a later take-back)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Item/commands/ReplaceItem.command"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: '{"sku":"BOLT"}', version: "v1" })
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), organizationId: "org-1", sku: "BOLT", expect: "v1", fields: '{"sku":"BOLT","name":"Steel bolt"}', version: "v2", confirm: "plan-2" })
   * const after = decide(before, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.wasVersion // => "v1"
   * after[0]?.version // => "v2"
   * ```
   */
  (
    s: ItemState.State,
    cmd: Command
  ): Effect.Effect<ReadonlyArray<ItemReplaced.Event>, NotPermitted | ItemNotFound | ChangedSince, CurrentActor>
} = dual(
  2,
  Effect.fn("Item.ReplaceItem")(function* (
    s: ItemState.State,
    cmd: Command
  ): Effect.fn.Return<ReadonlyArray<ItemReplaced.Event>, NotPermitted | ItemNotFound | ChangedSince, CurrentActor> {
    const actor = yield* CurrentActor
    if (actor.role === "viewer") return yield* NotPermitted.make({ required: "editor" })
    if (actor.organizationId !== cmd.organizationId) return yield* ItemNotFound.make({})
    if (!ItemState.guards.Stored(s)) return yield* ItemNotFound.make({})
    if (actor.organizationId !== s.organizationId) return yield* ItemNotFound.make({})
    if (s.version !== cmd.expect) return yield* ChangedSince.make({ version: s.version })
    return [
      ItemReplaced.Event.make({
        importId: cmd.importId,
        confirm: cmd.confirm,
        fields: cmd.fields,
        version: cmd.version,
        was: s.fields,
        wasVersion: s.version,
        by: actor.memberId
      })
    ]
  })
)
