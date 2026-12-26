/**
 * How far the starters that only a thread's first message shows can be trusted: how many of those threads begin with
 * words that a thread kept elsewhere gave a tool earlier, and how many would go to sort for it. Counts alone. The one
 * thing not to break: it changes no placement, it only says what a rule would change.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import type * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { Owner } from "@beep/agent-record-model/Owner"
import { Doubt, OwnerSigns, Placement } from "@beep/agent-record-model/Placement"

import type { WordsMatch } from "./ThreadLinks.rules.ts"
import type { PlacedThread } from "./Threads.rules.ts"
import { ThreadPart, placeThreads } from "./Threads.rules.ts"

/**
 * How many threads would leave each kind of store to be sorted
 *
 * @category models
 */
export interface LeavingCounts {
  readonly mine: number
  readonly clients: number
  readonly private: number
}

/**
 * What the matches by words alone rest on
 *
 * @category models
 */
export interface SameWordsCounts {
  /** The sessions that follow a starter by their first message alone. */
  readonly matched: number
  /** Those whose words another thread gave a tool earlier too. */
  readonly repeated: number
  /** Those whose words a thread kept in another store than the starter gave earlier. */
  readonly elsewhere: number
  /** The threads that would go to sort if the matches counted by `elsewhere` were doubted. */
  readonly ifElsewhereDoubted: LeavingCounts
  /** The threads that would go to sort if every match by words were doubted. */
  readonly ifAllDoubted: LeavingCounts
}

/** The part as it is where its starter is not known. */
const withoutStarter = (part: ThreadPart): ThreadPart =>
  ThreadPart.make(
    Struct.assign(part, {
      startedBy: [],
      signs: OwnerSigns.sum([part.signs, OwnerSigns.make({ doubts: [Doubt.Enum.StarterUnknown] })])
    })
  )

/** The threads that are to sort in the second placing and were not in the first. Both hold the same threads in one order. */
const leaving = (input: {
  readonly before: ReadonlyArray<PlacedThread>
  readonly after: ReadonlyArray<PlacedThread>
}): LeavingCounts => {
  const left = A.filter(
    A.zip(input.before, input.after),
    ([before, after]) => !Placement.isToSort(before.placement) && Placement.isToSort(after.placement)
  )
  const from = (kind: Owner["kind"]) => A.countBy(left, ([{ placement }]) => placement.owner.kind === kind)
  return { mine: from("Mine"), clients: from("Client"), private: from("Private") }
}

/**
 * Count what the matches by words alone rest on, and what doubting them would send to sort.
 *
 * @see {@link WordsMatch} for one match and the threads that gave the same words earlier
 * @category getters
 */
export const sameWordsCounts = (input: {
  readonly parts: ReadonlyArray<ThreadPart>
  readonly matches: ReadonlyArray<WordsMatch>
}): SameWordsCounts => {
  const { parts, matches } = input
  const before = placeThreads(parts)
  const stores = HashMap.fromIterable(
    A.flatMap(before, (thread) =>
      A.map(thread.parts, ({ session }) => [session, Owner.storeName(thread.placement.owner)] as const)
    )
  )
  const storeOf = (thread: string): O.Option<string> => stores.pipe(HashMap.get(thread))
  const elsewhere = A.filter(matches, ({ starter, others }) =>
    A.some(others, (other) => !Eq.equals(storeOf(other), storeOf(starter)))
  )
  const ifDoubted = (some: ReadonlyArray<WordsMatch>): LeavingCounts => {
    const doubted = HashSet.fromIterable(A.map(some, ({ session }) => session))
    const after = placeThreads(
      A.map(parts, (part) => (HashSet.has(doubted, part.session) ? withoutStarter(part) : part))
    )
    return leaving({ before, after })
  }
  return {
    matched: matches.length,
    repeated: A.countBy(matches, ({ others }) => A.isReadonlyArrayNonEmpty(others)),
    elsewhere: elsewhere.length,
    ifElsewhereDoubted: ifDoubted(elsewhere),
    ifAllDoubted: ifDoubted(matches)
  }
}
