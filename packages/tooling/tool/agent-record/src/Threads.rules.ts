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
import { pipe } from "effect/Function"
import * as Graph from "effect/Graph"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { storeName } from "@beep/agent-record-model/Owner"
import { Doubt, OwnerSigns, Placement, PlacementRule } from "@beep/agent-record-model/Placement"

import { $I } from "./internal/identity.ts"

const total = (sizes: ReadonlyArray<ByteSize.ByteSize>): ByteSize.ByteSize =>
  A.reduce(sizes, ByteSize.zero, ByteSize.sum)

/**
 * One session's part of a thread: its files, what they show, and the sessions it comes from
 *
 * @category models
 */
export class ThreadPart extends S.Opaque<ThreadPart, { readonly brand: unique symbol }>()(
  S.Struct({
    session: S.NonEmptyString.pipe(S.annotateKey({ description: "The harness's identifier of the session" })),
    sameThreadAs: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Sessions it is a copy or the continuation of" })
    ),
    startedBy: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "Sessions of the thread that started it" })),
    signs: OwnerSigns.pipe(S.annotateKey({ description: "What its files show about its owner" })),
    size: S.ByteSize.pipe(S.annotateKey({ description: "How large its files are" })),
    changedAt: S.DateTimeUtc.pipe(S.annotateKey({ description: "When a line was last added to one of them" }))
  }).pipe($I.annotate("ThreadPart", { description: "One session's part of a thread" }))
) {}

/**
 * A whole thread and where it is kept
 *
 * @category models
 */
export class PlacedThread extends S.Opaque<PlacedThread, { readonly brand: unique symbol }>()(
  S.Struct({
    parts: S.NonEmptyArray(ThreadPart).pipe(S.annotateKey({ description: "The sessions it is made of" })),
    placement: Placement.pipe(S.annotateKey({ description: "Where it is kept, and why" })),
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

const starterUnknown = OwnerSigns.make({ doubts: [Doubt.Enum.StarterUnknown] })

/** The sessions as threads: every session reached from another as a copy or a continuation is in one group. */
const grouped = (parts: ReadonlyArray<ThreadPart>): ReadonlyArray<A.NonEmptyReadonlyArray<ThreadPart>> => {
  const graph = Graph.undirected<ThreadPart, null>((mutable) => {
    const nodes = HashMap.fromIterable(A.map(parts, (part) => [part.session, Graph.addNode(mutable, part)] as const))
    const copies = A.flatMap(parts, (part) => A.map(part.sameThreadAs, (source) => [part.session, source] as const))
    A.forEach(copies, ([copy, source]) => {
      const ends = O.all([HashMap.get(nodes, copy), HashMap.get(nodes, source)])
      if (O.isSome(ends)) Graph.addEdge(mutable, ends.value[0], ends.value[1], null)
    })
  })
  return graph.pipe(
    Graph.connectedComponents,
    A.map((component) => A.getSomes(A.map(component, (at) => Graph.getNode(graph, at)))),
    A.filter(A.isReadonlyArrayNonEmpty)
  )
}

/**
 * Put every session into its thread, and every thread where it is kept.
 *
 * **Details**
 *
 * A thread takes on the signs of the thread that started it, and of the one that started that, as far back as it goes. A
 * starter that is not among the sessions makes the owner uncertain.
 *
 * @see {@link Placement.decide} for the rules, in their order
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
    const signs = OwnerSigns.sum(A.map(thread, (part) => part.signs))
    return {
      thread,
      signs: A.some(starters, O.isNone) ? OwnerSigns.sum([signs, starterUnknown]) : signs,
      starters: A.filter(A.dedupe(A.getSomes(starters)), (starter) => starter !== at)
    }
  })
  const before = (seen: HashSet.HashSet<number>, at: number): HashSet.HashSet<number> =>
    HashSet.has(seen, at)
      ? seen
      : A.reduce(
          O.match(A.get(lines, at), { onNone: () => A.empty<number>(), onSome: ({ starters }) => starters }),
          HashSet.add(seen, at),
          before
        )
  return A.map(lines, ({ thread, signs }, at) => {
    const earlier = before(HashSet.empty(), at).pipe(
      HashSet.remove(at),
      A.fromIterable,
      A.map((one) => A.get(lines, one)),
      A.getSomes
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

const byStoreThenRule = Order.mapInput(
  Str.Order,
  ({ placement }: PlacedThread) => `${storeName(placement.owner)} ${placement.rule}`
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
    A.groupWith(A.sort(input.threads, byStoreThenRule), (one, other) => Eq.equals(one.placement, other.placement)),
    A.map((group) => {
      const { placement } = A.headNonEmpty(group)
      return StoreCount.make({
        store: storeName(placement.owner),
        rule: placement.rule,
        threads: group.length,
        size: total(A.map(group, PlacedThread.size)),
        active: A.countBy(group, isActive),
        fromStarter: A.countBy(group, ({ fromStarter }) => fromStarter)
      })
    })
  )
}
