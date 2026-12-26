/**
 * One command of the item: what the item decides of it, and what it answers. Only the server sends it, for a row of a
 * confirmed import; no Api a browser reaches lists it.
 *
 * @packageDocumentation
 */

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
import { ItemNotFound, openItem } from "../Item.rejection.ts"
import * as ItemState from "../Item.state.ts"
import { replyOf } from "../ItemReply.rules.ts"
import type { Aisle } from "../ItemText.schema.ts"
import {
  ConfirmKey,
  Fields,
  OrganizationKey,
  SkuKey,
  SourcePart,
  SourceRow,
  Version,
  heldAisle
} from "../ItemText.schema.ts"
import * as ItemCreated from "../events/ItemCreated.event.ts"
import type { CreatedOn } from "../values/CreatedOn.value.ts"
import { createdOnField } from "../values/CreatedOn.value.ts"

/**
 * Whether the create made the item, or one was stored already
 *
 * **Details**
 *
 * What a create answers: the item was created, or one was stored under the SKU already and nothing changed.
 *
 * @see {@link Outcome.Encoded} for the input alternatives `"Created"` and `"AlreadyThere"`
 * @category models
 */
export const Outcome = LiteralKit(["Created", "AlreadyThere"]).pipe(
  $I.annotate("CreateItemOutcome", {
    description: "Whether the create made the item, or one was stored already"
  })
)
export type Outcome = typeof Outcome.Type
export declare namespace Outcome {
  /**
   * The `Outcome` shape as it is encoded.
   *
   * @see {@link Outcome} for the schema that distinguishes the cases `"Created"` and `"AlreadyThere"`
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
 * changes nothing, so a second import of the same file adds nothing; the reply says which happened. `createdOn` is
 * left out by an import's confirm; a create of an item that is older than its create gives the date it was stored on.
 *
 * @see {@link Command.Encoded} for what an import's confirm sends, with the aisle and the date optional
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
      part: SourcePart.pipe(S.annotateKey({ description: "Which item of that row it is; 0 when the row holds one" })),
      ...heldAisle(),
      ...createdOnField()
    },
    events: [ItemCreated.Event],
    rejects: [NotPermitted, ItemNotFound],
    reply: { outcome: Outcome }
  },
  $I.named("CreateItem", {
    description: "Create the item of a confirmed import's row, unless its SKU is stored already"
  })
) {}
export declare namespace Command {
  /**
   * The CreateItem payload, with the item's own date and aisle where the create gives them.
   *
   * @see {@link Command} for how the schema reads this input
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CreateItem"
    readonly organizationId: OrganizationKey.Encoded
    readonly sku: SkuKey.Encoded
    readonly fields: Fields.Encoded
    readonly version: Version.Encoded
    readonly importId: string
    readonly confirm: ConfirmKey.Encoded
    readonly row: SourceRow.Encoded
    readonly part: SourcePart.Encoded
    readonly aisle?: Aisle.Encoded
    readonly createdOn?: CreatedOn.Encoded
  }
}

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
   * **Example** (Create an absent SKU from a confirmed row)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Item/commands/CreateItem.command"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ItemState.Absent.make({})
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), organizationId: "org-1", sku: "BOLT", fields: '{"sku":"BOLT"}', version: "v1", confirm: "plan-1", row: 2, part: 0 })
   * const after = decide(command)(before).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.version // => "v1"
   * after[0]?.row // => 2
   * ```
   */
  (
    cmd: Command
  ): (s: ItemState.State) => Effect.Effect<ReadonlyArray<ItemCreated.Event>, NotPermitted | ItemNotFound, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Create an absent SKU from a confirmed row)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Item/commands/CreateItem.command"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ItemState.Absent.make({})
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), organizationId: "org-1", sku: "BOLT", fields: '{"sku":"BOLT"}', version: "v1", confirm: "plan-1", row: 2, part: 0 })
   * const after = decide(before, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.version // => "v1"
   * after[0]?.row // => 2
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
    const actor = yield* openItem({ state: s, organizationId: cmd.organizationId })
    // A second import of the same file adds nothing.
    if (ItemState.State.isAnyOf(["Stored"])(s)) return []
    return [
      ItemCreated.Event.make({
        organizationId: actor.organizationId,
        createdBy: actor.memberId,
        importId: cmd.importId,
        confirm: cmd.confirm,
        row: cmd.row,
        part: cmd.part,
        fields: cmd.fields,
        version: cmd.version,
        aisle: cmd.aisle,
        createdOn: cmd.createdOn
      })
    ]
  })
)

/**
 * What the create answers, from what it recorded: `Created`, or `AlreadyThere` when it recorded nothing.
 *
 * **Example** (Report an existing item when no create was recorded)
 *
 * ```ts
 * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
 * import { reply } from "@inventory/catalog-domain/Item/commands/CreateItem.command"
 *
 * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: '{"sku":"BOLT"}', version: "v1" })
 * const after = reply(before, [])
 *
 * after.outcome // => "AlreadyThere"
 * ```
 *
 * @category getters
 */
export const reply = replyOf<Outcome>({ recorded: "Created", kept: "AlreadyThere" })
