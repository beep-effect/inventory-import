/**
 * What the sessions of a private model say about the threads they belong to.
 *
 * **Details**
 *
 * The one thing not to break: such a session goes to no store, and yet a client's file that it opened makes its thread
 * the client's. A copy of an ordinary session can turn private after it opened one, and the ordinary one would be the
 * person's without its sign. Only the clients and the doubts are kept.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as Hash from "effect/Hash"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { Doubt, OwnerSigns } from "@beep/agent-record-model/Placement"

import type { PrivatePlace } from "./Learnt.schema.ts"
import { PrivateSign } from "./Learnt.schema.ts"

/**
 * What the list of owners says of one path, by numbers alone
 *
 * @category models
 */
export interface ListedPlace {
  /** A number made from the path. */
  readonly mark: number
  /** A number made from what the list says of it. */
  readonly listed: number
  /** How deep the line goes that says it. */
  readonly depth: number
}

/**
 * A session of a private model as it stands on this machine now
 *
 * @category models
 */
export interface PrivateNow {
  readonly session: string
  /** How many bytes its transcripts hold together. */
  readonly size: number
  /** Whether every file of it could be read. */
  readonly isRead: boolean
  readonly clients: OwnerSigns["clients"]
  /** What its lines alone leave uncertain. */
  readonly doubts: OwnerSigns["doubts"]
  /** What its paths leave uncertain. */
  readonly places: ReadonlyArray<PrivatePlace>
  /** What the list of owners says of each of its paths, and how deep the line goes that says it. */
  readonly listed: ReadonlyArray<ListedPlace>
}

/**
 * That two sessions are one thread, whichever of them says so
 *
 * @category models
 */
export type SameThread = readonly [one: string, other: string]

/** The sessions that some are one thread with, themselves among them, by way of those that are private. */
const reachedFrom = (input: {
  readonly next: HashMap.HashMap<string, ReadonlyArray<string>>
  readonly isPrivate: (session: string) => boolean
  readonly met: HashSet.HashSet<string>
}): HashSet.HashSet<string> => {
  const { next, isPrivate, met } = input
  const beside = pipe(
    met,
    HashSet.filter(isPrivate),
    A.fromIterable,
    A.flatMap((one: string) =>
      next.pipe(
        HashMap.get(one),
        O.getOrElse(() => A.empty<string>())
      )
    )
  )
  const further = HashSet.union(met, HashSet.fromIterable(beside))
  return HashSet.size(further) === HashSet.size(met) ? met : reachedFrom({ next, isPrivate, met: further })
}

/**
 * What is known of the sessions of a private model after this run.
 *
 * **Details**
 *
 * A client that one of them ever showed stays its client. What its lines left uncertain is judged anew where all of it was
 * read, it is no smaller than before, and the list or the code is another. What a path left uncertain stays until the list
 * says something else of that path, because the folders can have changed on their own. One without any sign, or that is
 * one thread with no ordinary session, says nothing, so it is left out.
 *
 * @category converting
 */
export const privateSignsOf = (input: {
  readonly now: ReadonlyArray<PrivateNow>
  readonly links: ReadonlyArray<SameThread>
  readonly learnt: ReadonlyArray<PrivateSign>
  /** Whether the list of owners and the code are the ones that it was learnt with. */
  readonly isSameJudge: boolean
}): ReadonlyArray<PrivateSign> => {
  const { now, links, learnt, isSameJudge } = input
  const known = HashMap.fromIterable(A.map(learnt, (one) => [one.mark, one] as const))
  const here = HashSet.fromIterable(A.map(now, ({ session }) => session))
  const isPrivate = (session: string): boolean => HashSet.has(here, session)
  const next = HashMap.fromIterable(
    R.toEntries(
      R.map(
        A.groupBy(
          A.flatMap(links, ([one, other]): ReadonlyArray<SameThread> => [
            [one, other],
            [other, one]
          ]),
          ([one]) => one
        ),
        (pairs) => A.dedupe(A.map(pairs, ([, other]) => other))
      )
    )
  )
  const today = A.map(now, ({ session, size, isRead, listed, ...signs }) => {
    const mark = Hash.string(session)
    const before = HashMap.get(known, mark)
    const isJudgedAnew = isRead && !isSameJudge && !O.exists(before, (one) => size < one.size)
    // A line that was only half written then is whole once the session has grown, and was read again now.
    const isReadSince = isRead && O.exists(before, (one) => size > one.size)
    // It names no path, so only one that its lines still hold can be found again in the list.
    const isSettled = (place: PrivatePlace): boolean =>
      isRead &&
      A.some(listed, (one) => one.mark === place.mark && one.listed !== place.listed && one.depth >= place.depth)
    const reached = reachedFrom({ next, isPrivate, met: HashSet.make(session) })
    return PrivateSign.make({
      mark,
      size: O.match(before, { onNone: () => size, onSome: (one) => Num.max(one.size, size) }),
      thread: A.dedupe([
        ...HashSet.filter(reached, (one) => !isPrivate(one)),
        ...O.match(before, { onNone: () => [], onSome: ({ thread }) => A.filter(thread, (one) => !isPrivate(one)) })
      ]),
      clients: A.dedupe([...signs.clients, ...O.match(before, { onNone: () => [], onSome: ({ clients }) => clients })]),
      doubts: A.dedupe([
        ...signs.doubts,
        ...O.match(before, {
          onNone: () => [],
          onSome: ({ doubts }) =>
            isJudgedAnew ? [] : A.filter(doubts, (doubt) => !isReadSince || doubt !== Doubt.Enum.PartUnread)
        })
      ]),
      places: A.dedupe([
        ...signs.places,
        ...A.filter(
          A.flatMap(O.toArray(before), ({ places }) => places),
          (place) => !isSettled(place)
        )
      ])
    })
  })
  const marks = HashSet.fromIterable(A.map(today, ({ mark }) => mark))
  return A.filter(
    [...today, ...A.filter(learnt, ({ mark }) => !HashSet.has(marks, mark))],
    ({ thread, clients, doubts, places }) =>
      A.isReadonlyArrayNonEmpty(thread) && A.isReadonlyArrayNonEmpty([...clients, ...doubts, ...places])
  )
}

/**
 * What the sessions of a private model say about an ordinary one that is one thread with them.
 *
 * @category getters
 */
export const signsFromPrivate = (privates: ReadonlyArray<PrivateSign>): ((session: string) => OwnerSigns) => {
  const bySession = A.groupBy(
    A.flatMap(privates, ({ thread, clients, doubts: ofLines, places }) => {
      const doubts = A.dedupe([...ofLines, ...A.map(places, ({ doubt }) => doubt)])
      return A.map(thread, (session) => ({ session, signs: OwnerSigns.make({ clients, doubts }) }))
    }),
    ({ session }) => session
  )
  return (session) =>
    OwnerSigns.sum(
      A.map(
        O.getOrElse(R.get(bySession, session), () => []),
        ({ signs }) => signs
      )
    )
}
