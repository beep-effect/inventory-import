/**
 * One command of the item: the rejection only it returns, and what the item decides of it. Only the server sends it,
 * for a change a person made to one item by hand.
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
import { ItemNotFound, openStoredItem } from "../Item.rejection.ts"
import type * as ItemState from "../Item.state.ts"
import { Aisle, Fields, OrganizationKey, SkuKey, Version, heldShelfCode } from "../ItemText.schema.ts"
import * as ItemEdited from "../events/ItemEdited.event.ts"

/**
 * Someone changed the item after the version this edit was made on
 *
 * **Details**
 *
 * It carries the item as it is now (`fields`, `aisle` and `version`), so the sender can show it and the person can
 * make the change again on what is there, instead of writing over a change they did not see.
 *
 * @category errors
 */
export class ItemChanged extends Domain.Rejection(
  "ItemChanged",
  {
    fields: Fields.pipe(S.annotateKey({ description: "The record the item holds now, as one text" })),
    ...heldShelfCode(),
    aisle: Aisle.pipe(S.annotateKey({ description: "Where on the floor it is kept now; empty for nowhere said" })),
    version: Version.pipe(S.annotateKey({ description: "The version the item has now" }))
  },
  $I.named("ItemChanged", {
    description: "Someone changed the item after the version this edit was made on",
    httpApiStatus: 409
  })
) {
  /**
   * A refusal: one Warn line naming who was refused what, with no stack (the error standard). A field, not a getter:
   * the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Warn"
}

/**
 * Change a stored item by hand, only on the version the person saw
 *
 * **Details**
 *
 * `expect` is the version the person was looking at: an edit of anything else is refused. `fields` is the item's
 * whole record after the edit and `aisle` where it is kept, empty for nowhere said. `version` is the id of this edit,
 * new for it.
 *
 * **Gotchas**
 *
 * No rule reads inside `fields`, so nothing here holds that an edit leaves what only an import writes (the SKU, the
 * tags, the dimensions, the vendors): the server builds the text from the stored item and the edit's values, and no
 * Api a browser reaches lists this command.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "EditItem",
  {
    middleware: [Session],
    input: {
      organizationId: OrganizationKey.pipe(S.annotateKey({ description: "The organization the item is in" })),
      sku: SkuKey.pipe(S.annotateKey({ description: "The key of the item's SKU" })),
      expect: Version.pipe(S.annotateKey({ description: "The version the edit was made on" })),
      fields: Fields.pipe(S.annotateKey({ description: "The record to store, as one text" })),
      ...heldShelfCode(),
      aisle: Aisle.pipe(S.annotateKey({ description: "Where on the floor it is kept; empty for nowhere said" })),
      version: Version.pipe(S.annotateKey({ description: "The id of this edit" }))
    },
    events: [ItemEdited.Event],
    rejects: [NotPermitted, ItemNotFound, ItemChanged]
  },
  $I.named("EditItem", {
    description: "Change a stored item by hand, only on the version the person saw"
  })
) {}

/**
 * Changes a stored item that is on the version named, recording one `ItemEdited`; an edit that says what the item
 * already says records nothing.
 *
 * **Details**
 *
 * The checks run in this order, and the first that fails is the rejection: `NotPermitted` for a viewer;
 * `ItemNotFound` for a key that names another organization than the sender's, an item that is not stored (never
 * created, or removed by a take-back), or one another organization holds; `ItemChanged`, carrying the item as it is,
 * when the item is on another version than `expect`. The same record and aisle label as the item holds is asked
 * before the version, so the same edit sent again, after it was taken, writes nothing and is not refused.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Record an edit made on the version the item is on)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { Command, decide } from "@inventory/catalog-domain/Item/commands/EditItem.command"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: '{"sku":"BOLT"}', version: "v1" })
   * const command = Command.make({ organizationId: "org-1", sku: "BOLT", expect: "v1", fields: '{"sku":"BOLT","name":"Steel bolt"}', aisle: "A-12", version: "e1" })
   * const after = decide(command)(before).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.version // => "e1"
   * after[0]?.aisle // => "A-12"
   * ```
   */
  (
    cmd: Command
  ): (
    s: ItemState.State
  ) => Effect.Effect<ReadonlyArray<ItemEdited.Event>, NotPermitted | ItemNotFound | ItemChanged, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Record nothing for an edit the item already holds)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { Command, decide } from "@inventory/catalog-domain/Item/commands/EditItem.command"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: '{"sku":"BOLT"}', version: "e1", aisle: "A-12" })
   * const command = Command.make({ organizationId: "org-1", sku: "BOLT", expect: "v1", fields: '{"sku":"BOLT"}', aisle: "A-12", version: "e1" })
   * const after = decide(before, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after.length // => 0
   * ```
   */
  (
    s: ItemState.State,
    cmd: Command
  ): Effect.Effect<ReadonlyArray<ItemEdited.Event>, NotPermitted | ItemNotFound | ItemChanged, CurrentActor>
} = dual(
  2,
  Effect.fn("Item.EditItem")(function* (
    s: ItemState.State,
    cmd: Command
  ): Effect.fn.Return<ReadonlyArray<ItemEdited.Event>, NotPermitted | ItemNotFound | ItemChanged, CurrentActor> {
    const { actor, item } = yield* openStoredItem({ state: s, organizationId: cmd.organizationId })
    // The item already says what the edit says: the same edit sent again, which writes nothing.
    if (item.fields === cmd.fields && item.aisle === cmd.aisle && item.shelfCode === cmd.shelfCode) return []
    if (item.version !== cmd.expect) {
      return yield* ItemChanged.make({
        fields: item.fields,
        aisle: item.aisle,
        shelfCode: item.shelfCode,
        version: item.version
      })
    }
    return [
      ItemEdited.Event.make({
        fields: cmd.fields,
        aisle: cmd.aisle,
        shelfCode: cmd.shelfCode,
        version: cmd.version,
        by: actor.memberId
      })
    ]
  })
)
