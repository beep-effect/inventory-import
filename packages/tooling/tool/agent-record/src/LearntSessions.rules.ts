/**
 * What earlier runs learnt of the sessions, beside what their files show today.
 *
 * **Details**
 *
 * The one thing not to break: a session that lost a file keeps every sign that the file showed, and so does each thread
 * that one of its links leads to. A session whose files are all there is judged by them alone.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"

import { Owner } from "@beep/agent-record-model/Owner"
import type { OwnerSigns } from "@beep/agent-record-model/Placement"
import { Doubt } from "@beep/agent-record-model/Placement"

import { LearntSession, LearntStarter } from "./Learnt.schema.ts"
import type { WordsMatch } from "./ThreadLinks.rules.ts"
import type { PathOwners } from "./ThreadSigns.rules.ts"
import { Shown, isPlaceGone } from "./ThreadSigns.rules.ts"

/**
 * A session as it stands on this machine now
 *
 * @category models
 */
export interface SessionNow {
  readonly session: string
  readonly files: LearntSession["files"]
  /** Whether every file of it could be read. */
  readonly isRead: boolean
}

/**
 * What an earlier run knew of one session and its files no longer tell
 *
 * @category models
 */
export interface Recalled {
  readonly learnt: O.Option<LearntSession>
  /** Whether all its files are there and no smaller, or nothing was learnt of it. */
  readonly isWhole: boolean
  readonly sameThreadAs: ReadonlyArray<string>
  readonly goesOnIn: ReadonlyArray<string>
  readonly startedBy: ReadonlyArray<string>
}

/**
 * What earlier runs learnt, set against what stands on this machine now
 *
 * @category models
 */
export interface Recall {
  readonly of: (session: string) => Recalled
  /** Whether a session lost a file since it was learnt, or all of them. */
  readonly isLost: (session: string) => boolean
  /** The sessions without any file now. */
  readonly gone: ReadonlyArray<LearntSession>
}

/**
 * Set what was learnt against what stands on this machine now.
 *
 * **Details**
 *
 * A link that came from another session's file is kept when that session lost one, although this one's own are all
 * there.
 *
 * @category getters
 */
export const recallAmong = (input: {
  readonly learnt: ReadonlyArray<LearntSession>
  readonly now: ReadonlyArray<SessionNow>
}): Recall => {
  const now = HashMap.fromIterable(A.map(input.now, (one) => [one.session, one] as const))
  const learnt = HashMap.fromIterable(A.map(input.learnt, (one) => [one.session, one] as const))
  const isWhole = (one: LearntSession): boolean =>
    HashMap.get(now, one.session).pipe(O.exists(({ files, isRead }) => isRead && LearntSession.isWhole(files)(one)))
  const lost = HashSet.fromIterable(
    A.map(
      A.filter(input.learnt, (one) => !isWhole(one)),
      ({ session }) => session
    )
  )
  const isLost = (session: string): boolean => HashSet.has(lost, session)
  return {
    isLost,
    gone: A.filter(input.learnt, ({ session }) => !HashMap.has(now, session)),
    of: (session) => {
      const known = HashMap.get(learnt, session)
      const isKept = (other: string): boolean => other !== session && (isLost(session) || isLost(other))
      const linksOf = (read: (shown: Shown) => ReadonlyArray<string>): ReadonlyArray<string> =>
        A.filter(
          A.flatMap(O.toArray(known), ({ shown }) => read(shown)),
          isKept
        )
      return {
        learnt: known,
        isWhole: !isLost(session),
        sameThreadAs: linksOf((shown) => shown.sameThreadAs),
        goesOnIn: linksOf((shown) => shown.goesOnIn),
        startedBy: linksOf((shown) => shown.startedBy)
      }
    }
  }
}

/**
 * The starter that a session's first message leads to, by today's files and by what was learnt.
 *
 * **Details**
 *
 * A starter that lost a file no longer holds the words, so what was learnt says who it is. A thread that gave the same
 * words earlier counts although its files are gone.
 *
 * @category getters
 */
export const matchWith = (input: {
  readonly session: string
  readonly learnt: O.Option<LearntStarter>
  readonly now: O.Option<WordsMatch>
  readonly isLost: Recall["isLost"]
}): O.Option<{ readonly match: WordsMatch; readonly isRecalled: boolean }> => {
  const { session, learnt, now, isLost } = input
  const today = O.toArray(now)
  const others = A.flatMap(today, (one) => one.others)
  const named = ({
    starter,
    from
  }: {
    readonly starter: string
    readonly from: ReadonlyArray<string>
  }): WordsMatch => ({
    session,
    starter,
    others: A.filter(A.dedupe(from), (other) => other !== starter)
  })
  const lostOthers = learnt.pipe(
    O.toArray,
    A.flatMap((one) => one.others),
    A.filter(isLost)
  )
  const recalled = learnt.pipe(
    O.filter(({ starter }) => isLost(starter)),
    O.map((one) => ({
      match: named({
        starter: one.starter,
        from: [...one.others, ...A.map(today, ({ starter }) => starter), ...others]
      }),
      isRecalled: true
    }))
  )
  const found = O.map(now, ({ starter }) => ({
    match: named({ starter, from: [...others, ...lostOthers] }),
    isRecalled: false
  }))
  return O.orElse(recalled, () => found)
}

/** The doubts that a session's files and its links raise. A look at the list and at the folders raises the others again. */
const isLasting = (doubt: Doubt): boolean => doubt === Doubt.Enum.HalfMissing || doubt === Doubt.Enum.StarterUnknown

/**
 * What is to be kept of a session that was read, for when its files are gone.
 *
 * **Details**
 *
 * It keeps places, names and numbers, and no words. Of the files that a tool was given, those that said nothing about an
 * owner are left out.
 *
 * @category converting
 */
export const learntNow = (input: {
  readonly now: SessionNow
  /** What each group of copies showed. */
  readonly shown: ReadonlyArray<Shown>
  readonly signs: OwnerSigns
  readonly sameThreadAs: ReadonlyArray<string>
  readonly goesOnIn: ReadonlyArray<string>
  readonly startedBy: ReadonlyArray<string>
  readonly match: O.Option<WordsMatch>
  readonly recalled: Recalled
  readonly look: (at: string) => PathOwners
}): LearntSession => {
  const { now, signs, sameThreadAs, goesOnIn, startedBy, match, recalled, look } = input
  const all = Shown.sum(input.shown)
  const tells = (at: string): boolean => {
    const found = look(at)
    return A.some(found.owners, Owner.guards.Client) || A.isReadonlyArrayNonEmpty(found.unread) || isPlaceGone(found)
  }
  const one = LearntSession.make({
    session: now.session,
    repository: O.flatMap(recalled.learnt, ({ repository }) => repository),
    files: now.files,
    shown: Shown.make({
      ran: all.ran,
      clients: [],
      opened: A.filter(all.opened, tells),
      named: A.filter(all.named, tells),
      servers: all.servers,
      doubts: A.dedupe([
        ...A.filter(all.doubts, (doubt) => doubt !== Doubt.Enum.SharedServer),
        ...A.filter(signs.doubts, isLasting)
      ]),
      sameThreadAs,
      goesOnIn,
      startedBy,
      compactions: [],
      told: [],
      unread: all.unread
    }),
    matched: O.map(match, ({ starter, others }) => LearntStarter.make({ starter, others }))
  })
  return recalled.learnt.pipe(
    O.filter(() => !recalled.isWhole),
    O.match({ onNone: () => one, onSome: (before) => LearntSession.withLost(before)(one) })
  )
}
