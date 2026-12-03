/**
 * The links a document's body writes, as CommonMark reads them: an inline link or image (`[text](destination)`,
 * `![alt](destination)`) and an autolink (`<https://...>`), each with the line its destination is on. What is code is
 * no link: a fenced block (three backticks or tildes, or more, closed by the same run or the end of the body), an
 * indented block (four columns past the list it may sit in, after a blank line) and a code span (a run of backticks
 * closed by a run as long, across the lines of one paragraph). An HTML comment is no link either.
 *
 * The one thing not to break: the reader errs towards code. A line it cannot place in a list is read as the list's, so
 * a link in prose is never missed for a code block it is not; what it does not read (reference links, HTML `<a>`) is
 * said here and nowhere else counted.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { Body } from "./Corpus.schema.ts"
import { WrittenLink } from "./Corpus.schema.ts"

/** A line of the body with its number in the file. */
interface NumberedLine {
  readonly number: number
  readonly text: string
}

/** The fence a fenced code block opened with: its character, and how many of it. */
interface Fence {
  readonly mark: string
  readonly length: number
}

/** Whether a line holds nothing but white space. */
const isBlank = (text: string): boolean => /^[ \t]*$/.test(text)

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

/** The fence a line opens: three backticks or tildes or more, a backtick fence with no backtick after it. */
const fenceOf = (text: string): O.Option<Fence> =>
  O.flatMap(Str.match(/^[ \t]*(`{3,}|~{3,})(.*)$/)(text), (found) =>
    O.flatMap(A.get(found, 1), (run) =>
      Str.startsWith("`")(run) && O.exists(A.get(found, 2), Str.includes("`"))
        ? O.none()
        : O.some({ mark: Str.slice(0, 1)(run), length: run.length })
    )
  )

/** Whether a line closes a fence: a run of its character at least as long, and nothing after it. */
const closes = (input: { readonly fence: Fence; readonly text: string }): boolean =>
  O.exists(Str.match(/^[ \t]*(`{3,}|~{3,})[ \t]*$/)(input.text), (found) =>
    O.exists(A.get(found, 1), (run) => Str.startsWith(input.fence.mark)(run) && run.length >= input.fence.length)
  )

/** The column a list item's content starts at, when the line opens one (`- `, `* `, `+ `, `1. `, `1) `). */
const listItemOf = (text: string): O.Option<number> =>
  O.flatMap(Str.match(/^([ \t]*)([-*+]|\d{1,9}[.)])([ \t]+)\S/)(text), (found) =>
    O.all([A.get(found, 1), A.get(found, 2), A.get(found, 3)]).pipe(
      O.map(([indent, marker, gap]) => indentOf(indent) + marker.length + gap.length)
    )
  )

/** Whether a line is a heading (`# `) or a row of a table (`|`): a block of one line. */
const standsAlone = (text: string): boolean => /^ {0,3}#{1,6}([ \t]|$)/.test(text) || /^[ \t]*\|/.test(text)

/**
 * The body's lines that are prose, in blocks: a paragraph, a list item, a heading or a table row each its own block,
 * and every line of a code block left out.
 *
 * @category rules
 */
export const proseBlocks = (lines: ReadonlyArray<NumberedLine>): ReadonlyArray<ReadonlyArray<NumberedLine>> => {
  const blocks: Array<ReadonlyArray<NumberedLine>> = []
  let current: Array<NumberedLine> = []
  let fence: O.Option<Fence> = O.none()
  let inIndented = false
  let indentedAt = 0
  let listAt = 0
  let afterBlank = true
  const flush = (): void => {
    if (A.isReadonlyArrayNonEmpty(current)) blocks.push(current)
    current = []
  }
  for (const line of lines) {
    const indent = indentOf(line.text)
    if (O.isSome(fence)) {
      if (closes({ fence: fence.value, text: line.text })) fence = O.none()
      continue
    }
    if (isBlank(line.text)) {
      flush()
      afterBlank = true
      continue
    }
    if (inIndented && indent >= indentedAt) continue
    inIndented = false
    const item = listItemOf(line.text)
    // After a blank line, a line indented less than the list's content, and opening no item, has left the list.
    if (afterBlank && indent < listAt && O.isNone(item)) listAt = 0
    if (afterBlank && indent >= listAt + 4) {
      flush()
      inIndented = true
      indentedAt = listAt + 4
      continue
    }
    afterBlank = false
    const opened = fenceOf(line.text)
    if (O.isSome(opened) && indent <= listAt + 3) {
      flush()
      fence = opened
      continue
    }
    if (O.isSome(item)) {
      flush()
      listAt = item.value
      current.push(line)
      continue
    }
    if (standsAlone(line.text)) {
      flush()
      blocks.push([line])
      continue
    }
    current.push(line)
  }
  flush()
  return blocks
}

/** A stretch of text as spaces, its line breaks kept, so every offset after it stays where it was. */
const blanked = (text: string): string => Str.replace(/[^\n]/g, " ")(text)

/** The first match of a pattern (made with the `g` flag) at `from` or after it, with where it starts. */
const nextMatch = (input: {
  readonly pattern: RegExp
  readonly text: string
  readonly from: number
}): O.Option<{ readonly at: number; readonly match: string }> => {
  input.pattern.lastIndex = input.from
  return O.map(O.fromNullishOr(input.pattern.exec(input.text)), (found) => ({ at: found.index, match: found[0] }))
}

/** A run of backticks. */
const backticks = /`+/g

/** Where the run of backticks as long as `run` that closes a code span ends, at `from` or after; none when none does. */
const closingRun = (input: {
  readonly text: string
  readonly from: number
  readonly run: string
}): O.Option<number> => {
  let from = input.from
  while (from < input.text.length) {
    const found = nextMatch({ pattern: backticks, text: input.text, from })
    if (O.isNone(found)) return O.none()
    if (found.value.match === input.run) return O.some(found.value.at + input.run.length)
    from = found.value.at + found.value.match.length
  }
  return O.none()
}

/** What may open code, a comment or an escape: a backslash, a run of backticks, `<!--`. */
const opener = /\\|`+|<!--/g

/**
 * A block's text with every code span and every HTML comment turned into spaces, so no link is read inside one and
 * every offset still points at the same character. A backslash keeps the character after it out of a span; a run of
 * backticks no run as long closes is itself.
 *
 * @category rules
 */
export const withoutCode = (text: string): string => {
  const pieces: Array<string> = []
  let copied = 0
  let at = 0
  while (at < text.length) {
    const found = nextMatch({ pattern: opener, text, from: at })
    if (O.isNone(found)) break
    const { at: start, match } = found.value
    if (match === "\\") {
      at = start + 2
      continue
    }
    const close = Str.startsWith("`")(match)
      ? closingRun({ text, from: start + match.length, run: match })
      : O.map(nextMatch({ pattern: /-->/g, text, from: start + 4 }), (end) => end.at + 3)
    // An unclosed comment runs to the end of the block; an unclosed run of backticks is only itself.
    const stop = O.isSome(close) ? close.value : Str.startsWith("`")(match) ? start + match.length : text.length
    if (O.isSome(close) || !Str.startsWith("`")(match)) {
      pieces.push(Str.slice(copied, start)(text), blanked(Str.slice(start, stop)(text)))
      copied = stop
    }
    at = stop
  }
  pieces.push(Str.slice(copied)(text))
  return A.join(pieces, "")
}

/** White space a destination ends at. */
const isSpace = (char: string | undefined): boolean => char === " " || char === "\t" || char === "\n" || char === "\r"

/** Where the `]` that closes the bracket opened just before `from` is; none when it is not closed in the block. */
const closingBracket = (input: { readonly text: string; readonly from: number }): O.Option<number> => {
  const { text } = input
  let depth = 1
  let at = input.from
  while (at < text.length) {
    const char = text[at]
    if (char === "\\") at += 2
    else {
      if (char === "[") depth += 1
      if (char === "]") depth -= 1
      if (depth === 0) return O.some(at)
      at += 1
    }
  }
  return O.none()
}

/** Past the spaces and tabs, and at most one line break, from `from`. */
const pastSpace = (input: { readonly text: string; readonly from: number }): number => {
  const { text } = input
  let at = input.from
  let breaks = 0
  while (isSpace(text[at]) && (text[at] !== "\n" || breaks < 1)) {
    if (text[at] === "\n") breaks += 1
    at += 1
  }
  return at
}

/** The closing character of a link's title, by its opening one. */
const titleCloser = (char: string | undefined): O.Option<string> =>
  char === '"' ? O.some('"') : char === "'" ? O.some("'") : char === "(" ? O.some(")") : O.none()

/**
 * The destination of an inline link whose `(` is just before `from`: where it starts and what it says, when the
 * parentheses close after it and an optional title. None when this is no inline link.
 */
const destinationAt = (input: {
  readonly text: string
  readonly from: number
}): O.Option<{ readonly start: number; readonly destination: string }> => {
  const { text } = input
  const start = pastSpace({ text, from: input.from })
  let at = start
  let destination = ""
  if (text[at] === "<") {
    const close = Str.search(/[>\n<]/)(Str.slice(at + 1)(text))
    if (O.isNone(close) || text[at + 1 + close.value] !== ">") return O.none()
    destination = Str.slice(at + 1, at + 1 + close.value)(text)
    at = at + 1 + close.value + 1
  } else {
    let depth = 0
    while (at < text.length && !isSpace(text[at])) {
      const char = text[at]
      if (char === "\\") at += 2
      else if (char === ")" && depth === 0) break
      else {
        if (char === "(") depth += 1
        if (char === ")") depth -= 1
        at += 1
      }
    }
    destination = Str.slice(start, at)(text)
  }
  at = pastSpace({ text, from: at })
  const closer = titleCloser(text[at])
  if (O.isSome(closer)) {
    const close = Str.indexOf(closer.value)(Str.slice(at + 1)(text))
    if (O.isNone(close)) return O.none()
    at = pastSpace({ text, from: at + 1 + close.value + 1 })
  }
  return text[at] === ")" ? O.some({ start, destination }) : O.none()
}

/** A destination with its backslash escapes undone: `a\_b.md` names `a_b.md`. */
const unescaped = (destination: string): string => Str.replace(/\\([!-/:-@[-`{-~])/g, "$1")(destination)

/** What may open a link, or keep the character after it from opening one: `[`, `<`, a backslash. */
const linkOpener = /[\\<[]/g

/** An autolink at the start of a text: `<scheme:...>`, with what is between the brackets. */
const autolinkOf = (text: string): O.Option<string> =>
  O.flatMap(Str.match(/^<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*)>/)(text), (found) => A.get(found, 1))

/**
 * The links one block of prose writes, each with the line its destination is on.
 *
 * @category rules
 */
export const linksOfBlock = (block: ReadonlyArray<NumberedLine>): ReadonlyArray<WrittenLink> => {
  const joined = A.join(
    A.map(block, (line) => line.text),
    "\n"
  )
  // A block with no bracket writes no link: most blocks, read without masking their code.
  if (!/[[<]/.test(joined)) return A.empty()
  const text = withoutCode(joined)
  // Where each line starts in the joined text, so an offset finds its line again.
  const starts = A.reduce(
    block,
    { next: 0, found: A.empty<{ readonly at: number; readonly number: number }>() },
    (state, line) => ({
      next: state.next + line.text.length + 1,
      found: A.append(state.found, { at: state.next, number: line.number })
    })
  ).found
  const lineAt = (offset: number): number =>
    A.reduce(starts, 1, (number, start) => (start.at <= offset ? start.number : number))
  const links: Array<WrittenLink> = []
  let at = 0
  while (at < text.length) {
    const next = nextMatch({ pattern: linkOpener, text, from: at })
    if (O.isNone(next)) break
    at = next.value.at
    const char = next.value.match
    if (char === "\\") {
      at += 2
      continue
    }
    if (char === "<") {
      const autolink = autolinkOf(Str.slice(at)(text))
      if (O.isSome(autolink)) {
        links.push(WrittenLink.make({ line: lineAt(at), destination: autolink.value }))
        at += autolink.value.length + 2
        continue
      }
    }
    if (char === "[") {
      const close = closingBracket({ text, from: at + 1 })
      const found =
        O.isSome(close) && text[close.value + 1] === "(" ? destinationAt({ text, from: close.value + 2 }) : O.none()
      if (O.isSome(found))
        links.push(
          WrittenLink.make({ line: lineAt(found.value.start), destination: unescaped(found.value.destination) })
        )
    }
    at += 1
  }
  return links
}

/**
 * Every link a body writes, outside code, in the order written, each with the line of the file its destination is on.
 *
 * @category rules
 */
export const writtenLinks = (body: Body): ReadonlyArray<WrittenLink> =>
  A.flatMap(
    proseBlocks(A.map(Str.split(/\r?\n/)(body.text), (text, index) => ({ number: body.first + index, text }))),
    linksOfBlock
  )
