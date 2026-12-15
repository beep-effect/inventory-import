/**
 * Immutable append-prefix validation, explicit supersession intervals and derivation closure over a claim log.
 *
 * **Details**
 *
 * A log is an append-only list of claim projections. Each append is checked against its whole accepted prefix, a
 * claim's knowledge interval ends only at its explicit superseder, and a derivation whose parents are all retracted
 * is flagged transitively.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Eq from "effect/Equal"
import { constTrue, dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { ValidTime } from "./Claim/ClaimModel.ts"
import type { ClaimId } from "./ClaimCore.schema.ts"
import type { ClaimLogEntry } from "./ClaimLog.schema.ts"
import { AppendResult, ClaimKnowledgeInterval, ClaimLogViolation } from "./ClaimLog.schema.ts"

const V = ClaimLogViolation.cases

type Partition = HashMap.HashMap<string, ReadonlyArray<ClaimLogEntry>>

type Partitions = HashMap.HashMap<ClaimLogEntry["scope"], Partition>

const listOf = <Item>(found: O.Option<ReadonlyArray<Item>>): ReadonlyArray<Item> => found.pipe(A.fromOption, A.flatten)

const setOf = <Item>(found: O.Option<HashSet.HashSet<Item>>): HashSet.HashSet<Item> =>
  HashSet.fromIterable(A.flatMap(A.fromOption(found), (items) => A.fromIterable(items)))

const partitionOrEmpty = (found: O.Option<Partition>): Partition =>
  HashMap.fromIterable(A.flatMap(A.fromOption(found), (partition) => A.fromIterable(partition)))

const samePartition: {
  (right: ClaimLogEntry): (left: ClaimLogEntry) => boolean
  (left: ClaimLogEntry, right: ClaimLogEntry): boolean
} = dual(
  2,
  (left: ClaimLogEntry, right: ClaimLogEntry): boolean =>
    Eq.equals(left.scope, right.scope) && Eq.equals(left.logicalKey, right.logicalKey)
)

const startsBefore: {
  (end: O.Option<DateTime.Utc>): (start: DateTime.Utc) => boolean
  (start: DateTime.Utc, end: O.Option<DateTime.Utc>): boolean
} = dual(2, (start: DateTime.Utc, end: O.Option<DateTime.Utc>): boolean =>
  O.match(end, { onNone: constTrue, onSome: (upper) => DateTime.isLessThan(start, upper) })
)

const validOverlap: {
  (right: ClaimLogEntry): (left: ClaimLogEntry) => boolean
  (left: ClaimLogEntry, right: ClaimLogEntry): boolean
} = dual(
  2,
  (left: ClaimLogEntry, right: ClaimLogEntry): boolean =>
    ValidTime.guards.Interval(left.valid) &&
    ValidTime.guards.Interval(right.valid) &&
    startsBefore(left.valid.validFrom, right.valid.validTo) &&
    startsBefore(right.valid.validFrom, left.valid.validTo)
)

interface PrefixView {
  readonly get: (claim: ClaimId) => O.Option<ClaimLogEntry>
  readonly last: O.Option<ClaimLogEntry>
  readonly superseders: (claim: ClaimId) => HashSet.HashSet<ClaimId>
  readonly isSuperseded: (claim: ClaimId) => boolean
  readonly current: (entry: ClaimLogEntry) => ReadonlyArray<ClaimLogEntry>
}

const scannedPrefix = (log: ReadonlyArray<ClaimLogEntry>): PrefixView => {
  const byClaim = HashMap.fromIterable(A.map(log, (row): readonly [ClaimId, ClaimLogEntry] => [row.claim, row]))
  const superseded = HashSet.fromIterable(A.getSomes(A.map(log, (row) => row.supersedes)))
  return {
    get: (claim) => HashMap.get(byClaim, claim),
    last: A.last(log),
    superseders: (claim) =>
      HashSet.fromIterable(
        A.map(
          A.filter(log, (row) => O.contains(row.supersedes, claim)),
          (row) => row.claim
        )
      ),
    isSuperseded: (claim) => HashSet.has(superseded, claim),
    current: (entry) => A.filter(log, (row) => !HashSet.has(superseded, row.claim) && samePartition(row, entry))
  }
}

interface PrefixIndex {
  readonly last: O.Option<ClaimLogEntry>
  readonly byClaim: HashMap.HashMap<ClaimId, ClaimLogEntry>
  readonly superseders: HashMap.HashMap<ClaimId, HashSet.HashSet<ClaimId>>
  readonly intervals: Partitions
}

const emptyIndex = (): PrefixIndex => ({
  last: O.none(),
  byClaim: HashMap.empty(),
  superseders: HashMap.empty(),
  intervals: HashMap.empty()
})

const currentIntervals: {
  (entry: ClaimLogEntry): (intervals: Partitions) => ReadonlyArray<ClaimLogEntry>
  (intervals: Partitions, entry: ClaimLogEntry): ReadonlyArray<ClaimLogEntry>
} = dual(2, (intervals: Partitions, entry: ClaimLogEntry): ReadonlyArray<ClaimLogEntry> =>
  intervals.pipe(HashMap.get(entry.scope), partitionOrEmpty, HashMap.get(entry.logicalKey), listOf)
)

const indexedPrefix = (index: PrefixIndex): PrefixView => ({
  get: (claim) => HashMap.get(index.byClaim, claim),
  last: index.last,
  superseders: (claim) => index.superseders.pipe(HashMap.get(claim), setOf),
  isSuperseded: (claim) => HashMap.has(index.superseders, claim),
  current: (entry) => currentIntervals(index.intervals, entry)
})

const accept: {
  (entry: ClaimLogEntry): (index: PrefixIndex) => PrefixIndex
  (index: PrefixIndex, entry: ClaimLogEntry): PrefixIndex
} = dual(2, (index: PrefixIndex, entry: ClaimLogEntry): PrefixIndex => {
  const kept = index.intervals.pipe(
    currentIntervals(entry),
    A.filter((row) => !O.contains(entry.supersedes, row.claim))
  )
  return {
    last: O.some(entry),
    byClaim: HashMap.set(index.byClaim, entry.claim, entry),
    superseders: O.match(entry.supersedes, {
      onNone: () => index.superseders,
      onSome: (superseded) =>
        HashMap.set(
          index.superseders,
          superseded,
          HashSet.add(indexedPrefix(index).superseders(superseded), entry.claim)
        )
    }),
    intervals: HashMap.set(
      index.intervals,
      entry.scope,
      HashMap.set(
        index.intervals.pipe(HashMap.get(entry.scope), partitionOrEmpty),
        entry.logicalKey,
        ValidTime.guards.Interval(entry.valid) ? A.append(kept, entry) : kept
      )
    )
  }
})

const supersessionViolations: {
  (entry: ClaimLogEntry): (prefix: PrefixView) => ReadonlyArray<ClaimLogViolation>
  (prefix: PrefixView, entry: ClaimLogEntry): ReadonlyArray<ClaimLogViolation>
} = dual(2, (prefix: PrefixView, entry: ClaimLogEntry): ReadonlyArray<ClaimLogViolation> =>
  O.match(entry.supersedes, {
    onNone: () => A.empty<ClaimLogViolation>(),
    onSome: (superseded) => {
      const prior: ReadonlyArray<ClaimLogViolation> = O.match(prefix.get(superseded), {
        onNone: () => [
          Eq.equals(entry.claim, superseded)
            ? V.PredecessorNotEarlier.make({ claim: entry.claim, superseded })
            : V.SupersededMissing.make({ claim: entry.claim, superseded })
        ],
        onSome: (row) => [
          ...(samePartition(entry, row) ? [] : [V.SupersededAcrossPartitions.make({ claim: entry.claim, superseded })]),
          ...(DateTime.isLessThan(entry.knowledgeStart, row.knowledgeStart)
            ? [V.StartsBeforeSuperseded.make({ claim: entry.claim, superseded })]
            : [])
        ]
      })
      const superseders = prefix.superseders(superseded)
      return HashSet.isEmpty(superseders)
        ? prior
        : A.append(prior, V.SupersessionFork.make({ superseded, superseders: HashSet.add(superseders, entry.claim) }))
    }
  })
)

const parentViolations: {
  (entry: ClaimLogEntry): (prefix: PrefixView) => ReadonlyArray<ClaimLogViolation>
  (prefix: PrefixView, entry: ClaimLogEntry): ReadonlyArray<ClaimLogViolation>
} = dual(2, (prefix: PrefixView, entry: ClaimLogEntry): ReadonlyArray<ClaimLogViolation> =>
  A.flatMap(A.fromIterable(entry.derivedFrom), (parent): ReadonlyArray<ClaimLogViolation> =>
    O.match(prefix.get(parent), {
      onNone: () => [V.ParentMissing.make({ claim: entry.claim, parent })],
      onSome: (row) =>
        DateTime.isGreaterThan(row.knowledgeStart, entry.knowledgeStart)
          ? [V.ParentStartsLater.make({ claim: entry.claim, parent })]
          : []
    })
  )
)

const overlapViolations: {
  (entry: ClaimLogEntry): (prefix: PrefixView) => ReadonlyArray<ClaimLogViolation>
  (prefix: PrefixView, entry: ClaimLogEntry): ReadonlyArray<ClaimLogViolation>
} = dual(2, (prefix: PrefixView, entry: ClaimLogEntry): ReadonlyArray<ClaimLogViolation> =>
  prefix.isSuperseded(entry.claim) || O.contains(entry.supersedes, entry.claim)
    ? []
    : A.map(
        A.filter(prefix.current(entry), (row) => !O.contains(entry.supersedes, row.claim) && validOverlap(row, entry)),
        (row) => V.ValidTimeOverlap.make({ left: row.claim, right: entry.claim })
      )
)

const appendViolations: {
  (entry: ClaimLogEntry): (prefix: PrefixView) => ReadonlyArray<ClaimLogViolation>
  (prefix: PrefixView, entry: ClaimLogEntry): ReadonlyArray<ClaimLogViolation>
} = dual(2, (prefix: PrefixView, entry: ClaimLogEntry): ReadonlyArray<ClaimLogViolation> => {
  if (O.isSome(prefix.get(entry.claim))) return [V.DuplicateId.make({ claim: entry.claim })]
  const regression = A.getSomes([
    O.flatMap(prefix.last, (row) =>
      DateTime.isLessThan(entry.knowledgeStart, row.knowledgeStart)
        ? O.some(V.KnowledgeStartRegression.make({ claim: entry.claim, previous: row.claim }))
        : O.none()
    ),
    DateTime.isLessThan(entry.knowledgeStart, entry.generatedAt)
      ? O.some(V.StartsBeforeGeneration.make({ claim: entry.claim }))
      : O.none()
  ])
  return [
    ...regression,
    ...supersessionViolations(prefix, entry),
    ...parentViolations(prefix, entry),
    ...overlapViolations(prefix, entry)
  ]
})

/**
 * Validate one append against its entire already accepted prefix.
 *
 * **Details**
 *
 * A lawful append is `Appended` with the extended log. Any violation is `Refused`, with the original log and every
 * violation in a stable order.
 *
 * @category combinators
 */
export const appendProjection: {
  /**
   * Data-last: the entry first, giving a function over the log.
   *
   * **Example** (Appending in a pipe)
   *
   * ```ts
   * import { ClaimId } from "@beep/epistemics/ClaimCoreSchema"
   * import { appendProjection } from "@beep/epistemics/ClaimLog"
   * import { ClaimLogEntry } from "@beep/epistemics/ClaimLogSchema"
   * import * as DateTime from "effect/DateTime"
   * import { pipe } from "effect/Function"
   * import * as HashSet from "effect/HashSet"
   * import * as O from "effect/Option"
   * import * as Str from "effect/String"
   *
   * const entry = ClaimLogEntry.make({
   *   claim: ClaimId.make(`sha256:${Str.repeat(64)("a")}`),
   *   scope: "fixture",
   *   logicalKey: "subject:1",
   *   supersedes: O.none(),
   *   derivedFrom: HashSet.empty(),
   *   knowledgeStart: DateTime.makeUnsafe(10),
   *   generatedAt: DateTime.makeUnsafe(0),
   *   valid: { _tag: "Unknown" }
   * })
   * pipe([], appendProjection(entry))._tag // => "Appended"
   * ```
   */
  (other: ClaimLogEntry): (self: ReadonlyArray<ClaimLogEntry>) => AppendResult
  /**
   * Data-first: the log and the entry.
   *
   * **Example** (Appending a first entry to an empty log)
   *
   * ```ts
   * import { ClaimId } from "@beep/epistemics/ClaimCoreSchema"
   * import { appendProjection } from "@beep/epistemics/ClaimLog"
   * import { ClaimLogEntry } from "@beep/epistemics/ClaimLogSchema"
   * import * as DateTime from "effect/DateTime"
   * import * as HashSet from "effect/HashSet"
   * import * as O from "effect/Option"
   * import * as Str from "effect/String"
   *
   * const entry = ClaimLogEntry.make({
   *   claim: ClaimId.make(`sha256:${Str.repeat(64)("a")}`),
   *   scope: "fixture",
   *   logicalKey: "subject:1",
   *   supersedes: O.none(),
   *   derivedFrom: HashSet.empty(),
   *   knowledgeStart: DateTime.makeUnsafe(10),
   *   generatedAt: DateTime.makeUnsafe(0),
   *   valid: { _tag: "Unknown" }
   * })
   * appendProjection([], entry)._tag // => "Appended"
   * ```
   */
  (self: ReadonlyArray<ClaimLogEntry>, other: ClaimLogEntry): AppendResult
} = dual(2, (log: ReadonlyArray<ClaimLogEntry>, entry: ClaimLogEntry): AppendResult =>
  A.match(appendViolations(scannedPrefix(log), entry), {
    onEmpty: () => AppendResult.cases.Appended.make({ log: A.append(log, entry) }),
    onNonEmpty: (violations) => AppendResult.cases.Refused.make({ log, violations })
  })
)

/**
 * Every violation of a whole log, folding its accepted prefixes so a future superseder cannot hide a historical
 * overlap.
 *
 * **Details**
 *
 * A refused entry is left out of the prefix the later entries are checked against. A predecessor named before it
 * appears is reported as `PredecessorNotEarlier`, not as missing.
 *
 * **Example** (Checking an empty history)
 *
 * ```ts
 * import { checkClaimLog } from "@beep/epistemics/ClaimLog"
 *
 * checkClaimLog([]).length // => 0
 * ```
 *
 * @category getters
 */
export const checkClaimLog = (log: ReadonlyArray<ClaimLogEntry>): ReadonlyArray<ClaimLogViolation> => {
  const positions = A.reduce(log, HashMap.empty<ClaimId, number>(), (index, entry, at) =>
    HashMap.has(index, entry.claim) ? index : HashMap.set(index, entry.claim, at)
  )
  const folded = A.reduce(log, { index: emptyIndex(), violations: A.empty<ClaimLogViolation>() }, (state, entry, at) =>
    A.match(appendViolations(indexedPrefix(state.index), entry), {
      onEmpty: () => ({ index: accept(state.index, entry), violations: state.violations }),
      onNonEmpty: (refused) => ({
        index: state.index,
        violations: A.appendAll(
          state.violations,
          A.map(refused, (violation) =>
            ClaimLogViolation.guards.SupersededMissing(violation) &&
            positions.pipe(
              HashMap.get(violation.superseded),
              O.exists((position) => position >= at)
            )
              ? V.PredecessorNotEarlier.make({ claim: violation.claim, superseded: violation.superseded })
              : violation
          )
        )
      })
    })
  )
  return folded.violations
}

/**
 * A claim's knowledge interval, ending only at its explicit superseder's start.
 *
 * **Details**
 *
 * A claim that is not in the log has none. A superseder that starts before the claim itself is a log violation,
 * so the claim has no interval and `claimsAt` never selects it.
 *
 * @category getters
 */
export const knowledgeInterval: {
  /**
   * Data-last: the claim first, giving a function over the log.
   *
   * **Example** (Looking up a claim in a pipe)
   *
   * ```ts
   * import { ClaimId } from "@beep/epistemics/ClaimCoreSchema"
   * import { knowledgeInterval } from "@beep/epistemics/ClaimLog"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Str from "effect/String"
   *
   * O.isNone(pipe([], knowledgeInterval(ClaimId.make(`sha256:${Str.repeat(64)("a")}`)))) // => true
   * ```
   */
  (other: ClaimId): (self: ReadonlyArray<ClaimLogEntry>) => O.Option<ClaimKnowledgeInterval>
  /**
   * Data-first: the log and the claim.
   *
   * **Example** (Looking up a missing claim)
   *
   * ```ts
   * import { ClaimId } from "@beep/epistemics/ClaimCoreSchema"
   * import { knowledgeInterval } from "@beep/epistemics/ClaimLog"
   * import * as O from "effect/Option"
   * import * as Str from "effect/String"
   *
   * O.isNone(knowledgeInterval([], ClaimId.make(`sha256:${Str.repeat(64)("a")}`))) // => true
   * ```
   */
  (self: ReadonlyArray<ClaimLogEntry>, other: ClaimId): O.Option<ClaimKnowledgeInterval>
} = dual(2, (log: ReadonlyArray<ClaimLogEntry>, claim: ClaimId): O.Option<ClaimKnowledgeInterval> =>
  O.flatMap(
    A.findFirst(log, (row) => Eq.equals(row.claim, claim)),
    (row) =>
      ClaimKnowledgeInterval.makeOption({
        start: row.knowledgeStart,
        end: O.map(
          A.findFirst(log, (next) => O.contains(next.supersedes, claim)),
          (next) => next.knowledgeStart
        )
      })
  )
)

const firstAt: {
  (
    claim: ClaimId,
    at: DateTime.Utc
  ): (index: HashMap.HashMap<ClaimId, DateTime.Utc>) => HashMap.HashMap<ClaimId, DateTime.Utc>
  (
    index: HashMap.HashMap<ClaimId, DateTime.Utc>,
    claim: ClaimId,
    at: DateTime.Utc
  ): HashMap.HashMap<ClaimId, DateTime.Utc>
} = dual(3, (index: HashMap.HashMap<ClaimId, DateTime.Utc>, claim: ClaimId, at: DateTime.Utc) =>
  HashMap.has(index, claim) ? index : HashMap.set(index, claim, at)
)

/**
 * The cores known at an explicit time, on half-open knowledge bounds.
 *
 * **Details**
 *
 * A claim is selected from its first knowledge start up to, not including, the start of its first explicit
 * superseder.
 *
 * @category getters
 */
export const claimsAt: {
  /**
   * Data-last: the time first, giving a function over the log.
   *
   * **Example** (Selecting from an empty history in a pipe)
   *
   * ```ts
   * import { claimsAt } from "@beep/epistemics/ClaimLog"
   * import * as DateTime from "effect/DateTime"
   * import { pipe } from "effect/Function"
   *
   * pipe([], claimsAt(DateTime.makeUnsafe(0))).length // => 0
   * ```
   */
  (other: DateTime.Utc): (self: ReadonlyArray<ClaimLogEntry>) => ReadonlyArray<ClaimLogEntry>
  /**
   * Data-first: the log and the time.
   *
   * **Example** (Selecting from an empty history)
   *
   * ```ts
   * import { claimsAt } from "@beep/epistemics/ClaimLog"
   * import * as DateTime from "effect/DateTime"
   *
   * claimsAt([], DateTime.makeUnsafe(0)).length // => 0
   * ```
   */
  (self: ReadonlyArray<ClaimLogEntry>, other: DateTime.Utc): ReadonlyArray<ClaimLogEntry>
} = dual(2, (log: ReadonlyArray<ClaimLogEntry>, asOf: DateTime.Utc): ReadonlyArray<ClaimLogEntry> => {
  const starts = A.reduce(log, HashMap.empty<ClaimId, DateTime.Utc>(), (index, row) =>
    firstAt(index, row.claim, row.knowledgeStart)
  )
  const ends = A.reduce(log, HashMap.empty<ClaimId, DateTime.Utc>(), (index, row) =>
    O.match(row.supersedes, {
      onNone: () => index,
      onSome: (superseded) => firstAt(index, superseded, row.knowledgeStart)
    })
  )
  return A.filter(log, (row) =>
    starts.pipe(
      HashMap.get(row.claim),
      O.exists((start) => !DateTime.isLessThan(asOf, start) && startsBefore(asOf, HashMap.get(ends, row.claim)))
    )
  )
})

interface Orphaning {
  readonly remaining: HashMap.HashMap<ClaimId, number>
  readonly frontier: HashSet.HashSet<ClaimId>
  readonly flagged: HashSet.HashSet<ClaimId>
}

/**
 * The derivations left wholly dead once a set of claims is retracted, followed transitively.
 *
 * **Details**
 *
 * `derivedFrom` maps each claim to its parents, and `retracted` holds the claims retracted directly. A claim with
 * at least one parent is flagged when every parent is retracted or flagged; a root, a retracted claim and a claim
 * with one live parent survive.
 *
 * @category getters
 */
export const orphanedDerivations: {
  /**
   * Data-last: the retracted claims first, giving a function over the derivation graph.
   *
   * **Example** (Nothing is orphaned in an empty graph, in a pipe)
   *
   * ```ts
   * import { orphanedDerivations } from "@beep/epistemics/ClaimLog"
   * import * as HashMap from "effect/HashMap"
   * import * as HashSet from "effect/HashSet"
   *
   * const graph = HashMap.empty()
   * const orphans = graph.pipe(orphanedDerivations(HashSet.empty()))
   * orphans.pipe(HashSet.size) // => 0
   * ```
   */
  (
    other: HashSet.HashSet<ClaimId>
  ): (self: HashMap.HashMap<ClaimId, HashSet.HashSet<ClaimId>>) => HashSet.HashSet<ClaimId>
  /**
   * Data-first: the derivation graph and the retracted claims.
   *
   * **Example** (Nothing is orphaned in an empty graph)
   *
   * ```ts
   * import { orphanedDerivations } from "@beep/epistemics/ClaimLog"
   * import * as HashMap from "effect/HashMap"
   * import * as HashSet from "effect/HashSet"
   *
   * const orphans = orphanedDerivations(HashMap.empty(), HashSet.empty())
   *
   * orphans.pipe(HashSet.size) // => 0
   * ```
   */
  (self: HashMap.HashMap<ClaimId, HashSet.HashSet<ClaimId>>, other: HashSet.HashSet<ClaimId>): HashSet.HashSet<ClaimId>
} = dual(
  2,
  (
    derivedFrom: HashMap.HashMap<ClaimId, HashSet.HashSet<ClaimId>>,
    retracted: HashSet.HashSet<ClaimId>
  ): HashSet.HashSet<ClaimId> => {
    const dependents = HashMap.reduce(
      derivedFrom,
      HashMap.empty<ClaimId, HashSet.HashSet<ClaimId>>(),
      (index, parents, child) =>
        HashSet.reduce(parents, index, (inner, parent) =>
          HashMap.set(inner, parent, inner.pipe(HashMap.get(parent), setOf, HashSet.add(child)))
        )
    )
    const remaining = HashMap.map(derivedFrom, (parents) => parents.pipe(HashSet.difference(retracted), HashSet.size))
    const frontier = derivedFrom.pipe(
      HashMap.toEntries,
      A.filterMap(([claim, parents]) =>
        !HashSet.has(retracted, claim) && !HashSet.isEmpty(parents) && remaining.pipe(HashMap.get(claim), O.contains(0))
          ? Result.succeed(claim)
          : Result.failVoid
      ),
      HashSet.fromIterable
    )
    const step = (state: Orphaning): Orphaning => {
      const start: Orphaning = {
        remaining: state.remaining,
        frontier: HashSet.empty<ClaimId>(),
        flagged: state.flagged
      }
      return state.frontier.pipe(
        A.fromIterable,
        A.reduce(start, (outer: Orphaning, dead: ClaimId): Orphaning =>
          dependents.pipe(
            HashMap.get(dead),
            setOf,
            A.fromIterable,
            A.reduce(outer, (inner: Orphaning, child: ClaimId): Orphaning => {
              if (HashSet.has(retracted, child)) return inner
              const lowered = HashMap.modify(inner.remaining, child, Num.decrement)
              return {
                remaining: lowered,
                frontier: lowered.pipe(HashMap.get(child), O.contains(0))
                  ? HashSet.add(inner.frontier, child)
                  : inner.frontier,
                flagged: inner.flagged
              }
            })
          )
        )
      )
    }
    let state: Orphaning = { remaining, frontier, flagged: HashSet.empty() }
    while (!HashSet.isEmpty(state.frontier)) {
      state = step({
        remaining: state.remaining,
        frontier: state.frontier,
        flagged: HashSet.union(state.flagged, state.frontier)
      })
    }
    return state.flagged
  }
)
