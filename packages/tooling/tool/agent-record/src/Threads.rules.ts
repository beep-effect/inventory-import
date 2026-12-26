/**
 * Threads from the sessions a harness wrote. A copy made by a fork or a compaction, and a session that went on in a new
 * file under another account, are one thread with their source: they are kept together. A thread another one started is a
 * thread of its own that takes on what its starter's owner is.
 *
 * **Details**
 *
 * The one thing not to break: a thread is placed from everything its whole group showed, never from one file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Eq from "effect/Equal"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as Graph from "effect/Graph"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { Owner } from "@beep/agent-record-model/Owner"
import { Doubt, OwnerSigns, Placement, PlacementRule } from "@beep/agent-record-model/Placement"

import { $I } from "./internal/identity.ts"

const total = (sizes: ReadonlyArray<ByteSize.ByteSize>): ByteSize.ByteSize =>
  A.reduce(sizes, ByteSize.zero, ByteSize.sum)

/**
 * One session's part of a thread
 *
 * @see {@link ThreadPart.Encoded} for fields such as `session` and `signs`
 * @category models
 */
export class ThreadPart extends S.Opaque<ThreadPart, { readonly brand: unique symbol }>()(
  S.Struct({
    session: S.NonEmptyString.pipe(S.annotateKey({ description: "The harness's identifier of the session" })),
    sameThreadAs: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Sessions it is a copy or the continuation of" })
    ),
    startedBy: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "Sessions of the thread that started it" })),
    signs: OwnerSigns,
    size: S.ByteSize.pipe(S.annotateKey({ description: "How large its files are" })),
    changedAt: S.DateTimeUtc.pipe(S.annotateKey({ description: "When a line was last added to one of them" }))
  }).pipe($I.annotate("ThreadPart", { description: "One session's part of a thread" }))
) {
  /** The part with a doubt where another transcript of its session, in one of these, was not read. */
  static readonly unreadIn =
    (sessions: HashSet.HashSet<string>) =>
    (self: ThreadPart): ThreadPart =>
      HashSet.has(sessions, self.session)
        ? ThreadPart.make(Struct.assign(self, { signs: OwnerSigns.sum([self.signs, doubted(Doubt.Enum.PartUnread)]) }))
        : self
}

export declare namespace ThreadPart {
  /**
   * One session's part of a thread, with its size and date as they are in memory.
   *
   * @see {@link ThreadPart} for the schema that checks fields such as `session` and `signs`
   * @category models
   */
  export interface Encoded {
    readonly session: string
    readonly sameThreadAs: ReadonlyArray<string>
    readonly startedBy: ReadonlyArray<string>
    readonly signs: OwnerSigns.Encoded
    readonly size: ByteSize.ByteSize
    readonly changedAt: DateTime.Utc
  }
}

/**
 * A whole thread and where it is kept
 *
 * @see {@link PlacedThread.Encoded} for the `parts`, `placement` and `fromStarter` fields
 * @category models
 */
export class PlacedThread extends S.Opaque<PlacedThread, { readonly brand: unique symbol }>()(
  S.Struct({
    parts: S.NonEmptyArray(ThreadPart).pipe(S.annotateKey({ description: "The sessions it is made of" })),
    placement: Placement,
    fromStarter: S.Boolean.pipe(
      S.annotateKey({ description: "Whether its own files alone would have put it elsewhere" })
    )
  }).pipe($I.annotate("PlacedThread", { description: "A whole thread and where it is kept" }))
) {
  /** How long nothing may be added to a thread before it is judged and sent. */
  static readonly quiet = Duration.hours(12)

  static readonly size = (self: PlacedThread): ByteSize.ByteSize => total(A.map(self.parts, (part) => part.size))

  /** Whether a line was added to it less than {@link PlacedThread.quiet} ago. */
  static readonly isActive =
    (now: DateTime.Utc) =>
    (self: PlacedThread): boolean =>
      A.some(self.parts, ({ changedAt }) =>
        DateTime.isGreaterThan(DateTime.addDuration(changedAt, PlacedThread.quiet), now)
      )
}

export declare namespace PlacedThread {
  /**
   * A whole thread and where it is kept, as plain data.
   *
   * @see {@link PlacedThread} for the schema that checks the `parts`, `placement` and `fromStarter` fields
   * @category models
   */
  export interface Encoded {
    readonly parts: A.NonEmptyReadonlyArray<ThreadPart.Encoded>
    readonly placement: Placement.Encoded
    readonly fromStarter: boolean
  }
}

const doubted = (doubt: Doubt) => OwnerSigns.make({ doubts: [doubt] })

/**
 * The sessions as threads: every session reached from another as a copy or a continuation is in one group.
 *
 * **Details**
 *
 * A session that is named and is not among them joins nothing.
 *
 * @category getters
 */
export const grouped = <Part extends Pick<ThreadPart, "session" | "sameThreadAs">>(
  parts: ReadonlyArray<Part>
): ReadonlyArray<A.NonEmptyReadonlyArray<Part>> => {
  const graph = Graph.undirected<Part, null>((mutable) => {
    const nodes = HashMap.fromIterable(A.map(parts, (part) => [part.session, Graph.addNode(mutable, part)] as const))
    const copies = A.flatMap(parts, (part) => A.map(part.sameThreadAs, (source) => [part.session, source] as const))
    A.forEach(copies, ([copy, source]) => {
      const ends = O.all([HashMap.get(nodes, copy), HashMap.get(nodes, source)])
      if (O.isSome(ends)) Graph.addEdge(mutable, ends.value[0], ends.value[1], null)
    })
  })
  return graph.pipe(
    Graph.connectedComponents,
    A.filterMap(
      Filter.fromPredicateOption((component) => {
        const thread = A.filterMap(
          component,
          Filter.fromPredicateOption((at) => Graph.getNode(graph, at))
        )
        return A.isReadonlyArrayNonEmpty(thread) ? O.some(thread) : O.none()
      })
    )
  )
}

/**
 * Put every session into its thread, and every thread where it is kept.
 *
 * **Details**
 *
 * A thread takes on the signs of the thread that started it, and of the one that started that, as far back as it goes. A
 * starter that is not among the sessions makes the owner uncertain, and so does a missing half: a session that this one
 * is a copy of, or that it goes on from or in.
 *
 * @see {@link Placement} for the rules, in their order
 * @category getters
 */
export const placeThreads = (parts: ReadonlyArray<ThreadPart>): ReadonlyArray<PlacedThread> => {
  const threads = grouped(parts)
  const threadOf = HashMap.fromIterable(
    A.flatMap(threads, (thread, at) => A.map(thread, (part) => [part.session, at] as const))
  )
  const lines = A.map(threads, (thread, at) => {
    const starters = A.map(
      A.flatMap(thread, ({ startedBy }) => startedBy),
      (session) => HashMap.get(threadOf, session)
    )
    const halves = A.flatMap(thread, ({ sameThreadAs }) => sameThreadAs)
    return {
      thread,
      signs: OwnerSigns.sum([
        OwnerSigns.ofThread(A.map(thread, (part) => part.signs)),
        ...(A.some(starters, O.isNone) ? [doubted(Doubt.Enum.StarterUnknown)] : []),
        ...(A.every(halves, (half) => HashMap.has(threadOf, half)) ? [] : [doubted(Doubt.Enum.HalfMissing)])
      ]),
      starters: A.filter(A.dedupe(A.getSomes(starters)), (starter) => starter !== at)
    }
  })
  /** The threads already seen, and those one descends from. A thread met again ends its line. */
  const before = ({
    seen,
    at
  }: {
    readonly seen: HashSet.HashSet<number>
    readonly at: number
  }): HashSet.HashSet<number> =>
    HashSet.has(seen, at)
      ? seen
      : A.reduce(
          O.match(A.get(lines, at), { onNone: () => A.empty<number>(), onSome: ({ starters }) => starters }),
          HashSet.add(seen, at),
          (met, starter) => before({ seen: met, at: starter })
        )
  return A.map(lines, ({ thread, signs }, at) => {
    const earlier = before({ seen: HashSet.empty(), at }).pipe(
      HashSet.remove(at),
      A.fromIterable,
      A.filterMap(Filter.fromPredicateOption((one) => A.get(lines, one)))
    )
    const placement = Placement.decide([signs, ...A.map(earlier, (one) => one.signs)])
    return PlacedThread.make({
      parts: thread,
      placement,
      fromStarter: !Eq.equals(placement, Placement.decide([signs]))
    })
  })
}

/**
 * How many threads one rule sends to one store
 *
 * @see {@link StoreCount.Encoded} for fields such as `store` and `threads`
 * @category models
 */
export class StoreCount extends S.Opaque<StoreCount, { readonly brand: unique symbol }>()(
  S.Struct({
    store: S.NonEmptyString.pipe(S.annotateKey({ description: "The store" })),
    rule: PlacementRule.pipe(S.annotateKey({ description: "The rule that sent them there" })),
    threads: S.Natural.pipe(S.annotateKey({ description: "How many threads" })),
    size: S.ByteSize.pipe(S.annotateKey({ description: "How large their files are" })),
    active: S.Natural.pipe(S.annotateKey({ description: "How many of them still wait for quiet" })),
    fromStarter: S.Natural.pipe(S.annotateKey({ description: "How many of them follow the thread that started them" }))
  }).pipe($I.annotate("StoreCount", { description: "How many threads one rule sends to one store" }))
) {}

export declare namespace StoreCount {
  /**
   * How many threads one rule sends to one store, with their size as it is in memory.
   *
   * @see {@link StoreCount} for the schema that checks fields such as `store` and `threads`
   * @category models
   */
  export interface Encoded {
    readonly store: string
    readonly rule: PlacementRule.Encoded
    readonly threads: number
    readonly size: ByteSize.ByteSize
    readonly active: number
    readonly fromStarter: number
  }
}

const byStoreThenRule = Order.mapInput(
  Str.Order,
  ({ placement }: PlacedThread) => `${Owner.storeName(placement.owner)} ${placement.rule}`
)

/**
 * The placed threads as counts, one for each store and rule. They add up to the threads.
 *
 * @category getters
 */
export const storeCounts = (input: {
  readonly threads: ReadonlyArray<PlacedThread>
  readonly now: DateTime.Utc
}): ReadonlyArray<StoreCount> => {
  const isActive = PlacedThread.isActive(input.now)
  return pipe(
    A.match(A.sort(input.threads, byStoreThenRule), {
      onEmpty: () => A.empty<A.NonEmptyArray<PlacedThread>>(),
      onNonEmpty: A.groupWith((one, other) => Eq.equals(one.placement, other.placement))
    }),
    A.map((group) => {
      const { placement } = A.headNonEmpty(group)
      return StoreCount.make({
        store: Owner.storeName(placement.owner),
        rule: placement.rule,
        threads: group.length,
        size: total(A.map(group, PlacedThread.size)),
        active: A.countBy(group, isActive),
        fromStarter: A.countBy(group, ({ fromStarter }) => fromStarter)
      })
    })
  )
}
