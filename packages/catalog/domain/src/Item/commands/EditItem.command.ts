/**
 * One command of the item: the rejection only it returns, and what the item decides of it. A member sends it,
 * for a change a person made to one item by hand.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import { dual } from "effect/Function"
import type * as LogLevel from "effect/LogLevel"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { commandText } from "../../CommandText.rules.ts"
import { NotPermitted } from "../../Import/Import.rejection.ts"
import { $I } from "../../internal/identity.ts"
import { ItemNotFound, openStoredItem } from "../Item.rejection.ts"
import * as ItemState from "../Item.state.ts"
import { canMergeItemValues, editVersion, mergeItemValues, sameItemValues } from "../ItemEdit.rules.ts"
import { Aisle, Fields, OrganizationKey, SkuKey, Version } from "../ItemText.schema.ts"
import * as ItemEdited from "../events/ItemEdited.event.ts"
import type { ItemEvent } from "../events/ItemEvent.union.ts"
import { EditAudit } from "../values/EditAudit.value.ts"
import { ItemValues } from "../values/ItemValues.value.ts"

/**
 * The stored item changed or cannot accept this edit under the current write rules
 *
 * **Details**
 *
 * It carries the item as it is now (`fields`, `aisle` and `version`), so the sender can show it and the person can
 * make the change again on what is there, instead of writing over a change they did not see.
 *
 * @see {@link ItemChanged.Encoded} for the refusal as the sender receives it, with the item as it is now
 * @category errors
 */
export class ItemChanged extends Domain.Rejection(
  "ItemChanged",
  {
    fields: Fields.pipe(S.annotateKey({ description: "The record the item holds now, as one text" })),
    aisle: Aisle.pipe(S.annotateKey({ description: "Where on the floor it is kept now; empty for nowhere said" })),
    version: Version.pipe(S.annotateKey({ description: "The version the item has now" }))
  },
  $I.named("ItemChanged", {
    description: "The stored item changed or cannot accept this edit under the current write rules",
    httpApiStatus: 409
  })
) {
  /**
   * A refusal: one Warn line naming who was refused what, with no stack (the error standard). A field, not a getter:
   * the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Warn"
  /** Recognize the version conflict returned by the member command. */
  static readonly is = S.is(this)
}

export declare namespace ItemChanged {
  /**
   * The current record returned with a version conflict.
   *
   * @see {@link ItemChanged} for how the schema reads this input
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ItemChanged"
    readonly fields: Fields.Encoded
    readonly aisle: Aisle.Encoded
    readonly version: Version.Encoded
  }
}

/**
 * Change a stored item by hand, only on the version the person saw
 *
 * **Details**
 *
 * `values` carries only the editable part of the record. The aisle label is kept beside it, empty for none.
 * `expect` names the version the person saw and the reply names the resulting version.
 *
 * @see {@link Command.Encoded} for what the Items page sends: the editable values as JSON and the aisle label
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
      values: Fields.pipe(
        commandText(ItemValues.FromJson),
        S.annotateKey({ description: "The ten editable values as JSON" })
      ),
      aisle: S.Trim.pipe(
        S.decodeTo(Aisle),
        S.annotateKey({ description: "Where on the floor it is kept; empty for nowhere said" })
      )
    },
    events: [ItemEdited.Event],
    reply: {
      version: Version.annotateKey({ description: "The version after the decision, unchanged for a retry" }),
      wrote: S.Boolean.annotateKey({ description: "Whether this decision recorded an edit" })
    },
    rejects: [NotPermitted, ItemNotFound, ItemChanged]
  },
  $I.named("EditItem", {
    description: "Change a stored item by hand, only on the version the person saw"
  })
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace Command {
  /**
   * An edit as a member sends it.
   *
   * @see {@link Command} for how the schema reads this input
   * @category models
   */
  export interface Encoded {
    readonly _tag: "EditItem"
    readonly organizationId: OrganizationKey.Encoded
    readonly sku: SkuKey.Encoded
    readonly expect: Version.Encoded
    readonly values: string
    readonly aisle: Aisle.Encoded
  }
}

/**
 * Changes a stored item that is on the version named, recording one `ItemEdited`; an edit that says what the item
 * already says records nothing.
 *
 * **Details**
 *
 * The checks run in this order, and the first that fails is the rejection: `NotPermitted` for a viewer;
 * `ItemNotFound` for a key that names another organization than the sender's, an item that is not stored (never
 * created, or removed by a take-back), or one another organization holds; `ItemChanged`, carrying the item as it is,
 * when its version differs from `expect` or the merged record cannot be written. The record and aisle are compared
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
   * const values = '{"name":"Steel bolt","description":null,"category":"Components","uom":"EA","unitCost":"1","quantityOnHand":4,"reorderPoint":null,"stocking":{"kind":"Active"},"lotTracked":false,"firstReceivedOn":null}'
   * const fields = '{"sku":"BLT-0042","tags":[],"dimensions":null,"vendors":[],"name":"Steel bolt","description":null,"category":"Components","uom":"EA","unitCost":"1","quantityOnHand":4,"reorderPoint":null,"stocking":{"kind":"Active"},"lotTracked":false,"firstReceivedOn":null}'
   * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields, version: "v1" })
   * const command = Command.make({ organizationId: "org-1", sku: "BLT-0042", expect: "v1", values, aisle: "A-12" })
   * const after = decide(command, { commandId: "press", version: 1 })(before).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.version // => "edit/press@1"
   * after[0]?.aisle // => "A-12"
   * ```
   */
  (
    cmd: Command,
    context: { readonly commandId: string; readonly version: number }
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
   * const values = '{"name":"Steel bolt","description":null,"category":"Components","uom":"EA","unitCost":"1","quantityOnHand":4,"reorderPoint":null,"stocking":{"kind":"Active"},"lotTracked":false,"firstReceivedOn":null}'
   * const fields = '{"sku":"BLT-0042","tags":[],"dimensions":null,"vendors":[],"name":"Steel bolt","description":null,"category":"Components","uom":"EA","unitCost":"1","quantityOnHand":4,"reorderPoint":null,"stocking":{"kind":"Active"},"lotTracked":false,"firstReceivedOn":null}'
   * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields, version: "e1", aisle: "A-12" })
   * const command = Command.make({ organizationId: "org-1", sku: "BLT-0042", expect: "v1", values, aisle: "A-12" })
   * const after = decide(before, command, { commandId: "retry", version: 2 }).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after.length // => 0
   * ```
   */
  (
    s: ItemState.State,
    cmd: Command,
    context: { readonly commandId: string; readonly version: number }
  ): Effect.Effect<ReadonlyArray<ItemEdited.Event>, NotPermitted | ItemNotFound | ItemChanged, CurrentActor>
} = dual(
  3,
  Effect.fn("Item.EditItem")(function* (
    s: ItemState.State,
    cmd: Command,
    context: { readonly commandId: string; readonly version: number }
  ): Effect.fn.Return<ReadonlyArray<ItemEdited.Event>, NotPermitted | ItemNotFound | ItemChanged, CurrentActor> {
    const { actor, item } = yield* openStoredItem({ state: s, organizationId: cmd.organizationId })
    // The item already says what the edit says: the same edit sent again, which writes nothing.
    const input = { fields: item.fields, values: cmd.values }
    if (item.aisle === cmd.aisle && sameItemValues(input)) return []
    const conflict = () => ItemChanged.make({ fields: item.fields, aisle: item.aisle, version: item.version })
    if (item.version !== cmd.expect) return yield* conflict()
    // A legacy record may be readable but no longer writable. Return it intact for reconciliation.
    if (!canMergeItemValues(input)) return yield* conflict()
    const fields = mergeItemValues(input)
    return [
      ItemEdited.Event.make({
        fields,
        aisle: cmd.aisle,
        version: editVersion(context),
        by: actor.memberId,
        audit: O.some(EditAudit.make({ operator: actor.operator }))
      })
    ]
  })
)

/**
 * Answer from the folded state, including when a stale but identical edit recorded nothing.
 * Only a stored item accepts an edit. The other states are unreachable on a successful send.
 *
 * @category combinators
 */
export const reply: {
  /**
   * Data-last. Read the reply from the state after the decision.
   *
   * **Example** (Answer an unchanged edit)
   *
   * ```ts
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   * import { reply } from "@inventory/catalog-domain/Item/commands/EditItem.command"
   *
   * const state = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: "BOLT-01|Bolt", version: "v1" })
   * reply([])(state).version // => "v1"
   * ```
   */
  (events: ReadonlyArray<ItemEvent>): (state: ItemState.State) => { readonly version: string; readonly wrote: boolean }
  /**
   * Data-first. Read the reply from the state after the decision.
   *
   * **Example** (Answer an unchanged edit)
   *
   * ```ts
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   * import { reply } from "@inventory/catalog-domain/Item/commands/EditItem.command"
   *
   * const state = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: "BOLT-01|Bolt", version: "v1" })
   * reply(state, []).wrote // => false
   * ```
   */
  (state: ItemState.State, events: ReadonlyArray<ItemEvent>): { readonly version: string; readonly wrote: boolean }
} = dual(2, (state: ItemState.State, events: ReadonlyArray<ItemEvent>) => ({
  version: ItemState.guards.Stored(state) ? state.version : "absent",
  wrote: A.isReadonlyArrayNonEmpty(events)
}))
