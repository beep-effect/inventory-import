/**
 * Who said what in one line of a Claude Code transcript.
 *
 * **Details**
 *
 * One message can hold a person's words, another agent's and the harness's, one after the other. Each run of words by
 * one author is a part of its own. The one thing not to break: words are a person's only where nothing marks them as
 * anybody else's and the program that recorded them is one that a person types into.
 *
 * **Gotchas**
 *
 * T3 Code's words for a person's message can stand in what an agent or an earlier session wrote. So what follows them
 * has a weaker sign than words that nothing stands before. After a handoff only the last ones count, and what several
 * people and agents said between the handoff and those is read as part of it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Eq from "effect/Equal"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import {
  ByAgent,
  ByHarness,
  ByOtherAgent,
  ByPerson,
  ByUnknown,
  MessageAuthor,
  MessageText
} from "@beep/agent-record-model/Message"

import { SignLine } from "./ClaudeLine.schema.ts"
import {
  inserted,
  insertedBy,
  isCommand,
  isHandover,
  isResume,
  isSender,
  markOf,
  marksSince,
  perhapsPlan,
  personSays
} from "./HarnessWords.rules.ts"

/**
 * One author's words in a line
 *
 * @category models
 */
export interface Said {
  readonly author: MessageAuthor
  readonly text: MessageText
}

/**
 * What is kept of a line for the messages: its words, and what the line says of itself
 *
 * @category models
 */
export interface Spoken {
  /** The harness's own id of the line. */
  readonly id: O.Option<string>
  readonly at: O.Option<DateTime.Utc>
  readonly said: ReadonlyArray<Said>
  /** Every session that the line says is in one thread with its own. */
  readonly joins: ReadonlyArray<string>
}

const notice = ByHarness.make({ sign: "Notice" })
const plan = ByOtherAgent.make({ sign: "Plan" })
const subAgentTask = ByOtherAgent.make({ sign: "SubAgentTask" })
const otherProgram = ByUnknown.make({ sign: "OtherProgram" })

/** The programs that a person types into. */
const prompts: ReadonlyArray<string> = ["cli", "claude-desktop", "claude-vscode"]

/** Where T3 Code can go over to another author inside one message. */
const changes = /(?=\n\n\[T3 Code: |\n\nThe thread you launched, .*, ended: |\n\nUser message:\n)/

/** A stretch of a message, with its author where it was put in. */
interface Piece {
  readonly words: string
  readonly putInBy: O.Option<MessageAuthor>
}

/** A piece with its author, and whether it only carries on what stands before it. */
interface Authored {
  readonly words: string
  readonly author: MessageAuthor
  readonly goesOn: boolean
}

/** How the words of one block are read. */
interface Reading {
  /** Whether T3 Code put the message together. In any other program its fixed words are only quoted. */
  readonly isInT3: boolean
  /** Who wrote words that nothing marks. `isApart` tells whether T3 Code's words for a person's message precede them. */
  readonly usual: (unmarked: { readonly words: string; readonly isApart: boolean }) => MessageAuthor
}

/** Who speaks at a place in a message, where anybody has yet, and whether T3 Code has just gone over to a person. */
interface Speaker {
  readonly author: O.Option<MessageAuthor>
  readonly isApart: boolean
}

const nobody: Speaker = { author: O.none(), isApart: false }

const piecesOf = ({ words, isInT3 }: { readonly words: string; readonly isInT3: boolean }): ReadonlyArray<Piece> => {
  const written = (part: string): ReadonlyArray<Piece> =>
    A.map(isInT3 ? Str.split(part, changes) : [part], (piece) => ({ words: piece, putInBy: O.none() }))
  const [end, found] = A.mapAccum(A.fromIterable(Str.matchAll(inserted)(words)), 0, (from, match) => {
    const start = P.isNumber(match.index) ? match.index : from
    const cut: Piece = { words: match[0], putInBy: O.some(insertedBy(match[0])) }
    return [start + match[0].length, [...written(Str.slice(from, start)(words)), cut]] as const
  })
  return [...A.flatten(found), ...written(Str.slice(end)(words))]
}

const isPersonMark = ({ words, putInBy }: Piece): boolean => O.isNone(putInBy) && Str.startsWith(personSays)(words)
const isChange = ({ words, putInBy }: Piece): boolean => O.isNone(putInBy) && O.contains(Str.search(changes)(words), 0)

/** A piece that nobody put in, its place among the others, and who speaks before it. */
interface Place {
  readonly now: Speaker
  readonly piece: Piece
  readonly at: number
}

/** Whether the message is known to come from another agent, or from who T3 Code named. */
const isSent = (author: MessageAuthor): boolean => MessageAuthor.guards.OtherAgent(author) || isSender(author)

/** Give each piece of a block its author. `before` is who spoke last in the message. */
const authored = ({
  words,
  reading: { isInT3, usual },
  before
}: {
  readonly words: string
  readonly reading: Reading
  readonly before: Speaker
}): readonly [Speaker, ReadonlyArray<Authored>] => {
  const pieces = piecesOf({ words, isInT3 })
  const lastMark = isInT3 ? A.findLastIndex(pieces, isPersonMark) : O.none()

  /** What T3 Code tells the agent before a person's words has no mark of its own. */
  const isContext = (at: number): boolean =>
    isInT3 && O.exists(A.findFirst(A.drop(pieces, at + 1), isChange), isPersonMark)

  /** The words of a piece without T3 Code's own for a person's message, after which nobody has spoken yet. */
  const opened = ({ now, piece }: Place): { readonly from: Speaker; readonly said: string } =>
    isInT3 && isPersonMark(piece)
      ? { from: { author: O.none(), isApart: true }, said: Str.slice(personSays.length)(piece.words) }
      : { from: now, said: piece.words }

  const spoken = (place: Place): readonly [Speaker, Authored] => {
    const { from, said } = opened(place)
    const unmarked = O.getOrElse(from.author, () =>
      !from.isApart && isContext(place.at) ? notice : usual({ words: said, isApart: from.isApart })
    )
    // Only a person approves a plan, so what somebody else sent stays theirs where it opens as one.
    const marked = O.filter(markOf(said), (mark) => !(Eq.equals(mark, perhapsPlan) && isSent(unmarked)))
    const author = O.getOrElse(marked, () => unmarked)
    // A blank piece names nobody: the words after what was put in here are still to come.
    const after = Str.hasNonWhitespace(said) ? { author: O.some(author), isApart: false } : from
    return [after, { words: said, author, goesOn: !from.isApart && O.isNone(marked) }]
  }

  /** Who handed over what was said elsewhere, as long as the piece is part of that. */
  const handedOverBy = ({ now, at }: Place): O.Option<MessageAuthor> =>
    O.contains(lastMark, at) ? O.none() : O.filter(now.author, isHandover)

  return A.mapAccum(pieces, before, (now, piece, at) => {
    if (O.isSome(piece.putInBy)) return [now, { words: piece.words, author: piece.putInBy.value, goesOn: false }]
    const place: Place = { now, piece, at }
    return O.match(handedOverBy(place), {
      onNone: () => spoken(place),
      onSome: (author) => [now, { words: piece.words, author, goesOn: true }]
    })
  })
}

/** Each run of pieces that one author wrote without a break, as one text. A blank one is left out. */
const joined = (parts: ReadonlyArray<Authored>): ReadonlyArray<Said> => {
  if (!A.isReadonlyArrayNonEmpty(parts)) return []
  const runs = A.groupWith(parts, (later, head) => later.goesOn && Eq.equals(later.author, head.author))
  return A.filterMap(
    runs,
    Filter.fromPredicateOption((run) =>
      pipe(
        A.map(run, ({ words }) => words),
        A.join(""),
        Str.trim,
        MessageText.ofWords,
        O.map((text) => ({ author: A.headNonEmpty(run).author, text }))
      )
    )
  )
}

/**
 * Who wrote words in T3 Code that nothing marks. It marks no command and no step of a workflow, and at first marked
 * nothing.
 */
const inT3Code =
  (line: SignLine): Reading["usual"] =>
  ({ words, isApart }) => {
    if (isResume(words)) return notice
    const isMarkedThen = O.exists(SignLine.writtenAt(line), DateTime.isGreaterThanOrEqualTo(marksSince))
    return isMarkedThen && !isCommand(words)
      ? ByPerson.make({ sign: isApart ? "SetApartInT3" : "UnmarkedInT3" })
      : otherProgram
  }

/** Who gave an answer that nothing marks. T3 Code marks messages and no answer, so there a missing mark shows less. */
const inAnswer =
  (usual: Reading["usual"]): Reading["usual"] =>
  (unmarked) => {
    const author = usual(unmarked)
    return author.sign === "UnmarkedInT3" ? ByPerson.make({ sign: "AnsweredInT3" }) : author
  }

/**
 * Who wrote words that nothing marks in a program that a person types into. A `claude -p` that an agent runs in the
 * terminal gives the terminal as its program too, and only what its prompt came through tells it from a person's.
 */
const atPrompt = ({ entrypoint, promptSource }: SignLine): MessageAuthor => {
  if (O.contains(promptSource, "suggestion_accepted")) return ByPerson.make({ sign: "SuggestionAccepted" })
  return O.contains(entrypoint, "cli") && O.contains(promptSource, "sdk")
    ? otherProgram
    : ByPerson.make({ sign: "TypedAtPrompt" })
}

/** Who wrote words that nothing marks, by the program that recorded them. */
const byProgram = (line: SignLine): Reading["usual"] => {
  const always = (author: MessageAuthor) => () => author
  if (O.exists(SignLine.sentBy(line), (kind) => kind !== "human")) return always(otherProgram)
  return O.match(line.entrypoint, {
    onNone: () => always(ByUnknown.make({ sign: "NoProgram" })),
    onSome: (program) => {
      if (A.contains(prompts, program)) return always(atPrompt(line))
      return program === "t3-code" ? inT3Code(line) : always(otherProgram)
    }
  })
}

/** The author of a part, where the line itself tells whether it is a plan that a person approved. */
const settled =
  (line: SignLine) =>
  (said: Said): Said =>
    O.isSome(line.planContent) && Eq.equals(said.author, perhapsPlan) ? { ...said, author: plan } : said

/** The one author of a whole line, where the line itself names them. */
const byLine = (line: SignLine): O.Option<MessageAuthor> => {
  if (line.isCompactSummary) return O.some(ByHarness.make({ sign: "Summary" }))
  if (line.isMeta) return O.some(ByHarness.make({ sign: "Note" }))
  if (SignLine.isAnswer(line)) return O.some(SignLine.isMadeUp(line) ? notice : ByAgent.make({}))
  return SignLine.isNotice(line) ? O.some(notice) : O.none()
}

/**
 * What a line says, in its order, with who wrote each part.
 *
 * **Details**
 *
 * `isMain` tells whether the line is from the session's own transcript. In a sub-agent's file an agent wrote what
 * stands where a person's words would. What a person answered when they refused a tool's use, or on a plan, is theirs
 * there too. Thinking, tool uses and what a tool answered are left out.
 *
 * @see {@link Said} for one part
 * @category getters
 */
export const saidIn = ({
  line,
  isMain
}: {
  readonly line: SignLine
  readonly isMain: boolean
}): ReadonlyArray<Said> => {
  const said = SignLine.said(line)
  const whole = byLine(line)
  if (O.isSome(whole)) {
    return A.flatMap(said, ({ words }) => joined([{ words, author: whole.value, goesOn: false }]))
  }
  const byPrompt = byProgram(line)
  const reading: Reading =
    !isMain || line.isSidechain
      ? { isInT3: false, usual: () => subAgentTask }
      : { isInT3: SignLine.isInT3(line), usual: byPrompt }
  const [, parts] = A.mapAccum(said, nobody, (sender, { words, isReply }) => {
    if (isReply) {
      const [, answer] = authored({ words, reading: { isInT3: false, usual: inAnswer(byPrompt) }, before: nobody })
      return [sender, joined(answer)]
    }
    const [after, found] = authored({ words, reading, before: sender })
    // A sender's mark holds for the later blocks of the message. Anybody else is found again in each.
    return [O.exists(after.author, isSender) ? after : nobody, joined(found)]
  })
  return A.map(A.flatten(parts), settled(line))
}

/** A sub-agent's file lies in a folder, or beside its parent's under a name of its own. */
const isMain = (file: string): boolean => !/\/|^agent-/.test(file)

/**
 * What a line says and names, or nothing where it is of no known kind.
 *
 * **Details**
 *
 * It needs no other line. Nothing else of the record is kept, so a tool's answer can be let go once the line is read.
 *
 * @see {@link saidIn} for who wrote each part
 * @category converting
 */
export const spokenIn = ({
  record,
  file
}: {
  /** The line as plain data. */
  readonly record: unknown
  /** The transcript it stands in, by its path under the projects folder. */
  readonly file: string
}): O.Option<Spoken> =>
  O.map(SignLine.decodeUnknownOption(record), (line) => ({
    id: O.filter(line.uuid, Str.isNonEmpty),
    at: SignLine.writtenAt(line),
    said: saidIn({ line, isMain: isMain(file) }),
    joins: SignLine.joins(line)
  }))
