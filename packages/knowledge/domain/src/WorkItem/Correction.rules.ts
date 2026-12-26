/**
 * Refutations remain effective even if a later correction refutes the replacement.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Eq from "effect/Equal"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"

import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import { Correction } from "@inventory/knowledge-contract/values/Correction.value"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"

import { matchesDependency } from "./Dependency.rules.ts"
import type { Published } from "./WorkItem.state.ts"
import { WorkItemState } from "./WorkItem.state.ts"
import type { Proposal } from "./values/Proposal.value.ts"
import { Proposer } from "./values/Proposer.value.ts"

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

const latest = (live: ReadonlyArray<Recorded>) =>
  A.match(live, { onEmpty: () => O.none<Recorded>(), onNonEmpty: (live) => O.some(latestClaim(live)) })

/**
 * Resolve the current dependency once per published history, including histories with no live claims.
 *
 * @category getters
 */
export const currentClaim = (versions: Published["versions"]) => latest(unrefuted(versions))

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
  readonly probes: Proposal["probes"]
}): boolean =>
  O.isNone(current)
  || current.value.state !== BlockerState.Enum.Blocked
  || A.some(probes, (p) => matchesDependency(current.value.reason)(p.probe))

const reserved = Reason.isAnyOf(["WaitsOnStep", "WaitsOnBenjamin"])

/**
 * Check a clearance at submission and again before publishing a pending claim.
 *
 * **Details**
 *
 * A refutation affects the named revision, the wait at its effective start and the current history. A probe must witness the proposed
 * reason and the blocker it replaces in each. A reserved wait requires the reviewer's own proposal.
 *
 * @category predicates
 */
export const eligibleClearance = ({
  state,
  claim,
  reviewer
}: {
  readonly state: WorkItemState
  readonly claim: Pick<Proposal, "reason" | "probes" | "state" | "correction" | "proposer" | "validFrom">
  readonly reviewer: O.Option<string>
}): boolean => {
  if (claim.state !== BlockerState.Enum.Cleared) return true
  const live = WorkItemState.guards.Published(state) ? unrefuted(state.versions) : A.empty<Recorded>()
  const atStart = A.filter(live, (v) => DateTime.isLessThanOrEqualTo(v.validFrom, claim.validFrom))
  const target = claim.correction.pipe(
    O.filter(Correction.guards.Refuted),
    O.flatMap((change) => A.findFirst(live, (v) => v.revision === change.refutes))
  )
  const blockers = A.filter(
    A.getSomes([latest(live), latest(atStart), target]),
    (v) => v.state === BlockerState.Enum.Blocked
  )
  const who = claim.proposer
  if (Proposer.guards.Person(who))
    return (
      O.contains(reviewer, who.memberId) || (!reserved(claim.reason) && !A.some(blockers, (v) => reserved(v.reason)))
    )
  return (
    A.some(claim.probes, (p) => matchesDependency(claim.reason)(p.probe))
    && A.every(blockers, (v) => Eq.equals(v.reason, claim.reason))
  )
}

/**
 * Distinguish an absent witness from a failed observation.
 *
 * @category predicates
 */
export const hasProbes = (probes: Proposal["probes"]): boolean => A.isReadonlyArrayNonEmpty(probes)

/**
 * A failed or unchecked probe prevents submission even when another holds.
 *
 * @category predicates
 */
export const allHold = (probes: Proposal["probes"]): boolean => A.every(probes, (p) => p.answer === "Holds")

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
