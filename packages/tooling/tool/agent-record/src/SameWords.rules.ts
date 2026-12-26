/**
 * Which starters that only a thread's first message shows are in doubt: those whose words a thread kept in another store
 * gave a tool earlier, at any time. The thread may as well be that one's, so it goes to sort.
 *
 * **Details**
 *
 * The one thing not to break: a doubt can move a thread to another store, so the matches are looked at again until no
 * further one is in doubt.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { Owner } from "@beep/agent-record-model/Owner"
import { Doubt, OwnerSigns } from "@beep/agent-record-model/Placement"

import type { WordsMatch } from "./ThreadLinks.rules.ts"
import type { PlacedThread } from "./Threads.rules.ts"
import { ThreadPart, placeThreads } from "./Threads.rules.ts"

/**
 * The threads with the matches by words that can be trusted, and how many cannot
 *
 * @category models
 */
export interface TrustedThreads {
  readonly threads: ReadonlyArray<PlacedThread>
  /** The sessions that are gone from this machine, by the store that their thread goes to. */
  readonly gone: ReadonlyArray<{ readonly session: string; readonly owner: Owner }>
  /** The sessions that follow a starter by their first message alone. */
  readonly matched: number
  /** Those whose words a thread kept in another store than the starter gave earlier. Their starter is not followed. */
  readonly doubted: number
}

/** The part as it is where its starter is not known. */
const withoutStarter = (part: ThreadPart): ThreadPart =>
  ThreadPart.make(
    Struct.assign(part, {
      startedBy: [],
      signs: OwnerSigns.sum([part.signs, OwnerSigns.make({ doubts: [Doubt.Enum.StarterUnknown] })])
    })
  )

/** The thread without the sessions that are gone, or nothing where all of it is. */
const standingPart =
  (isGone: (session: string) => boolean) =>
  (thread: PlacedThread): O.Option<PlacedThread> => {
    const parts = A.filter(thread.parts, ({ session }) => !isGone(session))
    return A.isReadonlyArrayNonEmpty(parts) ? O.some(Struct.assign(thread, { parts })) : O.none()
  }

/**
 * Place the threads, following no starter whose words a thread kept in another store gave earlier too.
 *
 * **Details**
 *
 * A session that is gone from this machine counts for the place of its thread, and is in none of the threads and counts
 * that are given back.
 *
 * @see {@link WordsMatch} for one match and the threads that gave the same words earlier
 * @see {@link placeThreads} for the rules by which each thread is placed
 * @category getters
 */
export const placeTrusted = (input: {
  readonly parts: ReadonlyArray<ThreadPart>
  readonly matches: ReadonlyArray<WordsMatch>
  /** The sessions that are gone from this machine and known by what was learnt of them. */
  readonly gone: HashSet.HashSet<string>
}): TrustedThreads => {
  const { matches } = input
  const isGone = (session: string): boolean => HashSet.has(input.gone, session)
  const further = (doubted: HashSet.HashSet<string>): TrustedThreads => {
    const threads = placeThreads(
      A.map(input.parts, (part) => (HashSet.has(doubted, part.session) ? withoutStarter(part) : part))
    )
    const stores = HashMap.fromIterable(
      A.flatMap(threads, (thread) =>
        A.map(thread.parts, ({ session }) => [session, Owner.storeName(thread.placement.owner)] as const)
      )
    )
    const isKeptApart = ({ starter, others }: WordsMatch): boolean =>
      A.some(others, (other) => !Eq.equals(HashMap.get(stores, other), HashMap.get(stores, starter)))
    const found = HashSet.union(
      doubted,
      HashSet.fromIterable(A.map(A.filter(matches, isKeptApart), ({ session }) => session))
    )
    return HashSet.size(found) === HashSet.size(doubted)
      ? {
          threads: A.filterMap(threads, Filter.fromPredicateOption(standingPart(isGone))),
          gone: A.flatMap(threads, ({ parts, placement: { owner } }) =>
            A.map(
              A.filter(parts, ({ session }) => isGone(session)),
              ({ session }) => ({ session, owner })
            )
          ),
          matched: A.countBy(matches, ({ session }) => !isGone(session)),
          doubted: A.countBy(doubted, (session) => !isGone(session))
        }
      : further(found)
  }
  return further(HashSet.empty())
}
