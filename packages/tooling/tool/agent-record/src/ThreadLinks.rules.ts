/**
 * What no line of a session names: which thread asked T3 Code for another one, and that a thread goes on from one that
 * nothing here can find.
 *
 * **Details**
 *
 * T3 Code writes who sent a thread's first message by its own names, which no transcript of Claude Code holds. So a
 * starter is found by its words alone: one thread gave a tool the message that another one opens with, minutes later. The
 * one thing not to break: a thread that T3 Code marks as started is never taken for a person's own. Where its starter is
 * not found, or more than one could be, it is to sort.
 *
 * T3 Code's name finds nobody. A person can clear a thread of T3 Code, and then the same name stands for a new session
 * that no line joins to the one before it. So a name only shows that a match of words may be wrong.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { Doubt, OwnerSigns } from "@beep/agent-record-model/Placement"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { Opening } from "./ClaudeLine.schema.ts"
import { command, handedOver, marksSince, moved, role, thinksLonger } from "./HarnessWords.rules.ts"
import type { Shown } from "./ThreadSigns.rules.ts"
import { ThreadPart, grouped } from "./Threads.rules.ts"

/**
 * What the first message says of its thread: another one started it, it is one that moved to another folder, it goes on
 * from what T3 Code told it of another one, or nothing.
 */
const OpeningKind = LiteralKit(["Started", "Moved", "HandedOver", "Plain"])
type OpeningKind = typeof OpeningKind.Type

/** How T3 Code marks a message that an agent, a schedule or a tool sent. */
const note = /^\[T3 Code: [^\]]*\] ?/

const sender = /^\[T3 Code: the agent in T3 thread "([^"]+)"/

/** T3 Code's own name of the thread whose agent sent a message, where T3 Code gives it. */
const senderIn = (written: string): O.Option<string> => O.fromNullishOr(sender.exec(written)?.[1])

const withoutThinking = Str.replace(thinksLonger, "")

/**
 * Words given to a tool as they are compared with a first message.
 *
 * @see {@link mayOpenWith} for the words of the message
 * @category converting
 */
export const asCompared = (words: string): string => withoutThinking(words)

/** A command as a person or an agent wrote it. Claude Code keeps its name and the words after it apart. */
const asWritten = (words: string): string =>
  pipe(
    O.fromNullishOr(/<command-name>\s*\/?(.*?)<\/command-name>/.exec(words)?.[1]),
    O.filter(() => Str.startsWith("<command-")(words)),
    O.match({
      onNone: () => words,
      onSome: (name) => Str.trim(`/${name} ${/<command-args>(.*?)<\/command-args>/.exec(words)?.[1] ?? ""}`)
    })
  )

/** What the first message of a session says of its thread. */
interface OpeningRead {
  readonly kind: OpeningKind
  /** T3 Code's own name of the thread that sent it. */
  readonly sender: O.Option<string>
  /** The message alone, without what T3 Code put before it. */
  readonly words: string
  readonly at: O.Option<DateTime.Utc>
  /** Whether T3 Code wrote in it that an agent, a schedule or a tool sent it. */
  readonly isMarked: boolean
}

const readOpening = ({ words: said, at, isInT3 }: Opening): OpeningRead => {
  const written = withoutThinking(asWritten(said))
  const unmarked = Str.replace(note, "")(written)
  const task = Str.replace(role, "")(unmarked)
  const isMarked = task !== written
  const read = {
    sender: senderIn(written),
    words: withoutThinking(task),
    at,
    isMarked
  }
  if (handedOver.test(written)) return { ...read, kind: OpeningKind.Enum.HandedOver }
  if (moved.test(unmarked)) return { ...read, kind: OpeningKind.Enum.Moved }
  const isBeforeMarks = !O.exists(at, DateTime.isGreaterThanOrEqualTo(marksSince))
  const isStarted = isMarked || (isInT3 && (isBeforeMarks || command.test(written)))
  return { ...read, kind: isStarted ? OpeningKind.Enum.Started : OpeningKind.Enum.Plain }
}

/** Whether the thread began with this message, which is not so where it goes on from another session. */
const isFirst = ({ kind }: OpeningRead): boolean => OpeningKind.is.Started(kind) || OpeningKind.is.Plain(kind)

/** A message that a thread gave a tool for another one. */
interface Told {
  readonly thread: string
  readonly words: string
}

/** Such a message with the times between which the other one would open with it. */
interface Telling extends Told {
  readonly minimum: DateTime.Utc
  readonly maximum: DateTime.Utc
}

/** The two clocks differ a little, and a thread can wait for a place among those that run. */
const early = Duration.seconds(5)
const late = Duration.minutes(10)

/** How T3 Code sets a person's words apart from an agent's before them in the same message, once that is on one line. */
const personSays = " User message: "

/** A shorter message shows little where T3 Code did not mark it: people and agents write the same few words. */
const longEnough = 40

/** One telling by its thread, words and time. A copy of the thread repeats it. */
const claimOf = ({ thread, words, minimum }: Telling): string => `${thread} ${DateTime.toEpochMillis(minimum)} ${words}`

/**
 * A session, and what shows how it began and what it started
 *
 * @see {@link linkThreads} for what is made of it
 * @category models
 */
export interface SessionStart {
  readonly part: ThreadPart
  readonly opening: O.Option<Opening>
  readonly told: Shown["told"]
  /** Whether it is known which session it is a copy or a later part of. That one shows how the thread began. */
  readonly hasSource: boolean
  /** When sessions that are left out of the count gave a tool the words it opens with, as far as that is known. */
  readonly heardAside?: ReadonlyArray<O.Option<DateTime.Utc>>
}

/** A session among the others: its thread, by the name of its first session, and those that may have started it. */
interface Candidate extends Omit<SessionStart, "opening" | "told" | "heardAside"> {
  readonly thread: string
  readonly opening: O.Option<OpeningRead>
  readonly candidates: HashSet.HashSet<string>
  /** Every message given to a tool that this session may have begun with. */
  readonly claims: ReadonlyArray<string>
  readonly aside: Aside
}

/** Whether a session that is left out may have started a thread: just before it, or whenever it gave the same words. */
interface Aside {
  readonly isNear: boolean
  readonly isEver: boolean
}

/**
 * Whether a thread opens with the words that a tool was given. In a message that T3 Code marks, a person's can follow
 * them, set apart by it. Any other message that only begins with them is another one, or a person who quotes them.
 */
const opensWith = ({ read, told }: { readonly read: OpeningRead; readonly told: string }): boolean =>
  told === read.words || (read.isMarked && Str.startsWith(`${told}${personSays}`)(read.words))

/**
 * What the threads gave a tool that a thread can have opened with at that time. One whose first message has no time can
 * have opened with any of the same words.
 */
const heardFrom =
  (tellings: ReadonlyArray<Telling>) =>
  (read: OpeningRead): ReadonlyArray<Telling> =>
    A.filter(
      isFirst(read) ? tellings : [],
      ({ words: told, minimum, maximum }) =>
        O.match(read.at, { onNone: () => true, onSome: DateTime.between({ minimum, maximum }) }) &&
        opensWith({ read, told })
    )

/**
 * The words that a tool can have been given for a thread that opens with this message, or none where the thread did not
 * begin with it.
 *
 * **Details**
 *
 * It is for a session of which only hashes of such words are kept, so each of them is one whole text.
 *
 * @see {@link asCompared} for the other side
 * @category getters
 */
export const mayOpenWith = (opening: Opening): ReadonlyArray<string> => {
  const read = readOpening(opening)
  if (!isFirst(read)) return []
  if (!read.isMarked) return [read.words]
  const parts = Str.split(personSays)(read.words)
  return A.map(parts, (_, index) => pipe(parts, A.take(index + 1), A.join(personSays)))
}

/** What sessions that are left out may have to do with a thread, by when they gave a tool the words it opens with. */
const asideOf = ({
  opening,
  heard
}: {
  readonly opening: O.Option<OpeningRead>
  readonly heard: ReadonlyArray<O.Option<DateTime.Utc>>
}): Aside => {
  const opened = O.flatMap(opening, ({ at }) => at)
  const isWithin = (longest: O.Option<Duration.Duration>) => (told: O.Option<DateTime.Utc>) =>
    !O.exists(
      O.all([told, opened]),
      ([sent, began]) =>
        DateTime.isGreaterThan(DateTime.subtractDuration(sent, early), began) ||
        O.exists(longest, (one) => DateTime.isLessThan(DateTime.addDuration(sent, one), began))
    )
  return { isNear: A.some(heard, isWithin(O.some(late))), isEver: A.some(heard, isWithin(O.none())) }
}

/** A thread that may have begun with a message given to a tool. */
interface Claimant {
  readonly claim: string
  readonly thread: string
  /** Whether T3 Code marked it, or is known to leave one like it without a mark. A person can have sent any other. */
  readonly isStarted: boolean
}

/** The threads that may have begun with each message given to a tool. */
const claimantsOf = (sessions: ReadonlyArray<Candidate>): Readonly<Record<string, ReadonlyArray<Claimant>>> =>
  pipe(
    A.flatMap(sessions, ({ thread, opening, claims }) =>
      A.map(claims, (claim) => ({
        claim,
        thread,
        isStarted: O.exists(opening, ({ kind }) => OpeningKind.is.Started(kind))
      }))
    ),
    A.groupBy(({ claim }) => claim)
  )

/**
 * Whether a match of words is enough to follow a starter. Each message given to a tool started only one thread, so no
 * other thread may have begun with it, whatever name T3 Code gives its sender. Where T3 Code names the sender of this one,
 * another that it would have marked had an agent sent it is a person's. Where it did not mark the message itself, the
 * words must be long, and T3 Code must be known to leave such a message without a mark. Without a time, nobody knows which
 * of the same messages it was.
 */
const followsWords = (sessions: ReadonlyArray<Candidate>): ((one: Candidate) => boolean) => {
  const claimants = claimantsOf(sessions)
  const isContested = ({ thread, opening, claims }: Candidate): boolean => {
    const isNamed = O.exists(opening, ({ sender: name }) => O.isSome(name))
    const isRival = (other: Claimant): boolean => other.thread !== thread && (other.isStarted || !isNamed)
    return A.some(claims, (claim) => O.exists(R.get(claimants, claim), A.some(isRival)))
  }
  const isPlainEnough = ({ kind, words, at, isMarked }: OpeningRead): boolean =>
    O.isSome(at) && (isMarked || (OpeningKind.is.Started(kind) && words.length >= longEnough))
  return (one) => O.exists(one.opening, isPlainEnough) && !isContested(one)
}

/** The one that there is, or nothing for none and for several. */
const sole = (threads: HashSet.HashSet<string>): O.Option<string> =>
  HashSet.size(threads) === 1 ? threads.pipe(A.fromIterable, A.head) : O.none()

/**
 * Whether T3 Code's name for the sender shows that a match of words may be wrong: another message under that name can only
 * have come from other threads, or one under another name only from this thread. Any message with a match counts here, also
 * one whose own match is not followed.
 */
const isAgainstNames = (sessions: ReadonlyArray<Candidate>): ((one: Candidate) => boolean) => {
  const namedOf = ({ opening, candidates }: Candidate) =>
    opening.pipe(
      O.flatMap((read) => read.sender),
      O.filter(() => !HashSet.isEmpty(candidates)),
      O.map((name) => ({ name, candidates }))
    )
  const named = A.filterMap(sessions, Filter.fromPredicateOption(namedOf))
  return (one) =>
    O.exists(O.all({ message: namedOf(one), thread: sole(one.candidates) }), ({ message, thread }) =>
      A.some(named, ({ name, candidates }) =>
        name === message.name ? !HashSet.has(candidates, thread) : candidates.pipe(sole, O.contains(thread))
      )
    )
}

/**
 * How many sessions follow a starter that no line of them names, for how many none was found, and for how many it is
 * uncertain, because the same words may belong to another thread or to a person
 *
 * @category models
 */
export interface StarterCounts {
  readonly found: number
  readonly unknown: number
  readonly uncertain: number
}

/**
 * A session that follows its starter by its first message alone, and the other threads that gave a tool the same message
 * before it, however long ago
 *
 * @category models
 */
export interface WordsMatch {
  readonly session: string
  /** The thread that is followed, by the name of its first session. */
  readonly starter: string
  readonly others: ReadonlyArray<string>
}

/** What was made of one session: its part, and where it was started, whether by one that was found. */
interface Linked {
  readonly part: ThreadPart
  readonly starter: O.Option<keyof StarterCounts>
}

const withDoubt = ({ part, doubt }: { readonly part: ThreadPart; readonly doubt: Doubt }): ThreadPart =>
  ThreadPart.make(Struct.assign(part, { signs: OwnerSigns.sum([part.signs, OwnerSigns.make({ doubts: [doubt] })]) }))

/** A session that goes on from another one: half of a thread, and what stands before it may be missing. */
const continued = (part: ThreadPart): Linked => ({
  part: withDoubt({ part, doubt: Doubt.Enum.HalfMissing }),
  starter: O.none()
})

/** A session with a first message of its own: it follows its starter, is to sort, or is a person's. */
const begun = (input: {
  readonly part: ThreadPart
  readonly kind: OpeningKind
  readonly candidates: HashSet.HashSet<string>
  /** Whether the only candidate is followed. Otherwise the person may have written the same words, or the names differ. */
  readonly isTrusted: boolean
  readonly aside: Aside
}): Linked => {
  const { part, kind, candidates, isTrusted, aside } = input
  const starter = candidates.pipe(
    sole,
    O.filter(() => isTrusted && !aside.isEver)
  )
  if (O.isSome(starter))
    return { part: ThreadPart.make(Struct.assign(part, { startedBy: [starter.value] })), starter: O.some("found") }
  const isUncertain = aside.isNear || !HashSet.isEmpty(candidates)
  if (!isUncertain && OpeningKind.is.Plain(kind)) return { part, starter: O.none() }
  return {
    part: withDoubt({ part, doubt: Doubt.Enum.StarterUnknown }),
    starter: O.some(isUncertain ? "uncertain" : "unknown")
  }
}

/**
 * Link the sessions that T3 Code started to the threads that asked for them, and doubt those that go on from another one.
 *
 * **Details**
 *
 * A session is started by the one thread that gave a tool its first message, from ten minutes before to five seconds
 * after the session opened with it. That one is not followed where another thread may have begun with the same message, or
 * where T3 Code's names speak against it: one name for two threads, or two names for one. A name never finds a starter.
 *
 * A session that is left out of the count can have started a thread too. Where it gave a tool the same words in that time,
 * nobody knows which of the two it was. Where it did so at any time before, a starter that was found is not followed.
 *
 * A session that names its starter itself is left as it is, and so is a copy or a later half, where a session of the same
 * thread shows how it began. One that opens with a hand-over or a move is half of a thread. A move is not where the
 * session it goes on from is known by a line, but after a hand-over runs of another harness that nobody read may still
 * stand between the two.
 *
 * **Gotchas**
 *
 * T3 Code puts no mark on a command, whoever sent it, and its first versions marked no message at all. So a thread in it
 * that opens with a command, or that is as old as those, is to sort unless its starter is found. A person can send the
 * same words as an agent, so it is found only by a long message that no other thread began with in that time.
 *
 * @see {@link ThreadPart} for the parts it answers with
 * @category getters
 */
export const linkThreads = (
  starts: ReadonlyArray<SessionStart>
): {
  readonly parts: ReadonlyArray<ThreadPart>
  readonly starters: StarterCounts
  readonly matches: ReadonlyArray<WordsMatch>
  /** Those that a session left out of the count may have started. */
  readonly besideOthers: HashSet.HashSet<string>
} => {
  const threads = grouped(A.map(starts, ({ part }) => part))
  const threadOf = HashMap.fromIterable(
    A.flatMap(threads, (parts) => A.map(parts, ({ session }) => [session, A.headNonEmpty(parts).session] as const))
  )
  const inThread = ({ session }: ThreadPart) =>
    threadOf.pipe(
      HashMap.get(session),
      O.getOrElse(() => session)
    )
  const allTold = A.flatMap(starts, ({ part, told }) =>
    A.map(told, ({ words, at }) => ({ at, thread: inThread(part), words: withoutThinking(words) }))
  )
  const tellings = A.filterMap(
    allTold,
    Filter.fromPredicateOption(({ at, thread, words }) =>
      O.map(at, (sent): Telling => ({
        thread,
        words,
        minimum: DateTime.subtractDuration(sent, early),
        maximum: DateTime.addDuration(sent, late)
      }))
    )
  )
  const heard = heardFrom(tellings)
  const sessions = A.map(starts, ({ part, opening: first, hasSource, heardAside = [] }): Candidate => {
    const thread = inThread(part)
    const opening = O.map(first, readOpening)
    const tellings = A.filter(O.match(opening, { onNone: () => [], onSome: heard }), (one) => one.thread !== thread)
    return {
      part,
      hasSource,
      thread,
      opening,
      candidates: HashSet.fromIterable(A.map(tellings, (one) => one.thread)),
      claims: A.map(tellings, claimOf),
      aside: asideOf({ opening, heard: heardAside })
    }
  })
  const isFollowed = followsWords(sessions)
  const isDoubted = isAgainstNames(sessions)
  // Two that are each a copy of the other have no original among them, so then both are judged.
  const originals = HashSet.fromIterable(
    A.map(
      A.filter(sessions, ({ hasSource, opening }) => !hasSource && O.isSome(opening)),
      ({ thread }) => thread
    )
  )
  const isShown = ({ hasSource, thread }: Candidate): boolean => hasSource && HashSet.has(originals, thread)
  const linked = A.map(sessions, (one): Linked => {
    const { part, opening, candidates, aside } = one
    if (O.isNone(opening)) return { part, starter: O.none() }
    const { kind } = opening.value
    if (OpeningKind.is.HandedOver(kind)) return continued(part)
    if (isShown(one)) return { part, starter: O.none() }
    if (OpeningKind.is.Moved(kind)) return continued(part)
    if (A.isReadonlyArrayNonEmpty(part.startedBy)) return { part, starter: O.none() }
    return begun({ part, kind, candidates, aside, isTrusted: isFollowed(one) && !isDoubted(one) })
  })
  /**
   * The threads that gave a tool these words before the message, this session's own and its starter left out. Where either
   * has no time, it may have been before.
   */
  const others = ({ one, starter }: { readonly one: Candidate; readonly starter: string }): ReadonlyArray<string> =>
    O.match(one.opening, {
      onNone: () => [],
      onSome: (read) =>
        A.dedupe(
          A.map(
            A.filter(
              allTold,
              ({ thread, words: told, at }) =>
                thread !== one.thread &&
                thread !== starter &&
                !O.exists(O.all([at, read.at]), ([sent, opened]) =>
                  pipe(opened, DateTime.addDuration(early), DateTime.isLessThan(sent))
                ) &&
                opensWith({ read, told })
            ),
            ({ thread }) => thread
          )
        )
    })
  const matches = A.filterMap(
    A.zip(sessions, linked),
    Filter.fromPredicateOption(([one, { starter: outcome }]) =>
      O.map(O.contains(outcome, "found") ? sole(one.candidates) : O.none(), (starter) => ({
        session: one.part.session,
        starter,
        others: others({ one, starter })
      }))
    )
  )
  const countOf = (outcome: keyof StarterCounts) => A.countBy(linked, ({ starter }) => O.contains(starter, outcome))
  return {
    parts: A.map(linked, ({ part }) => part),
    starters: { found: countOf("found"), unknown: countOf("unknown"), uncertain: countOf("uncertain") },
    matches,
    besideOthers: HashSet.fromIterable(
      A.map(
        A.filter(sessions, ({ aside }) => aside.isEver),
        ({ part }) => part.session
      )
    )
  }
}
