/**
 * How many imports and take-backs have finished with an organization's items, kept per organization and pushed live to
 * every open Items page of it, so each page reads its rows again once per finished import or take-back.
 *
 * **Details**
 *
 * It counts `ItemsWritten` and `ItemsTakenBack`, never the presses before them (`ImportConfirmed`, `ImportTakenBack`).
 * The walk of the items sends each of the two only after `ItemRows` has written every row of its last piece, so whoever
 * reads the items at the new count reads the finished rows. An edit of one item is no input of it.
 *
 * Both events are the import's, and neither names an organization: the key is read from the import's own state, which
 * `ImportStatus` carries beside each event it applies.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { OrganizationKey } from "../Item/ItemText.schema.ts"
import { $I } from "../internal/identity.ts"
import { NotPermitted } from "./Import.rejection.ts"
import * as ImportState from "./Import.state.ts"
import { mayRead } from "./ImportReader.rules.ts"
import { ImportStatus } from "./ImportStatus.view.ts"

/**
 * How many imports and take-backs have finished with an organization's items
 *
 * **Details**
 *
 * The count only grows. A page compares it with the count it last saw: a different one means the items changed since,
 * however many changes it missed.
 *
 * @see {@link ItemsSettledState.Encoded} for the `settled` field
 * @category models
 */
export class ItemsSettledState extends S.Opaque<ItemsSettledState, { readonly brand: unique symbol }>()(
  S.Struct({
    settled: S.Natural.pipe(
      S.annotateKey({ description: "How many imports and take-backs have written or removed their last item" })
    )
  }).pipe(
    $I.annotate("ItemsSettledState", {
      description: "How many imports and take-backs have finished with an organization's items"
    })
  )
) {
  /**
   * Count one more finished import or take-back.
   *
   * **Example** (Count the first finished import)
   *
   * ```ts
   * import { ItemsSettledState } from "@inventory/catalog-domain/Import/ItemsSettled.view"
   *
   * ItemsSettledState.countOne(ItemsSettledState.make({ settled: 0 })).settled // => 1
   * ```
   */
  static readonly countOne = (s: ItemsSettledState): ItemsSettledState =>
    ItemsSettledState.make({ settled: s.settled + 1 })
}
export declare namespace ItemsSettledState {
  /**
   * The count sent to a member who follows it.
   *
   * @see {@link ItemsSettledState} for the schema that checks the `settled` field
   * @category models
   */
  export interface Encoded {
    readonly settled: number
  }
}

/** The organization of the import an event came from, read from the import's state after it; no key for none. */
const organizationOfSource = (routing: { readonly state: ImportState.State | null }): string | undefined =>
  P.isNull(routing.state) || ImportState.guards.Unstaged(routing.state) ? undefined : routing.state.organizationId

/**
 * How many imports and take-backs have finished with an organization's items, for its open Items pages to follow
 *
 * **Details**
 *
 * One instance per organization. It moves once per confirmed import, when its last item is written, and once per
 * take-back, when its last item is removed or put back. A repeat of either records no event, so it is not counted.
 *
 * **Gotchas**
 *
 * An import staged before the model records neither event, so it is never counted: its items are written with the
 * confirm itself.
 *
 * @category models
 */
export class ItemsSettled extends Domain.View(
  "ItemsSettled",
  {
    from: [ImportStatus],
    key: OrganizationKey,
    keyOf: {
      ItemsWritten: organizationOfSource,
      ItemsTakenBack: organizationOfSource
    },
    middleware: [Session],
    rejects: [NotPermitted, StorageUnavailable],
    state: ItemsSettledState,
    initial: ItemsSettledState.make({ settled: 0 }),
    evolve: {
      ItemsWritten: ItemsSettledState.countOne,
      ItemsTakenBack: ItemsSettledState.countOne
    },
    version: 0
  },
  $I.named("ItemsSettled", {
    description:
      "How many imports and take-backs have finished with an organization's items, for its open Items pages to follow"
  })
) {}

/**
 * Who may read a key of `ItemsSettled`: a member of the organization the key is, whatever their role, while the
 * organization's record still holds them. Anybody else is refused `NotPermitted`, on every read and on every change
 * while they watch, whether or not the organization ever imported anything, so the answer tells nothing of it. The
 * member record is read through the kernel's `SessionLookup`, resolved when the Layer is built, since `validate` may
 * read only what the middleware provides.
 *
 * @category layers
 */
export const ItemsSettledLive = ItemsSettled.toLayer(
  Effect.gen(function* () {
    const sessions = yield* SessionLookup
    return Effect.fn("ItemsSettled.validate")(function* (request): Effect.fn.Return<
      void,
      NotPermitted | StorageUnavailable,
      CurrentActor
    > {
      const actor = yield* CurrentActor
      const allowed = yield* mayRead({ organization: O.some(request.key), actor, sessions })
      if (!allowed) return yield* NotPermitted.make({ required: "viewer" })
    })
  })
)
