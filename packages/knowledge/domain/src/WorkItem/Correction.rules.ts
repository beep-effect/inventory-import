/**
 * Refutations remain effective even if a later correction refutes the replacement.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as HashSet from "effect/HashSet"
import * as Order from "effect/Order"

import { Correction } from "@inventory/knowledge-contract/values/Correction.value"

import type { Published } from "./WorkItem.state.ts"

type Recorded = Published["versions"][number]

const byStart = Order.combine(
  Order.mapInput(DateTime.Order, (version: Recorded) => version.validFrom),
  Order.mapInput(Order.Number, (version: Recorded) => version.revision)
)

/**
 * Pick the latest effective claim, breaking ties by publication revision.
 *
 * @category getters
 */
export const latestClaim = (versions: A.NonEmptyReadonlyArray<Recorded>) => A.max(versions, byStart)

/**
 * Keep revisions that no recorded correction in this history has refuted.
 *
 * @category getters
 */
export const unrefuted = (versions: ReadonlyArray<Recorded>) => {
  const corrections = A.getSomes(A.map(versions, (v) => v.correction))
  const targets = HashSet.fromIterable(A.map(A.filter(corrections, Correction.guards.Refuted), (c) => c.refutes))
  return A.filter(versions, (v) => !HashSet.has(targets, v.revision))
}
