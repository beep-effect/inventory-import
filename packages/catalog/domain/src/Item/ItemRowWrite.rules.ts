/**
 * The routing check every store of item rows makes before it writes: a batch handed under one organization holds only
 * that organization's writes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { nameUuidOf } from "@beep/text/NameUuid"

import { ActivityId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"

import type { ItemRowWrite } from "./values/ItemRowWrite.value.ts"
import { isOfOrganization, itemOfWrite } from "./values/ItemRowWrite.value.ts"

/**
 * The same Activity id for every delivery of one edit, even after a projection rebuild.
 *
 * @category converting
 */
export const editLineId = ({ item, place }: ItemRowWrite.Edited): O.Option<ActivityId> =>
  O.map(nameUuidOf(`ItemRows:${item}:${place.stream}:${place.seq}`), (id) => ActivityId.make(id))

/**
 * Goes on when every write of a batch is the organization's, and dies naming the first that is not.
 *
 * **Details**
 *
 * A write of another organization's item in a batch is a routing defect, not a refusal a person can act on, so none
 * of the batch is made: the D1 store and its in-memory twin both check it first.
 *
 * @category programs
 */
export const onlyOfOrganization: {
  /**
   * Data-last: the organization first, for a pipe.
   *
   * **Example** (Going on with a batch of the organization's own writes)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
   * import { WritePlace } from "@inventory/kernel/EventPlace"
   * import { onlyOfOrganization } from "@inventory/catalog-domain/Item/ItemRowWrite.rules"
   *
   * const removal = ItemRowWrite.cases.Removed.make({
   *   place: WritePlace.make({ stream: "Item/org-1/BOLT", seq: 2 }),
   *   item: "org-1/BOLT"
   * })
   *
   * await Effect.runPromise(pipe([removal], onlyOfOrganization("org-1")))
   * // => undefined
   * ```
   */
  (organizationId: string): (self: ReadonlyArray<ItemRowWrite>) => Effect.Effect<void>
  /**
   * Data-first: the writes and the organization they were handed under.
   *
   * **Example** (Dying on a write of another organization)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Exit from "effect/Exit"
   * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
   * import { WritePlace } from "@inventory/kernel/EventPlace"
   * import { onlyOfOrganization } from "@inventory/catalog-domain/Item/ItemRowWrite.rules"
   *
   * const removal = ItemRowWrite.cases.Removed.make({
   *   place: WritePlace.make({ stream: "Item/org-1/BOLT", seq: 2 }),
   *   item: "org-1/BOLT"
   * })
   *
   * Exit.isFailure(await Effect.runPromiseExit(onlyOfOrganization([removal], "org-2")))
   * // => true
   * ```
   */
  (self: ReadonlyArray<ItemRowWrite>, organizationId: string): Effect.Effect<void>
} = dual(2, (self: ReadonlyArray<ItemRowWrite>, organizationId: string): Effect.Effect<void> => {
  const stray = A.findFirst(self, (w) => !isOfOrganization(w, organizationId))
  return O.isSome(stray)
    ? Effect.die(Invariant.make({ message: `ItemRows handed ${itemOfWrite(stray.value)} under ${organizationId}` }))
    : Effect.void
})
