/**
 * Which of a person's own threads one run captures: those that changed since they were last captured and have been quiet
 * for twelve hours, and once a day the others that changed.
 *
 * **Details**
 *
 * The one thing not to break: a thread that a run leaves for the next one is counted as still to come, and the day
 * counts as done only when none was left.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Eq from "effect/Equal"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import type { SessionStamp } from "./CapturedSessions.schema.ts"
import { CapturedSessions } from "./CapturedSessions.schema.ts"
import { PlacedThread } from "./Threads.rules.ts"

/** How much one run takes, so that a first run over years of threads is many short ones. */
const runSize = Number(ByteSize.toBigInt(ByteSize.gibibytes(2)))

/** How long after one daily run the next one is. */
const day = Duration.hours(24)

/**
 * What one run captures
 *
 * @category models
 */
export interface Due {
  /** The sessions that changed, of the threads taken. */
  readonly sessions: ReadonlyArray<string>
  /** How many threads are taken. */
  readonly threads: number
  /** How many changed threads wait because this run takes no more. */
  readonly later: number
  /** How many sessions stay held back, as they did not change since a run could not take them. */
  readonly held: number
  /** How many changed threads wait until they are quiet or a day has passed. */
  readonly active: number
  /** Whether this run takes the active threads too. */
  readonly isDaily: boolean
}

/** A thread with the sessions of it that changed, and how much they grew. */
interface Changed {
  readonly thread: Pick<PlacedThread, "parts">
  readonly sessions: ReadonlyArray<string>
  readonly added: number
}

const lastChange = ({ thread }: Changed): number =>
  A.reduce(thread.parts, 0, (latest, { changedAt }) => Num.max(latest, DateTime.toEpochMillis(changedAt)))

/** What a session's files hold together, nothing for one that is not known. */
const sizeIn =
  (stamps: HashMap.HashMap<string, SessionStamp>) =>
  (session: string): number =>
    stamps.pipe(
      HashMap.get(session),
      O.match({ onNone: () => 0, onSome: ({ size }) => Number(ByteSize.toBigInt(size)) })
    )

/** The threads that this run has room for: each one until what was taken before it fills the run. */
const within = (room: number) => (threads: ReadonlyArray<Changed>) => {
  const [, taken] = A.mapAccum(threads, 0, (before, thread) => [before + thread.added, { thread, fits: before < room }])
  return A.filterMap(taken, ({ thread, fits }) => (fits ? Result.succeed(thread) : Result.failVoid))
}

const sessionsOf = A.flatMap(({ sessions }: Changed) => sessions)

/**
 * Pick the threads that one run captures.
 *
 * **Details**
 *
 * It takes the thread that changed longest ago first and stops once it has `atMost` new bytes, two GiB where none is
 * given. The first thread is always taken, however large it is.
 *
 * A session that an earlier run held back and that did not change since is tried again once a day, after all others and
 * only with the room they leave.
 *
 * @category getters
 */
export const dueAmong = (input: {
  readonly threads: ReadonlyArray<PlacedThread>
  readonly stamps: HashMap.HashMap<string, SessionStamp>
  readonly captured: CapturedSessions
  readonly now: DateTime.Utc
  readonly atMost?: number
}): Due => {
  const { now, stamps, atMost = runSize } = input
  const before = CapturedSessions.stamps(input.captured)
  const heldBack = CapturedSessions.heldBackAt(input.captured)
  // A time that is still to come was noted by a clock that was wrong, so it says nothing.
  const isDaily = !O.exists(
    input.captured.dailyAt,
    (at) => DateTime.isLessThanOrEqualTo(at, now) && at.pipe(DateTime.addDuration(day), DateTime.isGreaterThan(now))
  )
  const isAsIn = (noted: HashMap.HashMap<string, SessionStamp>) => (session: string) =>
    Eq.equals(HashMap.get(stamps, session), HashMap.get(noted, session))
  const wasCaptured = isAsIn(before)
  const wasHeldBack = isAsIn(heldBack)
  /** The threads with a session that is meant, the one that changed longest ago first. */
  const threadsWith = (isMeant: (session: string) => boolean) =>
    pipe(
      input.threads,
      A.map((thread) => {
        const sessions = pipe(
          thread.parts,
          A.map(({ session }) => session),
          A.filter(isMeant)
        )
        const grown = A.map(sessions, (session) => Num.max(0, sizeIn(stamps)(session) - sizeIn(before)(session)))
        return { thread, sessions, added: Num.sumAll(grown) }
      }),
      A.filter(({ sessions }) => A.isReadonlyArrayNonEmpty(sessions)),
      A.sortWith(lastChange, Num.Order)
    )
  const changed = threadsWith((session) => !wasCaptured(session) && !wasHeldBack(session))
  const ready = isDaily ? changed : A.filter(changed, ({ thread }) => !PlacedThread.isActive(now)(thread))
  const taken = within(atMost)(ready)
  const stuck = threadsWith((session) => !wasCaptured(session) && wasHeldBack(session))
  const room = atMost - Num.sumAll(A.map(taken, ({ added }) => added))
  const again = isDaily ? within(room)(stuck) : []
  return {
    sessions: A.flatten([sessionsOf(taken), sessionsOf(again)]),
    threads: taken.length,
    later: ready.length - taken.length,
    held: sessionsOf(stuck).length - sessionsOf(again).length,
    active: changed.length - ready.length,
    isDaily
  }
}
