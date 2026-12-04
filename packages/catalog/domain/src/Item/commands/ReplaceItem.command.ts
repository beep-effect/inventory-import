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
  { description: "The item changed after the version this replace names", httpApiStatus: 409 }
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
  { description: "Replace a stored item with a confirmed import's row, only on the version the plan saw" }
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
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { decide } from "@inventory/catalog-domain/Item/commands/ReplaceItem.command"
   *
   * const apply = (s: Parameters<typeof decide>[0], cmd: Parameters<typeof decide>[1]) => decide(cmd)(s)
   *
   * typeof apply
   * // => "function"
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
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { decide } from "@inventory/catalog-domain/Item/commands/ReplaceItem.command"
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
