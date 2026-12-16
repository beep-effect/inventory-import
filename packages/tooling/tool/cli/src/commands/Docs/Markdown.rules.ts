/**
 * The links a document's body writes, as CommonMark reads them: an inline link or image (`[text](destination)`,
 * `![alt](destination)`), a reference link (`[text][label]`, `[label][]`, `[label]`, with its `[label]: destination`
 * anywhere in the body) and an autolink (`<https://...>`, `<someone@example.com>`), each with the line its destination
 * is written on. What is code is no link: a fenced block (three backticks or tildes, or more, closed by the same run or
 * the end of the body or of the quote that holds it), an indented block (four columns past the list it may sit in,
 * after a blank line) and a code span (a run of backticks closed by a run as long, across the lines of one paragraph).
 * An HTML comment is no link either, one opened at the start of a line running to its `-->` across blank lines. A
 * block quote's `>` markers are taken off first, so code inside a quote is code. A link's destination and title are
 * read past, never as prose, and a link whose text holds a link is no link: its text's links are (an image may hold
 * one, and an autolink inside a link's text is counted beside it).
 *
 * **Details**
 *
 * The one thing not to break: the reader errs towards prose. A line it cannot place in a list is read as the list's,
 * so a link in prose is never missed for a code block it is not. What it does not follow is read as prose too: an HTML
 * block (`<details>` and the like) and a link written in HTML (`<a href>`, not counted), and a reference definition
 * whose destination is on the line after its label (not counted). Brackets more than 32 deep inside a link's text are
 * read as text, and an autolink whose `>` lies past the `]` of the brackets around it is not read as one.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { Body } from "./Corpus.schema.ts"
import { ReadBody, WrittenHeading, WrittenLink } from "./Corpus.schema.ts"

/** A line of the body with its number in the file. */
interface NumberedLine {
  readonly number: number
  readonly text: string
}

/** The fence a fenced code block opened with: its character, how many of it, and the depth of quote it is in. */
interface Fence {
  readonly mark: string
  readonly length: number
  readonly depth: number
}

/** A reference definition's destination and the line it is written on. */
interface Definition {
  readonly line: number
  readonly destination: string
}

/** Whether a line holds nothing but white space. */
const isBlank = (text: string): boolean => /^[ \t]*$/.test(text)

/** The column a line's first character that is not white space stands at, a tab reaching the next multiple of 4. */
const indentOf = (text: string): number =>
  Iterable.reduce(
    Iterable.takeWhile(text, (char) => char === " " || char === "\t"),
    0,
    (column, char) => column + (char === " " ? 1 : 4 - (column % 4))
  )

/**
 * A line with its block-quote markers taken off (`>`, up to three spaces before each and one after), at most `most`
 * of them: how many it had, and what is left.
 */
const unquoted = (input: { readonly text: string; readonly most: number }): Quoted => {
  let depth = 0
  let rest = input.text
  while (depth < input.most) {
    const found = Str.match(/^ {0,3}> ?/)(rest)
    if (O.isNone(found)) break
    rest = Str.slice(found.value[0].length)(rest)
    depth += 1
  }
  return { depth, rest }
}

/** How deep in block quotes a line is, and its text inside them. */
interface Quoted {
  readonly depth: number
  readonly rest: string
}

/** The fence a line opens: three backticks or tildes or more, a backtick fence with no backtick after it. */
const fenceOf = (input: { readonly text: string; readonly depth: number }): O.Option<Fence> =>
  O.flatMap(Str.match(/^[ \t]*(`{3,}|~{3,})(.*)$/)(input.text), (found) =>
    O.flatMap(A.get(found, 1), (run) =>
      Str.startsWith("`")(run) && O.exists(A.get(found, 2), Str.includes("`"))
        ? O.none()
        : O.some({ mark: Str.slice(0, 1)(run), length: run.length, depth: input.depth })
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

/** Whether a line opens an HTML comment as a block: `<!--` at its start. */
const opensComment = (text: string): boolean => /^ {0,3}<!--/.test(text)

/** Whether an HTML comment opened on a line closes on it, after its `<!--`. */
const closesOwnComment = (text: string): boolean =>
  O.exists(Str.indexOf("<!--")(text), (at) => Str.includes("-->")(Str.slice(at + 4)(text)))

/** A block of prose, and whether it sits inside a list item: indented to the item's content, opening no item. */
interface ProseBlock {
  readonly lines: ReadonlyArray<NumberedLine>
  readonly inItem: boolean
}

/** A cell of a stack built newest first, so adding to it copies nothing. */
interface Cell<A> {
  readonly head: A
  readonly rest: Stack<A>
}

/** A list kept newest first: adding one is constant work, however long it grows. */
type Stack<A> = O.Option<Cell<A>>

/** Put a value on top of a stack. */
const push = <A>({ stack, head }: { readonly stack: Stack<A>; readonly head: A }): Stack<A> =>
  O.some({ head, rest: stack })

/** A stack's values, oldest first. */
const listOf = <A>(stack: Stack<A>): ReadonlyArray<A> =>
  A.reverse(A.unfold(stack, (top) => O.map(top, (cell) => [cell.head, cell.rest] as const)))

/** What the reader of prose blocks knows between lines, and the blocks it has finished. */
interface Reading {
  readonly out: Stack<ProseBlock>
  // The block being gathered, and whether it began inside a list item.
  readonly current: Stack<NumberedLine>
  readonly currentInItem: boolean
  readonly fence: O.Option<Fence>
  readonly fenceIndent: number
  // The quote depth an HTML comment opened in, while one is open.
  readonly comment: O.Option<number>
  readonly inIndented: boolean
  readonly indentedAt: number
  readonly listAt: number
  readonly afterBlank: boolean
  readonly quoteDepth: number
}

/** The reading as it stands, changed line by line. */
type Reader = MutableRef.MutableRef<Reading>

/** Change some of what the reader knows. */
const change = ({ reader, to }: { readonly reader: Reader; readonly to: Partial<Reading> }): void => {
  MutableRef.update(reader, (reading) => ({ ...reading, ...to }))
}

/** Add a line to the block being gathered. */
const gather = ({ reader, line }: { readonly reader: Reader; readonly line: NumberedLine }): void =>
  change({ reader, to: { current: push({ stack: MutableRef.get(reader).current, head: line }) } })

/** The reader and the line it is reading. */
interface LineRead {
  readonly reader: Reader
  readonly line: NumberedLine
}

/** The reader, and where a line's text starts and the list item it opens, if it opens one. */
interface Placed {
  readonly reader: Reader
  readonly indent: number
  readonly item: O.Option<number>
}

/** Close the block being gathered, if there is one. */
const flush = (reader: Reader): void => {
  const { current, currentInItem, out } = MutableRef.get(reader)
  if (O.isNone(current)) return
  const block = { lines: listOf(current), inItem: currentInItem }
  change({ reader, to: { out: push({ stack: out, head: block }), current: O.none() } })
}

/** A line that opens no item, indented to the content of the list it follows, is that item's. */
const inItem = ({ reader, indent }: { readonly reader: Reader; readonly indent: number }): boolean => {
  const { listAt } = MutableRef.get(reader)
  return listAt > 0 && indent >= listAt
}

/** Whether an open fence takes the line: a line with fewer quote markers than it opened in has closed the quote, and it. */
const inFence = ({ reader, line }: LineRead): boolean => {
  const { fence: open, fenceIndent } = MutableRef.get(reader)
  if (O.isNone(open)) return false
  const fence = open.value
  const inner = unquoted({ text: line.text, most: fence.depth })
  const indent = indentOf(inner.rest)
  if (inner.depth !== fence.depth || (!isBlank(inner.rest) && indent < fenceIndent)) {
    change({ reader, to: { fence: O.none() } })
    return false
  }
  if (indent <= fenceIndent + 3 && closes({ fence, text: inner.rest })) change({ reader, to: { fence: O.none() } })
  return true
}

/** Whether an open HTML comment takes the line, closing at its `-->` or where its quote ends. */
const inComment = ({ reader, line }: LineRead): boolean => {
  const { comment } = MutableRef.get(reader)
  if (O.isNone(comment)) return false
  const inner = unquoted({ text: line.text, most: comment.value })
  if (inner.depth !== comment.value) {
    change({ reader, to: { comment: O.none() } })
    return false
  }
  if (Str.includes("-->")(inner.rest)) change({ reader, to: { comment: O.none() } })
  return true
}

/** Whether a line opens a block of its own: a fence, a list item, a heading or table row, or an HTML comment. */
const opensBlock = (quoted: Quoted): boolean =>
  O.isSome(fenceOf({ text: quoted.rest, depth: quoted.depth })) ||
  O.isSome(listItemOf(quoted.rest)) ||
  standsAlone(quoted.rest) ||
  opensComment(quoted.rest)

/** A line of a quoted paragraph written without its markers continues it (a lazy line), unless it opens a block. */
const continuesLazily = ({ reading, quoted }: { readonly reading: Reading; readonly quoted: Quoted }): boolean =>
  quoted.depth < reading.quoteDepth &&
  O.isSome(reading.current) &&
  !reading.inIndented &&
  !isBlank(quoted.rest) &&
  !opensBlock(quoted)

/** Move the reader to a line's quote depth; whether the line was taken as a lazy line of the block before. */
const enterQuote = ({ reader, line, quoted }: LineRead & { readonly quoted: Quoted }): boolean => {
  const reading = MutableRef.get(reader)
  if (quoted.depth === reading.quoteDepth) return false
  if (continuesLazily({ reading, quoted })) {
    gather({ reader, line: { number: line.number, text: quoted.rest } })
    return true
  }
  flush(reader)
  change({ reader, to: { quoteDepth: quoted.depth, afterBlank: true, inIndented: false, listAt: 0 } })
  return false
}

/** After a blank line, a line indented less than the list's content, and opening no item, has left the list. */
const leaveList = ({ reader, indent, item }: Placed): void => {
  const { afterBlank, listAt } = MutableRef.get(reader)
  if (afterBlank && indent < listAt && O.isNone(item)) change({ reader, to: { listAt: 0 } })
}

/** Whether a line belongs to an indented code block, the one open or one it opens after a blank line. */
const inIndentedCode = ({ reader, indent, item }: Placed): boolean => {
  const { inIndented, indentedAt } = MutableRef.get(reader)
  if (inIndented && indent >= indentedAt) return true
  change({ reader, to: { inIndented: false } })
  leaveList({ reader, indent, item })
  const { afterBlank, listAt } = MutableRef.get(reader)
  if (!afterBlank || indent < listAt + 4) return false
  flush(reader)
  change({ reader, to: { inIndented: true, indentedAt: listAt + 4 } })
  return true
}

/** Whether a line opens a fenced code block, alone or as a list item's first line. */
const opensFence = ({ reader, line, indent, item }: Placed & { readonly line: NumberedLine }): boolean => {
  const { quoteDepth, listAt } = MutableRef.get(reader)
  const content = O.isSome(item) ? Str.replace(/^[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+/, "")(line.text) : line.text
  const opened = fenceOf({ text: content, depth: quoteDepth })
  if (O.isNone(opened) || indent > listAt + 3) return false
  flush(reader)
  const fenceIndent = O.getOrElse(item, () => (inItem({ reader, indent }) ? listAt : 0))
  change({ reader, to: { fence: opened, fenceIndent, listAt: fenceIndent } })
  return true
}

/** Place a line of prose: a comment it opens, a list item, a block of one line, or the block being gathered. */
const placeLine = ({ reader, line, indent, item }: Placed & { readonly line: NumberedLine }): void => {
  if (opensComment(line.text)) {
    flush(reader)
    if (!closesOwnComment(line.text)) change({ reader, to: { comment: O.some(MutableRef.get(reader).quoteDepth) } })
    return
  }
  if (O.isSome(item)) {
    flush(reader)
    change({ reader, to: { listAt: item.value, currentInItem: false } })
    gather({ reader, line })
    return
  }
  if (standsAlone(line.text)) {
    flush(reader)
    const block = { lines: [line], inItem: inItem({ reader, indent }) }
    change({ reader, to: { out: push({ stack: MutableRef.get(reader).out, head: block }) } })
    return
  }
  if (O.isNone(MutableRef.get(reader).current)) change({ reader, to: { currentInItem: inItem({ reader, indent }) } })
  gather({ reader, line })
}

/** Read one line of the body into the blocks. */
const readLine = ({ reader, line }: LineRead): void => {
  if (inFence({ reader, line }) || inComment({ reader, line })) return
  const quoted = unquoted({ text: line.text, most: Number.POSITIVE_INFINITY })
  if (enterQuote({ reader, line, quoted })) return
  const own = { number: line.number, text: quoted.rest }
  if (isBlank(own.text)) {
    flush(reader)
    change({ reader, to: { afterBlank: true } })
    return
  }
  const indent = indentOf(own.text)
  const item = listItemOf(own.text)
  if (inIndentedCode({ reader, indent, item })) return
  change({ reader, to: { afterBlank: false } })
  if (opensFence({ reader, line: own, indent, item })) return
  placeLine({ reader, line: own, indent, item })
}

/**
 * The body's lines that are prose, in blocks, each line's block-quote markers taken off: a paragraph, a list item, a
 * heading or a table row each its own block, and every line of a code block or an HTML comment left out.
 */
const proseBlocks = (lines: ReadonlyArray<NumberedLine>): ReadonlyArray<ProseBlock> => {
  const reader: Reader = MutableRef.make<Reading>({
    out: O.none(),
    current: O.none(),
    currentInItem: false,
    fence: O.none(),
    fenceIndent: 0,
    comment: O.none(),
    inIndented: false,
    indentedAt: 0,
    listAt: 0,
    afterBlank: true,
    quoteDepth: 0
  })
  for (const line of lines) readLine({ reader, line })
  flush(reader)
  return listOf(MutableRef.get(reader).out)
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

/** What may open code, a comment or an escape: a backslash, a run of backticks, `<!--`. */
const opener = /\\|`+|<!--/g

/**
 * A block's text with every code span and every HTML comment turned into spaces, so no link is read inside one and
 * every offset still points at the same character. A backslash keeps the character after it out of a span; a run of
 * backticks no run as long closes is itself.
 */
const codePieces = function* (text: string): Iterable<string> {
  // For a length of run with no run as long after some offset, that offset: a later run of that length is not
  // searched for again, so a block of many unclosed runs is read once.
  const unclosedFrom = MutableHashMap.empty<number, number>()
  const closingRun = (input: { readonly from: number; readonly run: string }): O.Option<number> => {
    if (
      unclosedFrom.pipe(
        MutableHashMap.get(input.run.length),
        O.exists((from) => from <= input.from)
      )
    )
      return O.none()
    let from = input.from
    while (from < text.length) {
      const found = nextMatch({ pattern: backticks, text, from })
      if (O.isNone(found)) break
      if (found.value.match === input.run) return O.some(found.value.at + input.run.length)
      from = found.value.at + found.value.match.length
    }
    MutableHashMap.set(unclosedFrom, input.run.length, input.from)
    return O.none()
  }
  const blankThrough = ({ at: start, match }: { readonly at: number; readonly match: string }): O.Option<number> => {
    if (match === "\\") return O.none()
    if (Str.startsWith("`")(match)) return closingRun({ from: start + match.length, run: match })
    // An unclosed HTML comment runs to the end of the block.
    const end = nextMatch({ pattern: /-->/g, text, from: start + 4 })
    return end.pipe(O.match({ onNone: () => text.length, onSome: ({ at }) => at + 3 }), O.some)
  }
  let copied = 0
  let at = 0
  while (at < text.length) {
    const found = nextMatch({ pattern: opener, text, from: at })
    if (O.isNone(found)) break
    const { at: start, match } = found.value
    const close = blankThrough(found.value)
    at = O.getOrElse(close, () => start + (match === "\\" ? 2 : match.length))
    if (O.isNone(close)) continue
    yield Str.slice(copied, start)(text)
    yield blanked(Str.slice(start, at)(text))
    copied = at
  }
  yield Str.slice(copied)(text)
}

/** White space a destination ends at. */
const isSpace = (char: string | undefined): boolean => char === " " || char === "\t" || char === "\n" || char === "\r"

/**
 * The `]` that closes each `[` of a text, by where the `[` is, found in one pass: a bracket a backslash escapes is
 * neither, and a `[` no `]` closes has none. A block of many unclosed brackets is read once, not once a bracket.
 */
const closedBrackets = function* (text: string): Iterable<readonly [number, number]> {
  const open: Array<number> = []
  // Escaped characters are matched as a unit and never enter the bracket stack.
  for (const { 0: mark, index: at } of Str.matchAll(/\\[\s\S]?|[[\]]/g)(text)) {
    if (at === undefined) continue
    if (mark === "[") open.push(at)
    if (mark !== "]") continue
    const opened = open.pop()
    if (opened !== undefined) yield [opened, at]
  }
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

/** A destination read so far, and where the text after it starts. */
interface DestinationRead {
  readonly destination: string
  readonly after: number
}

/** A destination written in angle brackets, `<...>`, at `at`: none when no `>` closes it on its line. */
const angledDestination = ({ text, at }: { readonly text: string; readonly at: number }): O.Option<DestinationRead> => {
  const close = Str.search(/[>\n<]/)(Str.slice(at + 1)(text))
  if (O.isNone(close) || text[at + 1 + close.value] !== ">") return O.none()
  return O.some({ destination: Str.slice(at + 1, at + 1 + close.value)(text), after: at + 1 + close.value + 1 })
}

/** One character of a bare destination: how far to move and the parentheses' depth after it, or none at its `)`. */
const bareStep = ({
  char,
  depth
}: {
  readonly char: string | undefined
  readonly depth: number
}): O.Option<{ readonly skip: number; readonly depth: number }> => {
  if (char === "\\") return O.some({ skip: 2, depth })
  if (char === ")" && depth === 0) return O.none()
  return O.some({ skip: 1, depth: char === "(" ? depth + 1 : char === ")" ? depth - 1 : depth })
}

/** A bare destination from `start` to white space or the `)` that closes the link, its own parentheses balanced. */
const bareDestination = ({ text, start }: { readonly text: string; readonly start: number }): DestinationRead => {
  let at = start
  let depth = 0
  while (at < text.length && !isSpace(text[at])) {
    const step = bareStep({ char: text[at], depth })
    if (O.isNone(step)) break
    at += step.value.skip
    depth = step.value.depth
  }
  return { destination: Str.slice(start, at)(text), after: at }
}

/** Where a link's text resumes past an optional title at `at`: none when the title does not close. */
const pastTitle = ({ text, at }: { readonly text: string; readonly at: number }): O.Option<number> => {
  const closer = titleCloser(text[at])
  if (O.isNone(closer)) return O.some(at)
  return O.map(Str.indexOf(closer.value)(Str.slice(at + 1)(text)), (close) =>
    pastSpace({ text, from: at + 1 + close + 1 })
  )
}

/**
 * The destination of an inline link whose `(` is just before `from`: where it starts, what it says and where its `)`
 * is, when the parentheses close after it and an optional title. None when this is no inline link.
 */
const destinationAt = (input: {
  readonly text: string
  readonly from: number
  readonly lastClose: number
}): O.Option<{ readonly start: number; readonly destination: string; readonly end: number }> => {
  const { text } = input
  // With no `)` after it the parentheses cannot close: a run of `[a](` is not read to its end once a bracket.
  if (input.from > input.lastClose) return O.none()
  const start = pastSpace({ text, from: input.from })
  const read = text[start] === "<" ? angledDestination({ text, at: start }) : O.some(bareDestination({ text, start }))
  return O.flatMap(read, ({ destination, after }) =>
    O.filter(pastTitle({ text, at: pastSpace({ text, from: after }) }), (end) => text[end] === ")").pipe(
      O.map((end) => ({ start, destination, end }))
    )
  )
}

/** A destination with its backslash escapes undone: `a\_b.md` names `a_b.md`. */
const unescaped = (destination: string): string => Str.replace(/\\([!-/:-@[-`{-~])/g, "$1")(destination)

/** What may open a link, or keep the character after it from opening one: `[`, `<`, a backslash. */
const linkOpener = /[\\<[]/g

/**
 * An autolink at the start of a text: `<scheme:...>` or `<someone@example.com>`, with its length and the address it
 * names (an e-mail address with `mailto:` before it, as CommonMark reads it).
 */
const autolinkOf = (text: string): O.Option<{ readonly length: number; readonly destination: string }> =>
  Str.match(/^<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*)>/)(text).pipe(
    O.flatMap((found) => O.map(A.get(found, 1), (address) => ({ length: found[0].length, destination: address }))),
    O.orElse(() =>
      O.flatMap(
        Str.match(
          /^<([A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*)>/
        )(text),
        (found) => O.map(A.get(found, 1), (address) => ({ length: found[0].length, destination: `mailto:${address}` }))
      )
    )
  )

/**
 * A reference label as CommonMark matches it: case and runs of white space do not count. This is the parse itself,
 * reading raw Markdown source, not a decoded value cleaned up after the fact (schema-first SF-3's boundary).
 */
const labelOf = (written: string): string => Str.toLowerCase(Str.trim(Str.replace(/[ \t\r\n]+/g, " ")(written)))

/** A reference definition a line writes: `[label]: destination`, an optional title after it. */
const definitionOf = (text: string): O.Option<{ readonly label: string; readonly destination: string }> =>
  O.flatMap(
    Str.match(
      /^ {0,3}\[((?:[^\][\\]|\\.)+)\]:[ \t]*(?:<([^<>\n]*)>|(\S+))(?:[ \t]+(?:"[^"]*"|'[^']*'|\([^)]*\)))?[ \t]*$/
    )(text),
    (found) =>
      O.flatMap(A.get(found, 1), (label) =>
        Str.isEmpty(labelOf(label))
          ? O.none()
          : O.some({
              label: labelOf(label),
              destination: A.get(found, 2).pipe(
                O.flatMap(O.fromNullishOr),
                // A group that took no part in the match is in the array as undefined.
                O.orElse(() => O.flatMap(A.get(found, 3), O.fromNullishOr)),
                O.getOrElse(() => ""),
                unescaped
              )
            })
      )
  )

/** A block split into the reference definitions it opens with and the prose after them. */
interface Split {
  readonly definitions: ReadonlyArray<readonly [string, Definition]>
  readonly prose: ReadonlyArray<NumberedLine>
}

/** The reference definitions a block opens with (a definition cannot break into a paragraph), and the rest of it. */
const splitDefinitions = (block: ReadonlyArray<NumberedLine>): Split => {
  const definitions = A.takeWhileFilter(
    block,
    Filter.fromPredicateOption((line): O.Option<readonly [string, Definition]> =>
      line === undefined
        ? O.none()
        : O.map(definitionOf(line.text), ({ label, destination }) => [label, { line: line.number, destination }])
    )
  )
  return { definitions, prose: A.drop(block, definitions.length) }
}

/** The labels a body defines, each with the first definition of it, as CommonMark keeps the first. */
type Definitions = HashMap.HashMap<string, Definition>

/** Where each line of a block starts in its joined text, so an offset finds its line again. */
const lineFinder = (block: ReadonlyArray<NumberedLine>): ((offset: number) => number) => {
  const [, positions] = A.mapAccum(block, 0, (next, line) => [
    next + line.text.length + 1,
    { start: next, line: line.number }
  ])
  return (offset) => {
    // The last line that starts at or before the offset.
    let low = 0
    let high = positions.length - 1
    while (low < high) {
      const middle = Math.ceil((low + high) / 2)
      if ((positions[middle]?.start ?? 0) <= offset) low = middle
      else high = middle - 1
    }
    return positions[low]?.line ?? 1
  }
}

/**
 * How deep in brackets a link's text is read for links. CommonMark sets no depth, its parsers do; deeper brackets are
 * read as text, so a block of thousands of `[` cannot run the stack out.
 */
const deepestBrackets = 32

/** What one construct of a block holds, and where reading goes on after it. */
interface Step {
  readonly taken: ReadonlyArray<Taken>
  readonly next: number
}

/** A link taken from a block, and whether it is one a link's text may not hold (an inline or reference link). */
interface Taken {
  readonly link: WrittenLink
  readonly nests: boolean
}

/**
 * The links one block of prose writes, each with the line its destination is on: a reference link's is its
 * definition's line. As CommonMark reads them, a link's destination and title are read past, not read as prose, and a
 * link whose text holds a link is no link (its text's links are): an image may hold one, and an autolink is held.
 */
const linksOfBlock = (input: {
  readonly block: ReadonlyArray<NumberedLine>
  readonly definitions: Definitions
}): ReadonlyArray<WrittenLink> => {
  const { block, definitions } = input
  const joined = A.join(
    A.map(block, (line) => line.text),
    "\n"
  )
  // A block with no bracket writes no link: most blocks, read without masking their code.
  if (!/[[<]/.test(joined)) return A.empty()
  const text = A.join(A.fromIterable(codePieces(joined)), "")
  const lineAt = lineFinder(block)
  const pairs = HashMap.fromIterable(closedBrackets(text))
  const referenced = (label: string): O.Option<WrittenLink> =>
    definitions.pipe(
      HashMap.get(labelOf(label)),
      O.map((definition) => WrittenLink.make({ line: definition.line, destination: definition.destination }))
    )
  const lastClose = Str.lastIndexOf(")")(text).pipe(O.getOrElse(() => -1))
  // The link a pair of brackets from `at` to `close` makes, with what follows them, and the offset just past all of it.
  const linkAfter = ({
    at,
    close
  }: {
    readonly at: number
    readonly close: number
  }): O.Option<readonly [WrittenLink, number]> => {
    const after = text[close + 1]
    const label = Str.slice(at + 1, close)(text)
    if (after === "(")
      return O.map(destinationAt({ text, from: close + 2, lastClose }), (inline) => [
        WrittenLink.make({ line: lineAt(inline.start), destination: unescaped(inline.destination) }),
        inline.end + 1
      ])
    if (after === "[")
      return pairs.pipe(
        HashMap.get(close + 1),
        O.flatMap((second) => {
          const written = Str.slice(close + 2, second)(text)
          return O.map(referenced(Str.isEmpty(labelOf(written)) ? label : written), (link) => [link, second + 1])
        })
      )
    return O.map(referenced(label), (link) => [link, close + 1])
  }
  // An autolink at `at`, or the `<` read as text.
  const autolinkAt = ({ at, until }: { readonly at: number; readonly until: number }): Step => {
    const autolink = autolinkOf(Str.slice(at, until)(text))
    if (O.isNone(autolink)) return { taken: [], next: at + 1 }
    return {
      taken: [{ link: WrittenLink.make({ line: lineAt(at), destination: autolink.value.destination }), nests: false }],
      next: at + autolink.value.length
    }
  }
  // A pair of brackets: the link it makes and the links its text holds, or, when it makes none or holds a link, its
  // text's links, with what is after the brackets read on.
  const bracketsAt = ({
    at,
    close,
    depth
  }: {
    readonly at: number
    readonly close: number
    readonly depth: number
  }): Step => {
    const inner =
      depth < deepestBrackets
        ? A.fromIterable(scan({ from: at + 1, until: close, depth: depth + 1 }))
        : A.empty<Taken>()
    const isImage = text[at - 1] === "!" && text[at - 2] !== "\\"
    const found = linkAfter({ at, close })
    if (O.isSome(found) && (isImage || !A.some(inner, (held) => held.nests)))
      return { taken: [{ link: found.value[0], nests: !isImage }, ...inner], next: found.value[1] }
    return { taken: inner, next: close + 1 }
  }
  // What one construct an opener starts holds, and where reading goes on after it.
  const stepAt = ({
    at,
    until,
    depth,
    char
  }: {
    readonly at: number
    readonly until: number
    readonly depth: number
    readonly char: string
  }): Step => {
    if (char === "\\") return { taken: [], next: at + 2 }
    if (char === "<") return autolinkAt({ at, until })
    const close = HashMap.get(pairs, at)
    if (O.isNone(close) || close.value >= until) return { taken: [], next: at + 1 }
    return bracketsAt({ at, close: close.value, depth })
  }
  // The links from `from` up to `until`, `depth` brackets in, each construct read once: past it when it is a link.
  const scan = function* (input: {
    readonly from: number
    readonly until: number
    readonly depth: number
  }): Iterable<Taken> {
    let at = input.from
    while (at < input.until) {
      const next = nextMatch({ pattern: linkOpener, text, from: at })
      if (O.isNone(next) || next.value.at >= input.until) break
      const step = stepAt({ at: next.value.at, until: input.until, depth: input.depth, char: next.value.match })
      yield* step.taken
      at = step.next
    }
  }
  return A.fromIterable(Iterable.map(scan({ from: 0, until: text.length, depth: 0 }), (held) => held.link))
}

/** The marks an ATX heading opens with: up to three spaces, one to six `#`, then white space or the line's end. */
const atxMarks = /^ {0,3}(#{1,6})(?=[ \t]|$)/

/**
 * A heading's words with its closing run of `#` taken off, as CommonMark does: `# a #` is `a`, `# a#` is `a#`. It
 * scans back from the end once, so a long line costs its length and no more.
 */
const headingWords = (written: string): string => {
  const words = Str.trim(written)
  let end = words.length
  while (end > 0 && words[end - 1] === "#") end -= 1
  if (end === 0) return ""
  const before = words[end - 1]
  return end < words.length && (before === " " || before === "\t") ? Str.trimEnd(Str.slice(0, end)(words)) : words
}

/** The ATX heading a line is, when it is one. */
const atxOf = (line: NumberedLine): O.Option<WrittenHeading> =>
  O.flatMap(Str.match(atxMarks)(line.text), (found) =>
    O.map(A.get(found, 1), (marks) =>
      WrittenHeading.make({
        line: line.number,
        level: marks.length,
        text: headingWords(Str.slice(found[0].length)(line.text))
      })
    )
  )

/** The level a setext heading's underline gives: a run of `=` is 1, a run of `-` is 2, up to three spaces before it. */
const underlineOf = (text: string): O.Option<number> =>
  /^ {0,3}=+[ \t]*$/.test(text) ? O.some(1) : /^ {0,3}-+[ \t]*$/.test(text) ? O.some(2) : O.none()

/**
 * The setext headings of a paragraph: the lines before an underline of `=` or `-` are one heading, at the line it
 * starts on, and what follows the underline is read again as a paragraph of its own. One pass from the top, so a block
 * of many headings costs its length and no stack.
 */
const setextOf = (lines: ReadonlyArray<NumberedLine>): ReadonlyArray<WrittenHeading> => {
  const headings = function* (): Iterable<WrittenHeading> {
    let start = 0
    for (let index = 1; index < lines.length; index += 1) {
      const line = lines[index]
      const first = lines[start]
      if (line === undefined || first === undefined || start === index) continue
      const level = underlineOf(line.text)
      if (O.isNone(level)) continue
      const words = A.makeBy(index - start, (offset) => Str.trim(A.getUnsafe(lines, start + offset).text))
      yield WrittenHeading.make({ line: first.number, level: level.value, text: Str.trim(A.join(words, " ")) })
      start = index + 1
    }
  }
  return A.fromIterable(headings())
}

/**
 * The headings of one prose block: an ATX heading, which stands alone on its line, or the setext headings of a
 * paragraph. A list item's block holds none: an underline after it is a rule or its text, never its heading. Nor does
 * a block inside a list item: a heading there is the item's, as one inside a quote is the quote's.
 */
const headingsOf = (block: ProseBlock): ReadonlyArray<WrittenHeading> =>
  block.inItem
    ? []
    : O.match(A.head(block.lines), {
        onNone: A.empty<WrittenHeading>,
        onSome: (first) =>
          block.lines.length === 1
            ? O.toArray(atxOf(first))
            : O.isSome(listItemOf(first.text))
              ? []
              : setextOf(block.lines)
      })

/**
 * Physical prose lines outside code, HTML comments and quoted examples, with every other line returned as an empty string so each index keeps its original position.
 *
 * @category getters
 */
export const visibleLines = (text: string): ReadonlyArray<string> => {
  const lines = A.map(Str.split(/\r?\n/)(text), (value, number) => ({ number, text: value }))
  const visible = HashSet.fromIterable(
    Iterable.flatMap(proseBlocks(lines), (block) => Iterable.map(block.lines, (line) => line.number))
  )
  return A.map(lines, ({ number, text }) => (HashSet.has(visible, number) && !/^ {0,3}>/.test(text) ? text : ""))
}

/**
 * Leading-pipe rows outside code and quotations.
 *
 * @category getters
 */
export const tableLines = (text: string): ReadonlyArray<string> =>
  A.map(visibleLines(text), (line) => (/^[ \t]*\|/.test(line) ? line : ""))

/**
 * Every link and every heading a body writes, outside code, in the order written: a link with the line of the file
 * its destination is on, a heading with the line it starts on. A heading is ATX (`#` to `######`) or setext (words
 * underlined with `=` or `-`); one inside a block quote or a list item is the quote's or the item's and is not read
 * as the body's.
 *
 * @category getters
 */
export const readBody = (body: Body): ReadBody => {
  const lines = A.map(Str.split(/\r?\n/)(body.text), (text, index) => ({ number: body.first + index, text }))
  const blocks = A.fromIterable(proseBlocks(lines))
  const quoted = (heading: WrittenHeading): boolean =>
    O.exists(A.get(lines, heading.line - body.first), (line) => unquoted({ text: line.text, most: 1 }).depth > 0)
  return ReadBody.make({
    links: linksOf(A.map(blocks, (block) => block.lines)),
    headings: A.filter(A.flatMap(blocks, headingsOf), (heading) => !quoted(heading))
  })
}

/**
 * Every link a body writes, outside code, in the order written, each with the line of the file its destination is on.
 *
 * @category getters
 */
export const writtenLinks = (body: Body): ReadonlyArray<WrittenLink> => readBody(body).links

/** The links of a body's prose blocks, reference links resolved against the definitions anywhere among them. */
const linksOf = (blocks: ReadonlyArray<ReadonlyArray<NumberedLine>>): ReadonlyArray<WrittenLink> => {
  const split = A.map(blocks, splitDefinitions)
  // The first definition of a label wins, wherever it is in the body.
  const definitions = A.reduce(split, HashMap.empty<string, Definition>(), (kept, { definitions: written }) =>
    A.reduce(written, kept, (map, [label, definition]) =>
      HashMap.has(map, label) ? map : HashMap.set(map, label, definition)
    )
  )
  return A.flatMap(split, ({ prose }) => linksOfBlock({ block: prose, definitions }))
}
