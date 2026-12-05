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

import { Invariant } from "@inventory/kernel/Invariant"

import type { ItemRowWrite } from "./values/ItemRowWrite.value.ts"
import { isOfOrganization, itemOfWrite } from "./values/ItemRowWrite.value.ts"

/**
 * Goes on when every write of a batch is the organization's, and dies naming the first that is not.
 *
 * **Details**
 *
 * A write of another organization's item in a batch is a routing defect, not a refusal a person can act on, so none
 * of the batch is made: the D1 store and its in-memory twin both check it first.
 *
 * @category predicates
 */
export const onlyOfOrganization: {
  /**
   * Data-last: the organization first, for a pipe.
   */
  (organizationId: string): (self: ReadonlyArray<ItemRowWrite>) => Effect.Effect<void>
  /**
   * Data-first: the writes and the organization they were handed under.
   */
  (self: ReadonlyArray<ItemRowWrite>, organizationId: string): Effect.Effect<void>
} = dual(2, (self: ReadonlyArray<ItemRowWrite>, organizationId: string): Effect.Effect<void> => {
  const stray = A.findFirst(self, (w) => !isOfOrganization(w, organizationId))
  return O.isSome(stray)
    ? Effect.die(Invariant.make({ message: `ItemRows handed ${itemOfWrite(stray.value)} under ${organizationId}` }))
    : Effect.void
})
