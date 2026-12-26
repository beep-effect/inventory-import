/**
 * The messages that a Claude Code transcript holds, and the thread that each session is in.
 *
 * **Details**
 *
 * A message is counted where it was written. A copy of it in another session gives a row only where the evidence does
 * not hold the line it was copied from, and then once, however many sessions copied it.
 *
 * **Gotchas**
 *
 * A copy that does not say where it comes from cannot be told from words written twice, and gives a row of its own.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import { LineBytes, Message } from "@beep/agent-record-model/Message"
import { ParserVersion, SessionKey } from "@beep/agent-record-model/Witness"

import { SignLine } from "./ClaudeLine.schema.ts"
import { saidIn } from "./ClaudeMessages.rules.ts"
import type { ReadLine } from "./ClaudeWitness.task.ts"
import type { Copies } from "./CopiedLines.rules.ts"
import { CopyFate } from "./CopiedLines.rules.ts"
import { isBesideParent, sessionOf } from "./SessionFile.rules.ts"
import { grouped } from "./Threads.rules.ts"

const parsedBy = ParserVersion.make("claude-messages@1")

/**
 * What one line says, with a name for the line that every copy of it shares
 *
 * @category models
 */
export interface SaidLine {
  readonly name: string
  readonly messages: A.NonEmptyReadonlyArray<Message>
}

/**
 * The messages of one transcript, and the sessions that it says are in one thread with its own
 *
 * @category models
 */
export interface FileMessages {
  readonly session: string
  readonly sameThreadAs: ReadonlyArray<string>
  readonly lines: ReadonlyArray<SaidLine>
  /** The lines that nothing can be told of. A segment that could not be opened counts as one. */
  readonly unreadLines: number
}

/** A sub-agent's file lies in a folder, or beside its parent's under a name of its own. */
const isMain = (file: string): boolean => !/\/|^agent-/.test(file)

/** Two captures of one file, or two copies of one missing line, give the same name. */
const nameOf = ({ session, copiedFrom, line, file, place }: Message): string =>
  pipe(
    copiedFrom,
    O.map((source) => [source.session, source.line]),
    O.orElse(() => O.map(line, (id) => [session.sessionId, id])),
    O.getOrElse(() => [session.sessionId, file, "at", String(place)]),
    A.join("\n")
  )

/** The session that a transcript belongs to: the one its path names, or its lines where the path names none. */
const sessionIn = (lines: ReadonlyArray<ReadLine>): O.Option<string> =>
  O.flatMap(A.head(lines), ({ segment: { source, file } }) => {
    const byPath = sessionOf({ harness: source.harness, file })
    if (!isBesideParent(file)) return byPath
    const byLines = A.findFirst(lines, ({ name }) => O.flatMap(name, ({ sessionId }) => sessionId))
    return O.orElse(byLines, () => byPath)
  })

/** The sessions that a line itself names: the one it was written in, and the one it was copied from. */
const namedBy = ({ name }: Pick<ReadLine, "name">): ReadonlyArray<string> =>
  A.flatMap(O.toArray(name), ({ sessionId, forkedFrom }) =>
    A.getSomes([sessionId, O.map(forkedFrom, (source) => source.sessionId)])
  )

/**
 * Read what was said in one transcript, or nothing where the file is no transcript of a session.
 *
 * **Details**
 *
 * A line that another session's transcript holds is left out, and so is one copied from an erased session. Their links
 * still count, because the two sessions are one thread.
 *
 * @see {@link saidIn} for who wrote each part of a line
 * @category converting
 */
export const messagesIn = ({
  lines,
  copies
}: {
  readonly lines: ReadonlyArray<ReadLine>
  readonly copies: Pick<Copies, "fates">
}): O.Option<FileMessages> =>
  O.gen(function* () {
    const { segment } = yield* A.head(lines)
    const { source, file, writer } = segment
    yield* O.liftPredicate(file, Str.endsWith(".jsonl"))
    const session = yield* sessionIn(lines)
    const read = A.map(lines, (line) => ({ ...line, sign: O.flatMap(line.record, SignLine.decodeUnknownOption) }))
    const signs = A.filterMap(
      read,
      Filter.fromPredicateOption(({ sign }) => sign)
    )
    const [, said] = A.mapAccum(read, 0, (place, line, at) => {
      const fate = copies.fates.pipe(
        HashMap.get(at),
        O.getOrElse(() => CopyFate.Kept({ copied: O.none(), through: [] }))
      )
      const written = O.all({ sign: line.sign, bytes: line.bytes })
      if (O.isNone(written) || !CopyFate.$is("Kept")(fate)) return [place, O.none<SaidLine>()]
      const { sign, bytes } = written.value
      const behind = pipe(
        [...namedBy(line), ...O.toArray(sessionOf({ harness: source.harness, file })), ...fate.through],
        A.filter((other) => other !== session),
        A.dedupe
      )
      const messages = A.map(saidIn({ line: sign, isMain: isMain(file) }), ({ author, text }, index) =>
        Message.make({
          session: SessionKey.make({ harness: source.harness, sessionId: session }),
          writer,
          repository: source.repository,
          file,
          place: place + index,
          at: SignLine.writtenAt(sign),
          author,
          text,
          segment: line.segment.sha256,
          bytes: LineBytes.make(bytes),
          line: O.filter(sign.uuid, Str.isNonEmpty),
          copiedFrom: fate.copied,
          behind,
          parsedBy
        })
      )
      return [
        place + messages.length,
        A.isReadonlyArrayNonEmpty(messages)
          ? O.some({ name: nameOf(A.headNonEmpty(messages)), messages })
          : O.none<SaidLine>()
      ]
    })
    return {
      session,
      sameThreadAs: A.dedupe(A.flatMap(signs, SignLine.joins)),
      lines: A.getSomes(said),
      // A record of another kind says nothing. One of a known kind that does not decode is unread, as broken JSON is.
      unreadLines: A.filter(
        read,
        ({ sign, record }) => O.isNone(sign) && !O.exists(record, (value) => !SignLine.isJudged(value))
      ).length
    }
  })

/**
 * What is known of a session's place in its thread
 *
 * @category models
 */
export interface SessionPlace {
  readonly sameThreadAs: HashSet.HashSet<string>
  /** When the first dated message of its own was written. */
  readonly begunAt: O.Option<DateTime.Utc>
}

const nowhere: SessionPlace = { sameThreadAs: HashSet.empty(), begunAt: O.none() }

/**
 * Add what one more file says of its session to what the files before it said.
 *
 * @category combinators
 */
export const placeSession = ({
  places,
  read
}: {
  readonly places: HashMap.HashMap<string, SessionPlace>
  readonly read: FileMessages
}): HashMap.HashMap<string, SessionPlace> => {
  const times = A.filterMap(
    A.flatMap(read.lines, ({ messages }) => messages),
    // A copied line keeps the date of the session it was written in, which says nothing of when this one began.
    Filter.fromPredicateOption(({ at, copiedFrom }) => (O.isNone(copiedFrom) ? at : O.none()))
  )
  const known = places.pipe(
    HashMap.get(read.session),
    O.getOrElse(() => nowhere)
  )
  return HashMap.set(places, read.session, {
    sameThreadAs: HashSet.union(known.sameThreadAs, HashSet.fromIterable(read.sameThreadAs)),
    begunAt: A.head(A.sort([...O.toArray(known.begunAt), ...times], DateTime.Order))
  })
}

interface Named {
  readonly session: string
  readonly begunAt: O.Option<DateTime.Utc>
}

/** The earliest first, a session with no dated message last, and by their ids where nothing else tells them apart. */
const byBeginning = Order.combineAll([
  Order.mapInput(Order.Boolean, ({ begunAt }: Named) => O.isNone(begunAt)),
  Order.mapInput(O.makeOrder(DateTime.Order), ({ begunAt }: Named) => begunAt),
  Order.mapInput(Str.Order, ({ session }: Named) => session)
])

/**
 * The thread of each session, named by the session of it that began first.
 *
 * **Details**
 *
 * Two copies of a session that the evidence does not hold are still one thread. The missing session never names it.
 *
 * @see {@link grouped} for what puts two sessions in one thread
 * @category getters
 */
export const threadsOf = (
  places: HashMap.HashMap<string, SessionPlace>
): ReadonlyArray<{ readonly session: string; readonly thread: string }> => {
  const held = places.pipe(
    HashMap.toEntries,
    A.map(([session, { sameThreadAs, begunAt }]) => ({
      session,
      sameThreadAs: A.fromIterable(sameThreadAs),
      begunAt,
      isHeld: true
    }))
  )
  const missing = A.map(
    A.filter(A.dedupe(A.flatMap(held, ({ sameThreadAs }) => sameThreadAs)), (session) => !HashMap.has(places, session)),
    (session) => ({ session, sameThreadAs: A.empty<string>(), begunAt: nowhere.begunAt, isHeld: false })
  )
  return A.flatMap(grouped([...held, ...missing]), (thread) => {
    const present = A.sort(
      A.filter(thread, ({ isHeld }) => isHeld),
      byBeginning
    )
    return O.match(A.head(present), {
      onNone: () => [],
      onSome: (first) => A.map(present, ({ session }) => ({ session, thread: first.session }))
    })
  })
}
