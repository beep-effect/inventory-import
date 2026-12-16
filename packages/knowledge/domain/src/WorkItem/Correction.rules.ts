/**
 * Refutations remain effective even if a later correction refutes the replacement.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"

import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import { Correction } from "@inventory/knowledge-contract/values/Correction.value"
import type { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"

import { matchesDependency } from "./Dependency.rules.ts"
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

/**
 * Resolve the current dependency once per published history, including histories with no live claims.
 *
 * @category getters
 */
export const currentClaim = (versions: Published["versions"]) =>
  A.match(unrefuted(versions), { onEmpty: () => O.none<Recorded>(), onNonEmpty: (live) => O.some(latestClaim(live)) })

/**
 * A probe must address the current blocker when one exists.
 *
 * @category predicates
 */
export const targetsBlocker = ({
  current,
  probes
}: {
  readonly current: O.Option<Recorded>
  readonly probes: ReadonlyArray<ProbeResult>
}): boolean =>
  O.isNone(current)
  || current.value.state !== BlockerState.Enum.Blocked
  || A.some(probes, (p) => matchesDependency(current.value.reason)(p.probe))

/**
 * Distinguish an absent witness from a failed observation.
 *
 * @category predicates
 */
export const hasProbes = (probes: ReadonlyArray<ProbeResult>): boolean => A.isReadonlyArrayNonEmpty(probes)

/**
 * A failed or unchecked probe prevents submission even when another holds.
 *
 * @category predicates
 */
export const allHold = (probes: ReadonlyArray<ProbeResult>): boolean => A.every(probes, (p) => p.answer === "Holds")

/**
 * A change must start after the current claim.
 *
 * @category predicates
 */
export const startsTooEarly = ({
  current,
  start
}: {
  readonly current: O.Option<Recorded>
  readonly start: DateTime.Utc
}): boolean => O.exists(current, (v) => DateTime.isLessThanOrEqualTo(start, v.validFrom))

/**
 * Only a live revision may be refuted.
 *
 * @category predicates
 */
export const canRefute = ({
  versions,
  revision
}: {
  readonly versions: Published["versions"]
  readonly revision: Recorded["revision"]
}): boolean => A.some(unrefuted(versions), (v) => v.revision === revision)
