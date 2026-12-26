/**
 * What `agents search` prints: the messages it found, and how complete the search was.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { flow, pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { AuthorKind } from "@beep/agent-record-model/Message"
import type { FoundMessage, MessagesFound } from "@beep/agent-record-model/MessageSearch"

/**
 * Each kind of author as the command writes it and takes it.
 *
 * @category constants
 */
export const authorWords = {
  Person: "person",
  Agent: "agent",
  OtherAgent: "other-agent",
  Harness: "harness",
  Unknown: "unknown"
} as const satisfies Record<AuthorKind, string>

/** How many characters of a long message are shown, and how many of them stand before the first word found. */
const shown = 300
const before = 100

/** Characters that could move the cursor, colour the terminal or turn the reading order. */
const unprintable = /[\p{Cc}\p{Cs}\u2028\u2029\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu

const inOneLine = flow(Str.normalize("NFC"), Str.replace(/\s+/gu, " "), Str.replace(unprintable, ""))
const oneLine = flow(inOneLine, Str.trim)

/**
 * Small letters that taking away case and accent leaves apart from their own capital, each with what the search takes
 * it for. The first of the last pair is the micro sign, and the second the Greek letter.
 *
 * @category constants
 */
export const sameLetters = [
  ["ß", "ss"],
  ["ς", "σ"],
  ["ı", "i"],
  ["\u00b5", "\u03bc"]
] as const

/** One letter without case or accent, as the search compares it. A few letters become several, and a lone mark none. */
const plainLetter = (letter: string): string =>
  A.reduce(
    sameLetters,
    pipe(letter, Str.normalize("NFD"), Str.replace(/\p{M}/gu, ""), Str.normalize("NFC"), Str.toLowerCase),
    (plainer: string, [from, to]) => Str.replaceAll(from, to)(plainer)
  )

/** Each letter by itself, since the case of some depends on where they stand in a word. */
const plain = (text: string): string => A.join(A.map(A.fromIterable(text), plainLetter), "")

/** Where a text's own letter stands, of which the plain text holds a part at some place. */
const placeIn = ({ text, plainAt }: { readonly text: string; readonly plainAt: number }): number => {
  const starts = A.scan(A.fromIterable(text), { at: 0, plainAt: 0 }, (start, letter) => ({
    at: start.at + letter.length,
    plainAt: start.plainAt + plainLetter(letter).length
  }))
  return A.findLast(starts, (start) => start.plainAt <= plainAt).pipe(
    O.match({ onNone: () => 0, onSome: ({ at }) => at })
  )
}

/** The part of a message around the first of the words it holds. */
const excerpt = ({ text, words }: { readonly text: string; readonly words: ReadonlyArray<string> }): string => {
  const whole = oneLine(text)
  if (whole.length <= shown) return whole
  const folded = plain(whole)
  // A space at either end of a word counts, as it does in the search.
  const places = A.getSomes(A.map(words, (word) => Str.indexOf(plain(inOneLine(word)))(folded)))
  const from = A.match(places, {
    onEmpty: () => 0,
    onNonEmpty: (some) => Num.max(0, placeIn({ text: whole, plainAt: A.min(some, Num.Order) }) - before)
  })
  const part = pipe(whole, Str.slice(from, from + shown), Str.replace(unprintable, ""), Str.trim)
  return `${from > 0 ? "…" : ""}${part}${from + shown < whole.length ? "…" : ""}`
}

const wholeText = (text: string): ReadonlyArray<string> =>
  A.map(Str.split(text, /\r?\n/u), (line) => pipe(line, Str.replaceAll("\t", "  "), Str.replace(unprintable, "")))

const minute = (at: DateTime.Utc): string =>
  `${pipe(DateTime.formatIso(at), Str.slice(0, 16), Str.replace("T", " "))} UTC`

const messageLines =
  ({ words, whole }: { readonly words: ReadonlyArray<string>; readonly whole: boolean }) =>
  ({ thread, message }: FoundMessage): ReadonlyArray<string> => {
    const { at, author, repository, session, text } = message
    const when = O.match(at, { onNone: () => "no time", onSome: minute })
    const inThread = thread === session.sessionId ? "" : `, thread ${oneLine(thread)}`
    return [
      `${when}  ${authorWords[author.kind]} (${author.sign})  ${repository}`,
      `  session ${oneLine(session.sessionId)}${inThread}`,
      ...A.map(whole ? wholeText(text) : [excerpt({ text, words })], (line) => `  ${line}`),
      ""
    ]
  }

const counted = ({ count, says }: { readonly count: number; readonly says: string }): O.Option<string> =>
  O.map(O.liftPredicate(Num.isGreaterThan(0))(count), (some) => `${says}: ${some}.`)

/** When the messages were gathered, and what no search here can find. */
const coverageLines = (coverage: MessagesFound["coverage"]): ReadonlyArray<string> => [
  `Gathered ${minute(coverage.builtAt)} from Claude Code's transcripts. Codex, Grok and T3 Code's own table are not searched.`,
  ...A.getSomes([
    counted({ count: coverage.unreadLines, says: "Lines that could not be read, so not searched" }),
    counted({ count: coverage.copiesOfErased, says: "Lines copied from an erased session, so left out" }),
    counted({ count: coverage.unresolvedCopies, says: "Copied lines whose source is not here, so perhaps found twice" })
  ])
]

const totalLine = ({ total, messages }: MessagesFound): string => {
  if (total === 0) return "No message holds all of these words."
  if (total > messages.length)
    return `Showing the newest ${messages.length} of ${total} messages. Raise --limit for more.`
  return `${total} message${total === 1 ? "" : "s"} found.`
}

/**
 * The messages found, the newest first, then how many there are and how complete the search was.
 *
 * **Details**
 *
 * A long message is cut to the part around the first word found, unless the whole is asked for. Characters that could
 * act on the terminal are left out.
 *
 * @category formatting
 */
export const foundLines = ({
  found,
  words,
  whole
}: {
  readonly found: MessagesFound
  readonly words: ReadonlyArray<string>
  readonly whole: boolean
}): ReadonlyArray<string> => [
  ...A.flatMap(found.messages, messageLines({ words, whole })),
  totalLine(found),
  ...coverageLines(found.coverage)
]
