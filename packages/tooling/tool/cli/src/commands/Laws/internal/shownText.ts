/**
 * A Markdown text with each HTML comment taken out, as a reader of the page sees it. A comment opens at a literal
 * `<!--` wherever it stands and ends at the first `-->` or `--!>` after it, or at the text's end; `<!-->` and `<!--->`
 * are empty, as HTML reads them. In prose nothing is put where a comment was, so two words it stood between are read
 * joined, as the page shows them. Inside code (a code span, a fenced block, an indented block) the page shows the
 * comment as written, so a mark no path or reason holds (U+FFFC) stands where it was: what it hides stays unread, and
 * the words on either side are never read joined.
 *
 * The one thing not to break: where the reader cannot tell code from prose, it reads code. A line indented four
 * columns or more is code, a list's continuation included; a fence runs to its closing run or the text's end, past
 * the end of a quote; and a comment is inside a code span when either of two readings of its paragraph puts it there,
 * one that pairs runs of backticks alone and one that lets a comment closed in the paragraph come first. Reading
 * prose as code only puts the mark where a page joins, and refuses what review can let in.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Str from "effect/String"

/** The mark put where a comment inside code was: the object replacement character, which no path or reason holds. */
export const inCodeMark = "￼"

/** An HTML comment, as the law reads one; with the `y` flag added, one that starts exactly where it is asked to. */
const commentSource = String.raw`<!--(?:-?>|[\s\S]*?(?:--!?>|$))`

/** A stretch of the text, from `start` up to, not including, `end`. */
interface Stretch {
  readonly start: number
  readonly end: number
}

/** A line of the text, where it starts and what it says, its line break left out. */
interface Placed {
  readonly at: number
  readonly text: string
}

/** The text's lines, each with where it starts. */
const placedLines = (text: string): ReadonlyArray<Placed> => {
  const placed: Array<Placed> = []
  let at = 0
  for (const line of Str.split("\n")(text)) {
    placed.push({ at, text: line })
    at += line.length + 1
  }
  return placed
}

/** A line with its block-quote markers taken off. */
const unquoted = Str.replace(/^(?:[ \t]{0,3}>[ \t]?)*/u, "")

/** The column a line's first character that is not white space stands at, a tab reaching the next multiple of 4. */
const indentOf = (text: string): number => {
  let column = 0
  for (const char of text) {
    if (char === " ") column += 1
    else if (char === "\t") column += 4 - (column % 4)
    else return column
  }
  return column
}

/** The run a line opens a fenced block with: three backticks or tildes or more, a backtick run with none after it. */
const fenceOf = (text: string): O.Option<string> =>
  O.flatMap(Str.match(/^[ \t]*(`{3,}|~{3,})(.*)$/u)(text), (found) =>
    O.flatMap(A.get(found, 1), (run) =>
      Str.startsWith("`")(run) && O.exists(A.get(found, 2), Str.includes("`")) ? O.none() : O.some(run)
    )
  )

/** Whether a line closes the fence `run` opened: a run of its character at least as long, and nothing after it. */
const closesFence = (input: { readonly run: string; readonly text: string }): boolean =>
  O.exists(Str.match(/^[ \t]*(`{3,}|~{3,})[ \t]*$/u)(input.text), (found) =>
    O.exists(
      A.get(found, 1),
      (closing) => Str.slice(0, 1)(closing) === Str.slice(0, 1)(input.run) && closing.length >= input.run.length
    )
  )

/** The text's code blocks, fenced and indented, and the paragraphs between them, each as a stretch of the text. */
const blocksOf = (
  text: string
): { readonly code: ReadonlyArray<Stretch>; readonly paragraphs: ReadonlyArray<Stretch> } => {
  const code: Array<Stretch> = []
  const paragraphs: Array<Stretch> = []
  let fence: O.Option<string> = O.none()
  let paragraph: O.Option<number> = O.none()
  const close = (end: number): void => {
    if (O.isSome(paragraph)) paragraphs.push({ start: paragraph.value, end })
    paragraph = O.none()
  }
  for (const line of placedLines(text)) {
    const end = line.at + line.text.length
    const inner = unquoted(line.text)
    if (O.isSome(fence)) {
      code.push({ start: line.at, end: end + 1 })
      if (closesFence({ run: fence.value, text: inner })) fence = O.none()
      continue
    }
    const opened = fenceOf(inner)
    if (O.isSome(opened)) {
      close(line.at)
      fence = opened
      code.push({ start: line.at, end: end + 1 })
      continue
    }
    if (Str.isEmpty(Str.trim(inner))) {
      close(line.at)
      continue
    }
    if (indentOf(inner) >= 4) {
      close(line.at)
      code.push({ start: line.at, end: end + 1 })
      continue
    }
    if (O.isNone(paragraph)) paragraph = O.some(line.at)
  }
  close(text.length)
  return { code, paragraphs }
}

/**
 * The code spans of one paragraph: a run of backticks closed by the next run exactly as long, a backslash keeping the
 * character after it out of a span. With `commentsFirst`, a comment that closes inside the paragraph is read past
 * before any backtick it holds, as CommonMark reads an inline comment that comes first.
 */
const spansOf = (input: {
  readonly text: string
  readonly paragraph: Stretch
  readonly commentsFirst: boolean
}): ReadonlyArray<Stretch> => {
  const { text, paragraph, commentsFirst } = input
  const spans: Array<Stretch> = []
  const opener = commentsFirst ? /\\|`+|<!--/gu : /\\|`+/gu
  const backticks = /`+/gu
  const comment = new RegExp(commentSource, "uy")
  // For a length of run with no run as long after some offset, that offset: a later run of it is not searched again.
  const unclosedFrom = MutableHashMap.empty<number, number>()
  const closingRun = ({ from, run }: { readonly from: number; readonly run: string }): O.Option<number> => {
    if (O.exists(MutableHashMap.get(unclosedFrom, run.length), (after) => after <= from)) return O.none()
    backticks.lastIndex = from
    let found = backticks.exec(text)
    while (found !== null && found.index < paragraph.end) {
      if (found[0] === run) return O.some(found.index + run.length)
      found = backticks.exec(text)
    }
    MutableHashMap.set(unclosedFrom, run.length, from)
    return O.none()
  }
  let at = paragraph.start
  while (at < paragraph.end) {
    opener.lastIndex = at
    const found = opener.exec(text)
    if (found === null || found.index >= paragraph.end) break
    const [match] = found
    if (match === "\\") {
      at = found.index + 2
      continue
    }
    if (match === "<!--") {
      comment.lastIndex = found.index
      const read = comment.exec(text)
      const closed = read !== null && found.index + read[0].length <= paragraph.end && /-?-?!?>$/u.test(read[0])
      at = closed ? found.index + read[0].length : found.index + 1
      continue
    }
    const close = closingRun({ from: found.index + match.length, run: match })
    if (O.isSome(close)) spans.push({ start: found.index, end: close.value })
    at = O.getOrElse(close, () => found.index + match.length)
  }
  return spans
}

/**
 * A Markdown text as its page shows it, for what the law reads in it: each HTML comment in prose taken out with
 * nothing in its place, and each one inside code replaced by `inCodeMark`.
 */
export const shownText = (text: string): string => {
  const { code, paragraphs } = blocksOf(text)
  const spans = A.flatMap(paragraphs, (paragraph) =>
    A.flatMap([false, true], (commentsFirst) => spansOf({ text, paragraph, commentsFirst }))
  )
  const inCode = (at: number): boolean =>
    A.some([...code, ...spans], (stretch) => stretch.start <= at && at < stretch.end)
  const pieces: Array<string> = []
  let copied = 0
  for (const comment of Str.matchAll(new RegExp(commentSource, "gu"))(text)) {
    // A match from matchAll always carries its index; the fallback only satisfies the type.
    const at = comment.index ?? copied
    pieces.push(Str.slice(copied, at)(text), inCode(at) ? inCodeMark : "")
    copied = at + comment[0].length
  }
  pieces.push(Str.slice(copied)(text))
  return A.join(pieces, "")
}
