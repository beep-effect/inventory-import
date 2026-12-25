/**
 * The links between threads that no line of a session names: which thread asked T3 Code for another one, and which
 * thread a hand-over goes on from.
 *
 * **Details**
 *
 * T3 Code writes who sent a thread's first message by its own names, which no transcript of Claude Code holds. So a
 * starter is found by its words: one thread gave a tool the message that another one opens with, minutes later. The one
 * thing not to break: a thread that T3 Code marks as started is never taken for a person's own. Where its starter is not
 * found, or more than one could be, it is to sort.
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

import type { Opening, Shown } from "./ThreadSigns.rules.ts"
import { ThreadPart, grouped } from "./Threads.rules.ts"

/**
 * What the first message says of its thread: another one started it, it is one that moved to another folder, it goes on
 * from what T3 Code told it of another one, or nothing.
 */
const OpeningKind = LiteralKit(["Started", "Moved", "HandedOver", "Plain"])
type OpeningKind = typeof OpeningKind.Type

/** What T3 Code puts before the whole message where the person chose the longest thinking. */
const thinksLonger = /^Ultrathink: ?/

/** How T3 Code marks a message that an agent, a schedule or a tool sent. */
const note = /^\[T3 Code: [^\]]*\] ?/

/** How T3 Code begins the task of an agent that it gives a role. */
const role = /^Act as the .{1,200}? sub-agent for this task\. ?/

/** What T3 Code tells a thread once it stands in its new folder. */
const moved = /^Handoff succeeded\. You're in the new worktree/

/** How a message begins where T3 Code put before it what was said in another session. That stands before any mark. */
const handedOver = /^(?:Context handoff \(|You are in a side chat beside the main thread\.)/

/** A command to the harness. T3 Code puts no mark on one, so in it nobody knows whether a person sent it. */
const command = /^(?:\/|\p{Sc}[a-zA-Z0-9:_-]*[a-zA-Z])/u

/** Threads that began earlier were started by a T3 Code that marked no message, whoever sent it. */
const marksSince = DateTime.makeUnsafe("2026-11-21T00:00:00Z")

const sender = /^\[T3 Code: the agent in T3 thread "([^"]+)"/

/** The ways in which a hand-over names the thread it goes on from. */
const handOverFrom = [
  /^Context handoff \([^)]*\): Provider context handoff\. Thread: (\S+?)\. Covered /,
  /^Context handoff \([^)]*\): From thread (\S+?), runs /,
  /^Context handoff \([^)]*\)\. \d+ handoff records; .*?t3_thread_read\(\{threadId:"([^"]+)"/,
  /^You are in a side chat .*? Use t3_thread_read on thread (\S+) to see the main thread's live state\./
]

const withoutThinking = Str.replace(thinksLonger, "")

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
  /** T3 Code's own name of the thread that sent it, or that it goes on from. */
  readonly thread: O.Option<string>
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
  const read = { words: withoutThinking(task), at, isMarked }
  const nameIn = (patterns: ReadonlyArray<RegExp>) =>
    A.findFirst(patterns, (pattern) => O.fromNullishOr(pattern.exec(written)?.[1]))
  if (handedOver.test(written)) return { ...read, kind: OpeningKind.Enum.HandedOver, thread: nameIn(handOverFrom) }
  const thread = nameIn([sender])
  if (moved.test(unmarked)) return { ...read, kind: OpeningKind.Enum.Moved, thread }
  const isBeforeMarks = !O.exists(at, DateTime.isGreaterThanOrEqualTo(marksSince))
  const isStarted = isMarked || (isInT3 && (isBeforeMarks || command.test(written)))
  return { ...read, kind: isStarted ? OpeningKind.Enum.Started : OpeningKind.Enum.Plain, thread }
}

/** Whether the thread began with this message, which is not so where it goes on from another session. */
const isFirst = ({ kind }: OpeningRead): boolean => OpeningKind.is.Started(kind) || OpeningKind.is.Plain(kind)

/** A message that a thread gave a tool for another one, and between which times that one would open with it. */
interface Telling {
  readonly thread: string
  readonly words: string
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
}

/** A session among the others: its thread, by the name of its first session, and those that may have started it. */
interface Candidate extends Omit<SessionStart, "opening" | "told"> {
  readonly thread: string
  readonly opening: O.Option<OpeningRead>
  readonly candidates: HashSet.HashSet<string>
  /** Every message given to a tool that this session may have begun with. */
  readonly claims: ReadonlyArray<string>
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

/** A thread that may have begun with a message given to a tool. */
interface Claimant {
  readonly claim: string
  readonly thread: string
  readonly name: O.Option<string>
  /** Whether T3 Code marked it, or is known to leave one like it without a mark. A person can have sent any other. */
  readonly isStarted: boolean
}

/** The threads that may have begun with each message given to a tool, and what T3 Code says there of the sender. */
const claimantsOf = (sessions: ReadonlyArray<Candidate>): Readonly<Record<string, ReadonlyArray<Claimant>>> =>
  pipe(
    A.flatMap(sessions, ({ thread, opening, claims }) =>
      A.map(claims, (claim) => ({
        claim,
        thread,
        name: O.flatMap(opening, (read) => read.thread),
        isStarted: O.exists(opening, ({ kind }) => OpeningKind.is.Started(kind))
      }))
    ),
    A.groupBy(({ claim }) => claim)
  )

/**
 * Whether a match of words is enough to follow a starter. Each message given to a tool started only one thread, so no
 * other thread may have begun with it. Where T3 Code names the sender, one that carries the same name may, because it
 * has the same starter, and so may one that T3 Code would have marked, because a person can have sent that. Where it did
 * not mark the message itself, the words must be long, and T3 Code must be known to leave such a message without a mark.
 * Without a time, nobody knows which of the same messages it was.
 */
const followsWords = (sessions: ReadonlyArray<Candidate>): ((one: Candidate) => boolean) => {
  const claimants = claimantsOf(sessions)
  const isContested = ({ thread, opening, claims }: Candidate): boolean => {
    const own = O.flatMap(opening, (read) => read.thread)
    const isRival = (other: Claimant): boolean =>
      other.thread !== thread && !O.exists(own, (name) => !other.isStarted || O.contains(other.name, name))
    return A.some(claims, (claim) => O.exists(R.get(claimants, claim), A.some(isRival)))
  }
  const isPlainEnough = ({ kind, words, at, isMarked }: OpeningRead): boolean =>
    O.isSome(at) && (isMarked || (OpeningKind.is.Started(kind) && words.length >= longEnough))
  return (one) => O.exists(one.opening, isPlainEnough) && !isContested(one)
}

/** The one that there is, or nothing for none and for several. */
const sole = (threads: HashSet.HashSet<string>): O.Option<string> =>
  HashSet.size(threads) === 1 ? threads.pipe(A.fromIterable, A.head) : O.none()

/** The sessions that name a thread of T3 Code, by that name: those that began with their message, or the others. */
const naming = (input: { readonly sessions: ReadonlyArray<Candidate>; readonly areFirst: boolean }) =>
  pipe(
    input.sessions,
    A.filterMap(
      Filter.fromPredicateOption((one) =>
        pipe(
          one.opening,
          O.filter((read) => isFirst(read) === input.areFirst),
          O.flatMap((read) => read.thread),
          O.map((name) => ({ name, one }))
        )
      )
    ),
    A.groupBy(({ name }) => name)
  )

/** The threads that hold a session of a kind. */
const threadsWith = (sessions: ReadonlyArray<Candidate>) => (isOne: (one: Candidate) => boolean) =>
  HashSet.fromIterable(A.map(A.filter(sessions, isOne), ({ thread }) => thread))

/** The thread that each message under one name can have come from. Nothing where they have none in common. */
interface Meaning {
  readonly name: string
  readonly thread: O.Option<string>
}

/** What a name stands for. There is no answer while no message tells, or while several threads could be it. */
const meaningOf = (input: {
  readonly name: string
  readonly senders: ReadonlyArray<HashSet.HashSet<string>>
}): O.Option<Meaning> =>
  A.match(
    A.filter(input.senders, (some) => !HashSet.isEmpty(some)),
    {
      onEmpty: () => O.none(),
      onNonEmpty: ([first, ...rest]) => {
        const common = A.reduce(rest, first, (both, more) => HashSet.intersection(both, more))
        const thread = sole(common)
        return HashSet.isEmpty(common) || O.isSome(thread) ? O.some({ name: input.name, thread }) : O.none()
      }
    }
  )

/**
 * Which thread each name of T3 Code stands for. Every thread that it started tells who may have sent its first message,
 * and only the starter is among them each time. A name that contradicts itself, or two names for one thread, show that a
 * match was wrong, so none of them is followed. A name counts for a thread as soon as one message under it can only have
 * come from there, even where the others show that the name stands for no thread.
 *
 * A message that another thread may have begun with teaches no name. A session that goes on from the thread is another
 * part of it, so one that such a part may have sent does not tell where the thread began either. Both can still show that
 * a name learnt from another message is wrong.
 */
const namedThreads = (input: {
  readonly sessions: ReadonlyArray<Candidate>
  /** Whether a match of words is enough to follow it, and so to learn from it. */
  readonly isTrusted: (one: Candidate) => boolean
}): HashMap.HashMap<string, O.Option<string>> => {
  const { sessions, isTrusted } = input
  const begunIn = threadsWith(sessions)(({ opening }) => O.exists(opening, isFirst))
  const later = naming({ sessions, areFirst: false })
  const meanings = A.filterMap(
    R.toEntries(naming({ sessions, areFirst: true })),
    Filter.fromPredicateOption(([name, started]) => {
      const parts = pipe(
        O.getOrElse(R.get(later, name), () => []),
        A.map(({ one }) => one.thread),
        A.filter((thread) => !HashSet.has(begunIn, thread)),
        HashSet.fromIterable
      )
      const teachers = A.filter(
        started,
        ({ one }) => isTrusted(one) && one.candidates.pipe(HashSet.intersection(parts), HashSet.isEmpty)
      )
      const taught = meaningOf({ name, senders: A.map(teachers, ({ one }) => one.candidates) })
      const senders = A.map(started, ({ one }) => HashSet.difference(one.candidates, parts))
      const learnt = O.flatMap(taught, (one) => one.thread)
      return O.map(meaningOf({ name, senders }), ({ thread }) => ({
        name,
        thread,
        isTaught: O.isSome(learnt),
        claimed: HashSet.fromIterable(
          A.getSomes([thread, learnt, ...A.map(started, ({ one }) => sole(one.candidates))])
        )
      }))
    })
  )
  const isNamedOnce = (thread: string): boolean =>
    A.countBy(meanings, ({ claimed }) => HashSet.has(claimed, thread)) === 1
  const judged = A.map(meanings, ({ name, thread, isTaught }) => ({
    name,
    thread: O.filter(thread, isNamedOnce),
    isTaught
  }))
  const known = A.filter(judged, ({ thread, isTaught }) => isTaught || O.isNone(thread))
  return HashMap.fromIterable(A.map(known, ({ name, thread }) => [name, thread] as const))
}

/**
 * How many sessions follow a starter that no line of them names, for how many none was found, and for how many it is
 * uncertain, because several threads or a person may have sent the first message
 *
 * @category models
 */
export interface StarterCounts {
  readonly found: number
  readonly unknown: number
  readonly uncertain: number
}

/** What was made of one session: its part, and where it was started, whether by one that was found. */
interface Linked {
  readonly part: ThreadPart
  readonly starter: O.Option<keyof StarterCounts>
}

const withDoubt = ({ part, doubt }: { readonly part: ThreadPart; readonly doubt: Doubt }): ThreadPart =>
  ThreadPart.make(Struct.assign(part, { signs: OwnerSigns.sum([part.signs, OwnerSigns.make({ doubts: [doubt] })]) }))

/**
 * A session that goes on from another one: joined to it, or half of a thread whose other half is missing. After a
 * hand-over it is always half of one, because runs of another harness that nobody read may stand between the two.
 */
const continued = (input: {
  readonly part: ThreadPart
  readonly kind: OpeningKind
  readonly from: O.Option<string>
}): Linked => {
  const { part, kind, from } = input
  const joined = O.match(from, {
    onNone: () => part,
    onSome: (thread) => ThreadPart.make(Struct.assign(part, { sameThreadAs: A.dedupe([...part.sameThreadAs, thread]) }))
  })
  const isHalf = O.isNone(from) || OpeningKind.is.HandedOver(kind)
  return { part: isHalf ? withDoubt({ part: joined, doubt: Doubt.Enum.HalfMissing }) : joined, starter: O.none() }
}

/** A session with a first message of its own: it follows its starter, is to sort, or is a person's. */
const begun = (input: {
  readonly part: ThreadPart
  readonly kind: OpeningKind
  readonly candidates: HashSet.HashSet<string>
  /** Whether the only candidate is followed. Otherwise the person may have written the same words. */
  readonly isTrusted: boolean
  /** What the name in its message stands for. Nothing inside where the messages under that name contradict each other. */
  readonly meant: O.Option<O.Option<string>>
  readonly byName: O.Option<string>
}): Linked => {
  const { part, kind, candidates, isTrusted, meant, byName } = input
  const isContradicted = O.exists(meant, O.isNone)
  const starter = pipe(
    sole(candidates),
    O.filter(() => isTrusted),
    O.orElse(() => byName),
    O.filter(() => !isContradicted)
  )
  if (O.isSome(starter))
    return { part: ThreadPart.make(Struct.assign(part, { startedBy: [starter.value] })), starter: O.some("found") }
  const isUncertain = isContradicted || !HashSet.isEmpty(candidates)
  if (!isUncertain && OpeningKind.is.Plain(kind)) return { part, starter: O.none() }
  return {
    part: withDoubt({ part, doubt: Doubt.Enum.StarterUnknown }),
    starter: O.some(isUncertain ? "uncertain" : "unknown")
  }
}

/**
 * Link the sessions that T3 Code started or handed over to the threads they come from.
 *
 * **Details**
 *
 * A session is started by the one thread that gave a tool its first message, from ten minutes before to five seconds
 * after the session opened with it. Threads found in this way also teach which thread a name of T3 Code stands for, and
 * that name finds the starter of the others. Neither way is followed where the messages under one name contradict each
 * other, or where two names would stand for one session, and any message under a name counts for that.
 *
 * A session that names its starter itself is left as it is, and so is a copy or a later half, where a session of the same
 * thread shows how it began. One that opens with a hand-over is always half of a thread, and one that opens with a move is
 * joined by the name in it, or doubted.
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
): { readonly parts: ReadonlyArray<ThreadPart>; readonly starters: StarterCounts } => {
  const threads = grouped(A.map(starts, ({ part }) => part))
  const threadOf = HashMap.fromIterable(
    A.flatMap(threads, (parts) => A.map(parts, ({ session }) => [session, A.headNonEmpty(parts).session] as const))
  )
  const inThread = ({ session }: ThreadPart) =>
    threadOf.pipe(
      HashMap.get(session),
      O.getOrElse(() => session)
    )
  const heard = heardFrom(
    A.flatMap(starts, ({ part, told }) =>
      A.filterMap(
        told,
        Filter.fromPredicateOption(({ words, at }) =>
          O.map(at, (sent) => ({
            thread: inThread(part),
            words: withoutThinking(words),
            minimum: DateTime.subtractDuration(sent, early),
            maximum: DateTime.addDuration(sent, late)
          }))
        )
      )
    )
  )
  const sessions = A.map(starts, ({ part, opening: first, hasSource }): Candidate => {
    const thread = inThread(part)
    const opening = O.map(first, readOpening)
    const tellings = A.filter(O.match(opening, { onNone: () => [], onSome: heard }), (one) => one.thread !== thread)
    return {
      part,
      hasSource,
      thread,
      opening,
      candidates: HashSet.fromIterable(A.map(tellings, (one) => one.thread)),
      claims: A.map(tellings, claimOf)
    }
  })
  const isTrusted = followsWords(sessions)
  const named = namedThreads({ sessions, isTrusted })
  // Two that are each a copy of the other have no original among them, so then both are judged.
  const originals = threadsWith(sessions)(({ hasSource, opening }) => !hasSource && O.isSome(opening))
  const isShown = ({ hasSource, thread }: Candidate): boolean => hasSource && HashSet.has(originals, thread)
  const linked = A.map(sessions, (one): Linked => {
    const { part, thread, opening, candidates } = one
    if (O.isNone(opening)) return { part, starter: O.none() }
    const { kind, thread: name } = opening.value
    const meant = O.flatMap(name, (said) => HashMap.get(named, said))
    const byName = meant.pipe(
      O.flatten,
      O.filter((other) => other !== thread)
    )
    if (OpeningKind.is.HandedOver(kind)) return continued({ part, kind, from: byName })
    if (isShown(one)) return { part, starter: O.none() }
    if (OpeningKind.is.Moved(kind)) return continued({ part, kind, from: byName })
    if (A.isReadonlyArrayNonEmpty(part.startedBy)) return { part, starter: O.none() }
    return begun({ part, kind, candidates, isTrusted: isTrusted(one), meant, byName })
  })
  const countOf = (outcome: keyof StarterCounts) => A.countBy(linked, ({ starter }) => O.contains(starter, outcome))
  return {
    parts: A.map(linked, ({ part }) => part),
    starters: { found: countOf("found"), unknown: countOf("unknown"), uncertain: countOf("uncertain") }
  }
}
