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
import * as Eq from "effect/Equal"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"

import type { Sha256 } from "@beep/agent-record-model/Common"
import { Doubt, OwnerSigns } from "@beep/agent-record-model/Placement"

import { PrivatePlace, PrivateSign } from "./Learnt.schema.ts"

/**
 * The person's lines of the list of owners on one place, by hashes alone
 *
 * @category models
 */
export interface ListedPlace {
  /** The hash of the place. */
  readonly mark: Sha256
  /** How deep a line has to go there by all that is known today, where the place was only gone. */
  readonly depth: number
  /** The hash of each line, and how deep it goes. */
  readonly lines: ReadonlyArray<{ readonly line: Sha256; readonly depth: number }>
}

/**
 * A session of a private model as it stands on this machine now
 *
 * @category models
 */
export interface PrivateNow {
  readonly session: string
  /** The hash of its identifier. */
  readonly mark: Sha256
  /** How many bytes its transcripts hold together. */
  readonly size: number
  /** Whether every file of it could be read. */
  readonly isRead: boolean
  readonly clients: OwnerSigns["clients"]
  /** What its lines alone leave uncertain. */
  readonly doubts: OwnerSigns["doubts"]
  /** What its paths leave uncertain. */
  readonly places: ReadonlyArray<PrivatePlace>
  /** The person's lines on each of its places. */
  readonly listed: ReadonlyArray<ListedPlace>
}

/**
 * That two sessions are one thread, whichever of them says so
 *
 * @category models
 */
export type SameThread = readonly [one: string, other: string]

/** Whether two are one doubt, whatever lines have settled it since. */
const isSameDoubt =
  (one: PrivatePlace) =>
  (other: PrivatePlace): boolean =>
    Eq.equals(Struct.omit(one, ["settled"]), Struct.omit(other, ["settled"]))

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
 * read, it is no smaller than before, and the list or the code is another. What a path left uncertain is always kept,
 * with each new line of the list that said since then that its place is the person's. Taking such a line out brings the
 * doubt back. One without any sign, or that is one thread with no ordinary session, says nothing, so it is left out.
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
  const today = A.map(now, ({ session, mark, size, isRead, listed, ...signs }) => {
    const before = HashMap.get(known, mark)
    const isJudgedAnew = isRead && !isSameJudge && !O.exists(before, (one) => size < one.size)
    // A line that was only half written then is whole once the session has grown, and was read again now.
    const isReadSince = isRead && O.exists(before, (one) => size > one.size)
    const placesBefore = A.flatMap(O.toArray(before), ({ places }) => places)
    // It names no path, so only one that its lines still hold can be found again in the list.
    const withSettled = (place: PrivatePlace): PrivatePlace => {
      const onPlace = isRead ? A.filter(listed, ({ mark: at }) => at === place.mark) : []
      // A repository that a run saw since says what is known of a place that was gone. No other session may keep it.
      const depth =
        place.doubt === Doubt.Enum.FolderGone
          ? A.reduce(
              A.map(onPlace, ({ depth: needed }) => needed),
              place.depth,
              Num.max
            )
          : place.depth
      const [shallow, deepEnough] = A.partition(
        A.flatMap(onPlace, ({ lines }) => lines),
        (one) => (one.depth >= depth ? Result.fail(one.line) : Result.succeed(one.line))
      )
      const settling = A.difference(deepEnough, place.listed)
      return PrivatePlace.make(
        Struct.assign(place, { depth, settled: A.dedupe([...A.difference(place.settled, shallow), ...settling]) })
      )
    }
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
      places: A.map(
        A.dedupe([...placesBefore, ...A.filter(signs.places, (place) => !A.some(placesBefore, isSameDoubt(place)))]),
        withSettled
      )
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
 * **Details**
 *
 * The doubt on a place counts unless a line that settled it is in the list today.
 *
 * @category getters
 */
export const signsFromPrivate = (input: {
  readonly privates: ReadonlyArray<PrivateSign>
  /** The hashes of the person's lines of the list as it is today. */
  readonly mine: ReadonlyArray<Sha256>
}): ((session: string) => OwnerSigns) => {
  const lines = HashSet.fromIterable(input.mine)
  const isSettled = ({ settled }: PrivatePlace): boolean => A.some(settled, (line) => HashSet.has(lines, line))
  const bySession = A.groupBy(
    A.flatMap(input.privates, ({ thread, clients, doubts: ofLines, places }) => {
      const doubts = A.dedupe([...ofLines, ...A.flatMap(places, (place) => (isSettled(place) ? [] : [place.doubt]))])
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
