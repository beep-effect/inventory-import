/**
 * One doc block read as text into the parts of the documentation model: its lead, its **When to use**, **Details**
 * and **Gotchas** sections, its titled examples with each fence's language and info string, its tags as written, the
 * text of each `@see`, and what in it breaks the layout. A port of the block parser of Effect's `@effect/jsdocs`
 * (`parseJSDocBlock`, `parseDescriptionContent`, `parseSection`, `parseExample`, `parseTags`), with its diagnostics'
 * codes and words.
 *
 * **Details**
 *
 * Effect's parser keeps nothing of a block that breaks the layout; this one keeps what it can read and lists the rest
 * as problems, since most blocks here were written before the layout: the lead is the first paragraph whatever
 * follows it, a section is kept the first time it appears (also when the block opens with it, or when no blank line
 * parts it from the lead), an example is kept when its title reads, and a paragraph under no heading is named and left
 * out. An example is read only under Effect's heading, `**Example** (Title)`; a heading with the title inside the
 * bold, `**Example (Title)**`, is named with a code of its own (`example-heading-spelling`) and its example left out.
 * An example's fence may be of any language, which the model records.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import { dual, pipe } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { Parser } from "commonmark"
import { ts } from "ts-morph"

import type { DocExample, DocSections, DocTags } from "@beep/doc-model/DocModel.schema"

/**
 * One finding of the block parser, with its code, repair and range within the written block.
 *
 * @category models
 */
export interface BlockProblem {
  readonly code: string
  readonly message: string
  readonly range: readonly [number, number]
}

/**
 * A doc block read into the model's parts, each in the form the model's JSON writes it.
 *
 * @category models
 */
export interface BlockReading {
  /** The lead and the three sections. */
  readonly description: DocSections.Encoded
  /** The titled examples, in order. */
  readonly examples: ReadonlyArray<DocExample.Encoded>
  /** `@category`, `@deprecated` and `@default` as written. */
  readonly tags: DocTags.Encoded
  /** The text of each `@see` tag, in order. */
  readonly see: ReadonlyArray<string>
  /** What in the block breaks the layout. */
  readonly problems: ReadonlyArray<BlockProblem>
}

interface BlockTag {
  readonly name: string
  readonly value: string
  readonly line: number
  readonly range: BlockProblem["range"]
  readonly valueEnd: number
}

interface LineProblem {
  readonly line: number
  readonly code: string
  readonly message: string
}

const standardHeadings = ["**When to use**", "**Details**", "**Gotchas**"] as const

const whenToUsePrefixes = ["Use to", "Use when", "Use as", "Use with"] as const

const problem =
  (line: number) =>
  (code: string) =>
  (message: string): LineProblem => ({ line, code, message })

const isBlank = (line: string): boolean => Str.isEmpty(Str.trim(line))

const isStandardHeading = (line: string): boolean => A.contains(standardHeadings, line)

const isNearMissHeading = (line: string): boolean =>
  /^\*\*(When to use|When To Use|Details|Gotchas).*\*\*/.test(line) && !isStandardHeading(line)

const isBoldOnlyLine = (line: string): boolean => /^\*\*[^*]+\*\*\s*$/.test(line)

const isMarkdownHeading = (line: string): boolean => /^#{1,6}\s+/.test(Str.trim(line))

// Any heading that opens with the word, so a misspelled one is named as an example's, not read as prose.
const isExampleLine = (line: string): boolean => Str.startsWith("**Example")(line)

// Effect's heading: the word in bold, the title after it in brackets.
const exampleHeading = /^\*\*Example\*\* \((.+)\)$/

// The other spelling, with the title inside the bold.
const insideHeading = /^\*\*Example \(.+\)\*\*$/

const isFenceLine = (line: string): boolean => Str.startsWith("```")(Str.trim(line))

const isFenceClose = (line: string): boolean => Str.trim(line) === "```"

const fenceMarker = (line: string): O.Option<string> => {
  const opening = /^(?:(`{3,})[^`]*|(~{3,}).*)$/.exec(Str.trim(line))
  return O.fromNullishOr(opening?.[1] ?? opening?.[2])
}

const closesMarkdownFence =
  (opening: string) =>
  (line: string): boolean => {
    const marker = Str.trim(line)
    return Str.startsWith(opening)(marker) && /^(?:`+|~+)$/.test(marker)
  }

const isHeadingLine = (line: O.Option<string>): boolean =>
  O.exists(line, (written) => {
    const trimmed = Str.trim(written)
    return (
      isStandardHeading(trimmed) ||
      isExampleLine(trimmed) ||
      isNearMissHeading(trimmed) ||
      isBoldOnlyLine(trimmed) ||
      isMarkdownHeading(trimmed)
    )
  })

// A misplaced tag can touch a Markdown block without a separating blank line.
const isTagBoundary = (text: string): boolean =>
  isHeadingLine(O.some(text)) ||
  O.isSome(fenceMarker(text)) ||
  /^(?:[-+*]|\d{1,9}[.)])(?:\s|$)/.test(text) ||
  /^(?:>|\||<[A-Za-z!/?]|\[[^\]]+\]:)/.test(text) ||
  /^(?:=+|-+|([*_-])(?:[ \t]*\1){2,})$/.test(text)

const lineAt =
  (lines: ReadonlyArray<string>) =>
  (index: number): O.Option<string> =>
    A.get(lines, index)

const blankAt =
  (lines: ReadonlyArray<string>) =>
  (index: number): boolean =>
    O.exists(A.get(lines, index), isBlank)

// The lines with the blank ones at either end left out, joined: Effect's `joinBody`.
const joinBody = (lines: ReadonlyArray<string>): string =>
  pipe(lines, A.dropWhile(isBlank), A.reverse, A.dropWhile(isBlank), A.reverse, A.join("\n"))

// The lines from one index up to another.
const between =
  (lines: ReadonlyArray<string>) =>
  (range: readonly [number, number]): ReadonlyArray<string> =>
    A.take(A.drop(lines, range[0]), range[1] - range[0])

const nonEmpty = (text: string): string | null => (Str.isEmpty(Str.trim(text)) ? null : text)

interface BlockLine {
  readonly text: string
  readonly markdown: string
  readonly range: BlockProblem["range"]
}

const rawLines = (raw: string): ReadonlyArray<BlockLine> => {
  const opening = /^\/\*\*[ \t]?/.exec(raw)?.[0].length ?? 0
  const body = Str.replace(/\*\/$/, "")(Str.slice(opening)(raw))
  const lines = A.map(A.fromIterable(Str.matchAll(/([^\r\n]*)(\r\n|\r|\n|$)/g)(body)), (match): BlockLine => {
    const written = match[1] ?? ""
    const offset = match.index ?? 0
    const prefix = offset === 0 ? 0 : (/^[ \t]*\* ?/.exec(written)?.[0].length ?? 0)
    const start = opening + offset + prefix
    const markdown = Str.slice(prefix)(written)
    const text = Str.trimEnd(markdown)
    return { text, markdown, range: [start, start + text.length] }
  })
  // The terminal empty match represents a line only if the body ends at a line break.
  const hasFinalBlank = /[\r\n]$/.test(body)
  const written = Str.isEmpty(body) || hasFinalBlank ? lines : A.dropRight(lines, 1)
  const fromStart = O.exists(A.head(written), (line) => isBlank(line.text)) ? A.drop(written, 1) : written
  return O.exists(A.last(fromStart), (line) => isBlank(line.text)) ? A.dropRight(fromStart, 1) : fromStart
}

/**
 * A block's lines without its `/**` and its close, each line's leading `*` and the one space after it taken off and its
 * trailing spaces dropped, and one blank line at either end left out.
 *
 * @category converting
 */
export const blockLines = (raw: string): ReadonlyArray<string> => A.map(rawLines(raw), (line) => line.text)

/**
 * The words and punctuation of doc prose with each run of whitespace read as one space.
 *
 * @category converting
 */
export const docWords = (prose: string): string => Str.trim(Str.replace(/\s+/g, " ")(prose))

const parseDoc = (raw: string): O.Option<ts.JSDoc> => {
  const source = ts.createSourceFile("block.ts", `${raw}\nconst documented = 0`, ts.ScriptTarget.Latest, true)
  return O.flatMap(A.head(source.statements), (host) => A.findFirst(ts.getJSDocCommentsAndTags(host), ts.isJSDoc))
}

const isDocTag = (node: ts.Node): node is ts.JSDocTag =>
  Num.between(node.kind, { minimum: ts.SyntaxKind.FirstJSDocTagNode, maximum: ts.SyntaxKind.LastJSDocTagNode })

interface TagSource {
  readonly raw: string
  readonly lines: ReadonlyArray<BlockLine>
  readonly code: ReadonlyArray<BlockProblem["range"]>
  readonly doc?: ts.JSDoc
  readonly preserveMarkdown?: boolean
}

const tagNodes = ({ doc, preserveMarkdown }: { readonly doc: ts.JSDoc; readonly preserveMarkdown: boolean }) => {
  const nodes = A.empty<ts.JSDocTag>()
  const visit = (node: ts.Node): void => {
    if (isDocTag(node)) nodes.push(node)
    ts.forEachChild(node, visit)
  }
  visit(doc)
  return preserveMarkdown
    ? A.sort(
        nodes,
        Order.mapInput(Order.Number, (node: ts.JSDocTag) => node.pos)
      )
    : nodes
}

// TypeScript can see tags in code. Only tags in the block's prose have a source line.
const lineOfTag = (source: TagSource) => (start: number) => {
  if (A.some(source.code, ([from, to]) => from <= start && start < to)) return O.none<number>()
  return A.findFirstIndex(
    source.lines,
    ({ range, text }) =>
      range[0] <= start && start < range[1] && !(source.preserveMarkdown === true && isTagBoundary(Str.trim(text)))
  )
}

const tagValue = ({
  rawValue,
  end,
  stopsAtMarkdown
}: {
  readonly rawValue: string
  readonly end: number
  readonly stopsAtMarkdown: boolean
}) => {
  const [first, ...rest] = A.map(A.fromIterable(Str.matchAll(/([^\r\n]*)(?:\r\n|\r|\n|$)/g)(rawValue)), (match) => {
    const offset = match.index ?? 0
    const written = Str.trimEnd(match[1] ?? "")
    return {
      text: Str.trim(offset === 0 ? written : Str.replace(/^[ \t]*\* ?/, "")(written)),
      end: end + offset + written.length
    }
  })
  const parts = A.prepend(
    A.takeWhile(rest, ({ text }) => !isBlank(text) && !isFenceLine(text) && !(stopsAtMarkdown && isTagBoundary(text))),
    first ?? { text: "", end }
  )
  return {
    value: Str.trim(
      A.join(
        A.map(parts, (part) => part.text),
        "\n"
      )
    ),
    valueEnd: A.last(parts).pipe(
      O.map((part) => part.end),
      O.getOrElse(() => end)
    )
  }
}

const blockTags = (source: TagSource): ReadonlyArray<BlockTag> => {
  const parsed = O.orElse(O.fromNullishOr(source.doc), () => parseDoc(source.raw))
  if (O.isNone(parsed)) return []
  const doc = parsed.value
  const preserveMarkdown = source.preserveMarkdown === true
  const ordered = tagNodes({ doc, preserveMarkdown })
  return A.flatMap(ordered, (node, index): ReadonlyArray<BlockTag> => {
    const start = node.pos - doc.pos
    const line = lineOfTag(source)(start)
    if (O.isNone(line)) return []
    const end = node.tagName.end - doc.pos
    // A nested tag starts a new range when repairing Markdown, even if TypeScript places it inside the parent tag.
    const limit = preserveMarkdown
      ? Math.min(node.end - doc.pos, (ordered[index + 1]?.pos ?? doc.end) - doc.pos, source.raw.length - 2)
      : node.end - doc.pos
    const name = node.tagName.text
    const value = tagValue({
      rawValue: Str.slice(end, limit)(source.raw),
      end,
      stopsAtMarkdown: preserveMarkdown || name === "category"
    })
    return [{ name, ...value, line: line.value, range: [start, end] }]
  })
}

interface Step<A> {
  readonly value: O.Option<A>
  readonly next: number
  readonly problems: ReadonlyArray<LineProblem>
}

/** Where a section's scan is: the next line's index, and whether the lines before left a fence open. */
interface SectionScan {
  readonly next: number
  readonly inFence: boolean
}

// A Markdown heading outside a fence, which a description may not hold.
const headingProblem = ({ inFence, next, trimmed }: SectionScan & { readonly trimmed: string }) =>
  !inFence && isMarkdownHeading(trimmed)
    ? O.some(problem(next)("invalid-heading")("Markdown headings are not allowed in JSDoc descriptions"))
    : O.none()

// One line of a section: its problem and the scan after it, or none where the section ends (outside a fence, at a
// heading or at the blank line before one).
const sectionLine = ({
  inFence: wasInFence,
  lines,
  next
}: SectionScan & { readonly lines: ReadonlyArray<string> }): O.Option<
  readonly [O.Option<LineProblem>, SectionScan]
> => {
  const text = lineAt(lines)(next)
  if (O.isNone(text)) return O.none()
  const trimmed = Str.trim(text.value)
  const inFence = wasInFence !== (wasInFence ? isFenceClose(trimmed) : isFenceLine(trimmed))
  const ends = isHeadingLine(text) || (Str.isEmpty(trimmed) && isHeadingLine(lineAt(lines)(next + 1)))
  if (!inFence && ends) return O.none()
  return O.some([headingProblem({ inFence, next, trimmed }), { next: next + 1, inFence }])
}

// A section from its heading to the blank line before the next heading: Effect's `parseSection`.
const sectionAt =
  (lines: ReadonlyArray<string>) =>
  (headingIndex: number): Step<string> => {
    const line = lineAt(lines)
    const heading = line(headingIndex).pipe(
      O.map(Str.trim),
      O.getOrElse(() => "")
    )
    const followsBlank = blankAt(lines)(headingIndex + 1)
    const start = followsBlank ? headingIndex + 2 : headingIndex + 1
    const steps = Iterable.unfold({ next: start, inFence: false }, (scan) => sectionLine({ lines, ...scan }))
    const scanned = A.fromIterable(steps)
    const body = joinBody(between(lines)([start, start + scanned.length]))
    const problems = [
      ...(followsBlank
        ? []
        : [problem(headingIndex)("invalid-spacing")(`${heading} must be followed by exactly one blank line`)]),
      ...A.getSomes(scanned),
      ...(Str.isEmpty(Str.trim(body))
        ? [problem(headingIndex)("empty-section")(`${heading} must have a non-empty body`)]
        : [])
    ]
    return { value: O.liftPredicate(body, Str.isNonEmpty), next: start + scanned.length, problems }
  }

// The fence's info string, split into its language (the first word) and the whole, both absent on a bare fence.
const fenceInfo = (line: string): { readonly language: string | null; readonly info: string | null } => {
  const info = Str.trim(Str.slice(3)(Str.trim(line)))
  if (Str.isEmpty(info)) return { language: null, info: null }
  return { language: O.getOrElse(A.head(Str.split(info, /\s+/)), () => info), info }
}

const trimmedAt =
  (lines: ReadonlyArray<string>) =>
  (index: number): string =>
    lineAt(lines)(index).pipe(
      O.map(Str.trim),
      O.getOrElse(() => "")
    )

// The problems of an example's title line: its spelling and the blank line after it.
const exampleHeadingProblems = (input: {
  readonly heading: string
  readonly headingIndex: number
  readonly titled: boolean
  readonly followsBlank: boolean
}): ReadonlyArray<LineProblem> => {
  const at = problem(input.headingIndex)
  const spelling = insideHeading.test(input.heading)
    ? at("example-heading-spelling")("Example headings are written **Example** (Title), not **Example (Title)**")
    : at("malformed-example")("Examples must be titled **Example** (Title)")
  return A.getSomes([
    input.titled ? O.none() : O.some(spelling),
    input.followsBlank
      ? O.none()
      : O.some(at("invalid-spacing")("Example headings must be followed by exactly one blank line"))
  ])
}

// Where an example's code fence opens, or where its prose stops without one: a heading, a blank line before one, or a tag.
const fenceSearch =
  (lines: ReadonlyArray<string>) =>
  (bodyStart: number): { readonly index: number; readonly fence: O.Option<number> } => {
    const line = lineAt(lines)
    const stops = (index: number): boolean =>
      isHeadingLine(line(index)) ||
      (Str.isEmpty(trimmedAt(lines)(index)) && isHeadingLine(line(index + 1))) ||
      Str.startsWith("@")(trimmedAt(lines)(index))
    let index = bodyStart
    while (index < lines.length) {
      const trimmed = trimmedAt(lines)(index)
      if (isFenceLine(trimmed)) return { index, fence: O.some(index) }
      if (stops(index)) break
      index += 1
    }
    return { index, fence: O.none() }
  }

// The line that closes a code fence opened just before `codeStart`, or the end of the lines when none does.
const fenceClose =
  (lines: ReadonlyArray<string>) =>
  (codeStart: number): number => {
    let index = codeStart
    while (index < lines.length && !O.exists(lineAt(lines)(index), isFenceClose)) index += 1
    return index
  }

// The problems of an example's body: prose spacing, the fence's language, its close, its code and what follows it.
const exampleBodyProblems = (input: {
  readonly lines: ReadonlyArray<string>
  readonly headingIndex: number
  readonly fenceIndex: number
  readonly bodyLines: ReadonlyArray<string>
  readonly prose: string
  readonly info: string | null
  readonly code: string
  readonly closeIndex: number
}): ReadonlyArray<LineProblem> => {
  const { lines, headingIndex, fenceIndex, closeIndex } = input
  const next = closeIndex + 1
  const followedBadly =
    next < lines.length &&
    !O.exists(
      lineAt(lines)(next),
      (written) => Str.isEmpty(Str.trim(written)) || Str.startsWith("@")(Str.trim(written))
    )
  const checks: ReadonlyArray<readonly [boolean, LineProblem]> = [
    [
      Str.isNonEmpty(input.prose) && !O.exists(A.last(input.bodyLines), isBlank),
      problem(headingIndex)("invalid-spacing")("Example prose must be separated from code by exactly one blank line")
    ],
    [
      input.info !== "ts" && input.info !== "ts check",
      problem(fenceIndex)("example-language")("Examples must use a ts or ts check fence")
    ],
    [closeIndex >= lines.length, problem(fenceIndex)("malformed-example")("Examples must close the code fence")],
    [
      Str.isEmpty(Str.trim(input.code)),
      problem(fenceIndex)("malformed-example")("Examples must include non-empty code")
    ],
    [
      followedBadly,
      problem(headingIndex)("invalid-spacing")(
        "Examples must be separated from following content by exactly one blank line"
      )
    ]
  ]
  return A.map(
    A.filter(checks, ([fails]) => fails),
    ([, found]) => found
  )
}

// An example from its title to its fence's close: Effect's `parseExample`, with the title written `**Example** (Title)`.
const exampleAt =
  (lines: ReadonlyArray<string>) =>
  (headingIndex: number): Step<DocExample.Encoded> & { readonly fence: O.Option<number> } => {
    const heading = trimmedAt(lines)(headingIndex)
    const title = O.flatMap(O.fromNullishOr(exampleHeading.exec(heading)), (match) =>
      O.liftPredicate(Str.trim(match[1] ?? ""), Str.isNonEmpty)
    )
    const followsBlank = blankAt(lines)(headingIndex + 1)
    const headingProblems = exampleHeadingProblems({ heading, headingIndex, titled: O.isSome(title), followsBlank })
    const bodyStart = followsBlank ? headingIndex + 2 : headingIndex + 1
    const { index, fence } = fenceSearch(lines)(bodyStart)
    if (O.isNone(fence)) {
      return {
        value: O.none(),
        next: index,
        fence,
        problems: A.append(
          headingProblems,
          problem(headingIndex)("malformed-example")("Examples must include a non-empty code fence")
        )
      }
    }
    const fenceIndex = fence.value
    const bodyLines = between(lines)([bodyStart, fenceIndex])
    const prose = joinBody(bodyLines)
    const opened = lineAt(lines)(fenceIndex).pipe(
      O.getOrElse(() => "```"),
      fenceInfo
    )
    const codeStart = fenceIndex + 1
    const closeIndex = fenceClose(lines)(codeStart)
    const code = joinBody(between(lines)([codeStart, closeIndex]))
    const problems = A.appendAll(
      headingProblems,
      exampleBodyProblems({ lines, headingIndex, fenceIndex, bodyLines, prose, info: opened.info, code, closeIndex })
    )
    const value = O.flatMap(title, (written) =>
      Str.isEmpty(Str.trim(code))
        ? O.none<DocExample.Encoded>()
        : O.some({ title: written, body: nonEmpty(prose), language: opened.language, info: opened.info, code })
    )
    return { value, next: closeIndex + 1, fence, problems }
  }

interface Sections {
  readonly whenToUse: string | null
  readonly details: string | null
  readonly gotchas: string | null
}

const sectionKey = (heading: string): keyof Sections =>
  heading === "**When to use**" ? "whenToUse" : heading === "**Details**" ? "details" : "gotchas"

const startsDescriptionPart = (line: O.Option<string>): boolean => isHeadingLine(line) || O.exists(line, isFenceLine)

const descriptionLead = (lines: ReadonlyArray<string>) => {
  const line = lineAt(lines)
  const blank = blankAt(lines)
  const paragraph = A.takeWhile(lines, (written) => !isBlank(written) && !startsDescriptionPart(O.some(written)))
  const next = paragraph.length
  const lead = nonEmpty(joinBody(paragraph))
  const problems = A.getSomes([
    lead === null ? O.some(problem(0)("missing-description")("JSDoc must include a short description")) : O.none(),
    blank(next) && next + 1 < lines.length && !startsDescriptionPart(line(next + 1))
      ? O.some(problem(next)("multiple-description-paragraphs")("JSDoc short description must be one paragraph"))
      : O.none()
  ])
  return { lead, next, problems }
}

const initialDescription = (lead: ReturnType<typeof descriptionLead>) => {
  const sections: Sections = { whenToUse: null, details: null, gotchas: null }
  return {
    index: lead.next,
    sections,
    examples: Chunk.empty<DocExample.Encoded>(),
    exampleFences: Chunk.empty<number>(),
    whenToUseIndex: 0,
    order: -1,
    examplesStarted: false,
    problems: Chunk.fromIterable(lead.problems)
  }
}
type ParseState = ReturnType<typeof initialDescription>

const addProblem: {
  (finding: LineProblem): (state: ParseState) => ParseState
  (state: ParseState, finding: LineProblem): ParseState
} = dual(2, (state: ParseState, finding: LineProblem): ParseState => ({
  ...state,
  problems: Chunk.append(state.problems, finding)
}))

const pastLines =
  (lines: ReadonlyArray<string>) =>
  (include: (index: number) => boolean) =>
  (start: number): number => {
    let cursor = start
    while (cursor < lines.length && include(cursor)) cursor += 1
    return cursor
  }
const pastParagraph = (lines: ReadonlyArray<string>) => pastLines(lines)((index) => !blankAt(lines)(index))

const descriptionSpacing = (lines: ReadonlyArray<string>) => {
  const line = lineAt(lines)
  const isBlankLine = blankAt(lines)
  const badDescription = (index: number) =>
    problem(index)("invalid-description")("JSDoc description content must appear under a standard section heading")
  const badSpacing = (index: number) =>
    problem(index)("invalid-spacing")("JSDoc sections must be separated by exactly one blank line")

  return (state: ParseState): Result.Result<ParseState, ParseState> => {
    const { index } = state
    if (isBlankLine(index)) {
      const next = pastLines(lines)(isBlankLine)(index + 1)
      const checked = next > index + 1 ? addProblem(state, badSpacing(index)) : state
      const spaced = { ...checked, index: next }
      return next >= lines.length ? Result.fail(spaced) : Result.succeed(spaced)
    }
    if (isHeadingLine(line(index))) return Result.succeed(index > 0 ? addProblem(state, badSpacing(index)) : state)
    if (O.exists(line(index), isFenceLine)) return Result.succeed(state)
    return Result.fail({ ...addProblem(state, badDescription(index)), index: pastParagraph(lines)(index) })
  }
}

const readExample =
  (lines: ReadonlyArray<string>) =>
  (state: ParseState): ParseState => {
    const { index } = state
    const step = exampleAt(lines)(index)
    const next = {
      ...state,
      examplesStarted: true,
      index: Math.max(step.next, index + 1),
      problems: Chunk.appendAll(state.problems, Chunk.fromIterable(step.problems)),
      exampleFences: O.match(step.fence, {
        onNone: () => state.exampleFences,
        onSome: (fence) => Chunk.append(state.exampleFences, fence)
      })
    }
    if (O.isNone(step.value)) return next
    const example = step.value.value
    const key = Str.toLowerCase(example.title)
    const checked = Chunk.some(state.examples, (prior) => Str.toLowerCase(prior.title) === key)
      ? addProblem(next, problem(index)("duplicate-example")(`Duplicate example title: ${example.title}`))
      : next
    return { ...checked, examples: Chunk.append(state.examples, example) }
  }

const readSection =
  (lines: ReadonlyArray<string>) =>
  ({ state, heading }: { readonly state: ParseState; readonly heading: string }): ParseState => {
    const { index, order } = state
    const afterExamples = state.examplesStarted
      ? addProblem(state, problem(index)("section-after-example")(`${heading} must appear before examples`))
      : state
    const headingOrder = O.getOrElse(
      A.findFirstIndex(standardHeadings, (known) => known === heading),
      () => order
    )
    const ordered =
      headingOrder <= order
        ? addProblem(afterExamples, problem(index)("section-out-of-order")(`${heading} is out of order or duplicated`))
        : afterExamples
    const key = sectionKey(heading)
    const step = sectionAt(lines)(index)
    const next = {
      ...ordered,
      index: Math.max(step.next, index + 1),
      order: Math.max(order, headingOrder),
      problems: Chunk.appendAll(ordered.problems, Chunk.fromIterable(step.problems))
    }
    if (state.sections[key] !== null)
      return addProblem(next, problem(index)("duplicate-section")(`${heading} may appear at most once`))
    return {
      ...next,
      sections: R.set(state.sections, key, O.getOrNull(step.value)),
      whenToUseIndex: key === "whenToUse" ? index : state.whenToUseIndex
    }
  }

const unrecognizedHeading = ({ heading, index }: { readonly heading: string; readonly index: number }) => {
  if (isNearMissHeading(heading)) return problem(index)("invalid-heading")(`Invalid JSDoc section heading: ${heading}`)
  if (isBoldOnlyLine(heading)) return problem(index)("unknown-heading")(`Unknown JSDoc section heading: ${heading}`)
  if (isMarkdownHeading(heading))
    return problem(index)("invalid-heading")("Markdown headings are not allowed in JSDoc descriptions")
  return problem(index)("invalid-description")("JSDoc description content must appear under a standard section heading")
}

const readOther =
  (lines: ReadonlyArray<string>) =>
  ({ state, trimmed }: { readonly state: ParseState; readonly trimmed: string }): ParseState => {
    let { index } = state
    if (isFenceLine(trimmed)) {
      index += 1
      while (index < lines.length && !O.exists(lineAt(lines)(index), isFenceClose)) index += 1
      return { ...state, index: index + 1 }
    }
    return {
      ...addProblem(state, unrecognizedHeading({ heading: trimmed, index })),
      index: pastParagraph(lines)(index)
    }
  }

const whenToUseProblems = ({
  sections,
  whenToUseIndex
}: Pick<ParseState, "sections" | "whenToUseIndex">): ReadonlyArray<LineProblem> => {
  if (sections.whenToUse === null) return []
  const written = Str.trimStart(sections.whenToUse)
  if (A.some(whenToUsePrefixes, (prefix) => written === prefix || Str.startsWith(`${prefix} `)(written))) return []
  return [
    problem(whenToUseIndex)("when-to-use-format")(
      `**When to use** must start with one of: ${A.join(
        A.map(whenToUsePrefixes, (prefix) => `\`${prefix}\``),
        ", "
      )}`
    )
  ]
}

// The lead, the sections and the examples of the lines before the first tag: Effect's `parseDescriptionContent`.
const descriptionOf = (
  lines: ReadonlyArray<string>
): {
  readonly description: DocSections.Encoded
  readonly examples: ReadonlyArray<DocExample.Encoded>
  readonly exampleFences: ReadonlyArray<number>
  readonly problems: ReadonlyArray<LineProblem>
} => {
  const lead = descriptionLead(lines)
  const line = lineAt(lines)
  const afterSpacing = descriptionSpacing(lines)
  const parsed = A.reduce(lines, initialDescription(lead), (state, _, at) => {
    if (at !== state.index) return state
    const spaced = afterSpacing(state)
    if (Result.isFailure(spaced)) return spaced.failure
    const next = spaced.success
    const trimmed = line(next.index).pipe(
      O.map(Str.trim),
      O.getOrElse(() => "")
    )
    if (isExampleLine(trimmed)) return readExample(lines)(next)
    if (isStandardHeading(trimmed)) return readSection(lines)({ state: next, heading: trimmed })
    return readOther(lines)({ state: next, trimmed })
  })
  return {
    description: { lead: lead.lead, ...parsed.sections },
    examples: A.fromIterable(parsed.examples),
    exampleFences: A.fromIterable(parsed.exampleFences),
    problems: [...parsed.problems, ...whenToUseProblems(parsed)]
  }
}

// The first value of a tag, when the block has the tag.
const firstValue =
  (tags: ReadonlyArray<BlockTag>) =>
  (name: string): O.Option<string> =>
    O.map(
      A.findFirst(tags, (tag) => tag.name === name),
      (tag) => tag.value
    )

interface Fence {
  readonly line: number
  readonly range: BlockProblem["range"]
  readonly marker: string
}

const fencesOf = ({
  lines,
  end
}: {
  readonly lines: ReadonlyArray<BlockLine>
  readonly end: number
}): ReadonlyArray<Fence> => {
  const { open, fences } = A.reduce(
    lines,
    { open: O.none<Fence>(), fences: Chunk.empty<Fence>() },
    (state, line, index) => {
      if (O.isNone(state.open)) {
        const open = O.map(fenceMarker(line.text), (marker): Fence => ({
          line: index,
          range: [line.range[0], end],
          marker
        }))
        return { ...state, open }
      }
      if (!closesMarkdownFence(state.open.value.marker)(line.text)) return state
      const fence = state.open.value
      return {
        open: O.none(),
        fences: Chunk.append(state.fences, { ...fence, range: [fence.range[0], line.range[1]] as const })
      }
    }
  )
  return A.appendAll(fences, O.toArray(open))
}

// The text a pattern matches in `text`, or "" when it matches nothing.
const matchedText = ({ pattern, text }: { readonly pattern: RegExp; readonly text: string }): string =>
  pattern.exec(text)?.[0] ?? ""

/** A tag's stretch, with the line's text before it, the block after it and the rest of its line. */
interface TagSpan {
  readonly start: number
  readonly end: number
  readonly prefix: string
  readonly rest: string
  readonly restOfLine: string
}

// A tag alone on its line: the line with its break, or up to the closing delimiter on it.
const ownLineRange = ({ end, prefix, rest, restOfLine, start }: TagSpan): O.Option<BlockProblem["range"]> => {
  if (!/^[ \t]*\*?[ \t]*$/.test(prefix)) return O.none()
  const newline = /^[ \t]*(?:\r\n|\r|\n)/.exec(rest)
  if (newline !== null) return O.some([start - prefix.length, end + newline[0].length])
  return /^[ \t]*\*\/$/.test(restOfLine) ? O.some([start - prefix.length, end]) : O.none()
}

// A tag that shares its line: with the blanks after it when text follows it, else with the blanks before it.
const inLineRange = ({ end, prefix, restOfLine, start }: TagSpan): BlockProblem["range"] =>
  Str.isNonEmpty(Str.trim(Str.replace(/\*\/$/, "")(restOfLine)))
    ? [start, end + matchedText({ pattern: /^[ \t]*/, text: restOfLine }).length]
    : [start - matchedText({ pattern: /[ \t]*$/, text: prefix }).length, end]

const removeTagRange =
  (raw: string) =>
  (tag: BlockTag): BlockProblem["range"] => {
    const [start] = tag.range
    const end = tag.valueEnd
    const rest = Str.slice(end)(raw)
    const span: TagSpan = {
      start,
      end,
      rest,
      prefix: matchedText({ pattern: /[^\r\n]*$/, text: Str.slice(0, start)(raw) }),
      restOfLine: matchedText({ pattern: /^[^\r\n]*/, text: rest })
    }
    return O.getOrElse(ownLineRange(span), () => inLineRange(span))
  }

const closingDelimiterLine =
  (raw: string) =>
  ([start, end]: readonly [number, number]): string => {
    if (/[\r\n]/.test(Str.slice(end - 1, end)(raw)) || !/^[ \t]*\*\/$/.test(Str.slice(end)(raw))) return ""
    return /(\r\n|\r|\n)[^\r\n]*$/.exec(Str.slice(start, end)(raw))?.[1] ?? ""
  }

const replaceCategory = ({
  raw,
  tag,
  role
}: {
  readonly raw: string
  readonly tag: BlockTag
  readonly role: string
}): string => {
  if (tag.value === role) return raw
  const start = tag.range[0]
  const end = tag.valueEnd
  const newline = closingDelimiterLine(raw)([start, end])
  return Str.slice(0, start)(raw) + `@category ${role}` + newline + Str.slice(end)(raw)
}

/**
 * Rewrites the first category and removes any duplicates. With no role, removes all categories.
 * The tag's source range leaves neighboring tags, headings and fences intact.
 *
 * @category converting
 */
export const rewriteCategories =
  (role: string | null) =>
  (raw: string): O.Option<string> => {
    const lines = rawLines(raw)
    const code = markdownCodeRanges(lines)
    const tags = A.filter(blockTags({ raw, lines, code }), (tag) => tag.name === "category")
    if (A.isReadonlyArrayEmpty(tags)) return O.none()
    const first = tags[0]
    return O.some(
      A.reduceRight(tags, raw, (text, tag) => {
        if (role !== null && tag === first) return replaceCategory({ raw: text, tag, role })
        const [start, end] = removeTagRange(text)(tag)
        return Str.slice(0, start)(text) + Str.slice(end)(text)
      })
    )
  }

const allowedTag = ({ name, moduleHeader }: { readonly name: string; readonly moduleHeader: boolean }): boolean =>
  A.contains(["see", "category", "deprecated", "default"], name) || (moduleHeader && name === "packageDocumentation")

// The parser reads columns after JSDoc prefixes are removed. Map its one-based lines back to the original source.
const markdownCodeRanges = (lines: ReadonlyArray<BlockLine>): ReadonlyArray<BlockProblem["range"]> => {
  const markdown = A.join(
    A.map(lines, (line) => line.markdown),
    "\n"
  )
  const walk = new Parser().parse(markdown + "\n").walker()
  const steps = Iterable.unfold(undefined, () => O.map(O.fromNullOr(walk.next()), (step) => [step, undefined]))
  return A.filterMap(steps, (step): Result.Result<BlockProblem["range"], void> => {
    const { entering, node } = step
    if (!entering || node.type !== "code_block") return Result.failVoid
    const [[first], [last]] = node.sourcepos
    const start = lines[first - 1]?.range[0]
    const end = lines[last - 1]?.range[1]
    return start !== undefined && end !== undefined ? Result.succeed([start, end]) : Result.failVoid
  })
}

const trimTrailingTagGap = (raw: string): string => {
  const gap = /(?:^[ \t]*\*[ \t]*(?:\r\n|\r|\n))+(?=[ \t]*\*\/$)/m.exec(raw)
  if (gap === null || A.some(markdownCodeRanges(rawLines(raw)), ([, end]) => end > gap.index)) return raw
  return Str.slice(0, gap.index)(raw) + Str.slice(gap.index + gap[0].length)(raw)
}

/**
 * Removes refused tag entries while preserving the rest of the block's source spelling.
 *
 * @category converting
 */
export const removeRefusedTags = ({
  raw,
  doc,
  moduleHeader
}: {
  readonly raw: string
  readonly doc: ts.JSDoc
  readonly moduleHeader: boolean
}): Result.Result<string, string> => {
  if (!Str.startsWith("/**")(raw) || O.getOrElse(Str.indexOf("*/", 2)(raw), () => -1) !== raw.length - 2)
    return Result.fail("Cannot locate both delimiters of a JSDoc block")
  const lines = rawLines(raw)
  const code = markdownCodeRanges(lines)
  const ranges = A.map(
    A.filter(
      blockTags({ raw, lines, code, doc, preserveMarkdown: true }),
      ({ name }) => !allowedTag({ name, moduleHeader })
    ),
    removeTagRange(raw)
  )
  const initial: Result.Result<{ readonly parts: Chunk.Chunk<string>; readonly cursor: number }, string> =
    Result.succeed({ parts: Chunk.empty<string>(), cursor: 0 })
  const edits = Iterable.unfold({ result: initial, index: 0 }, ({ result, index }) => {
    if (Result.isFailure(result)) return O.none()
    const range = A.get(ranges, index)
    if (O.isNone(range)) return O.none()
    const [start, end] = range.value
    const { parts, cursor } = result.success
    const next = (() => {
      if (
        !Num.between(start, { minimum: 3, maximum: end }) ||
        end > raw.length - 2 ||
        A.some(code, ([from, to]) => start < to && from < end)
      )
        return Result.fail("A refused tag removal would touch a JSDoc delimiter or fence")
      if (start < cursor && !isBlank(Str.slice(start, cursor)(raw))) return Result.fail("Refused tag removals overlap")
      const before = Str.slice(cursor, Math.max(start, cursor))(raw)
      // Keep the closing delimiter on its own line when the final tag spanned into that line.
      const newline = closingDelimiterLine(raw)(range.value)
      return Result.succeed({ parts: Chunk.append(parts, before + newline), cursor: Math.max(end, cursor) })
    })()
    return O.some([next, { result: next, index: index + 1 }])
  })
  const complete = Iterable.reduce(edits, initial, (_, step) => step)
  if (Result.isFailure(complete)) return Result.fail(complete.failure)
  const { parts, cursor } = complete.success
  const text = parts.pipe(A.fromIterable, A.append(Str.slice(cursor)(raw)), A.join(""))
  const next = A.isReadonlyArrayEmpty(ranges) ? text : trimTrailingTagGap(text)
  return O.getOrElse(Str.indexOf("*/", 2)(next), () => -1) === next.length - 2
    ? Result.succeed(next)
    : Result.fail("Refused tag removals would change where a JSDoc block closes")
}

// Match line-local diagnostics to their range in the written block.
const problemsAt =
  ({ lines, rawLength }: { readonly lines: ReadonlyArray<BlockLine>; readonly rawLength: number }) =>
  ({ line, code, message }: LineProblem): BlockProblem => ({
    code,
    message,
    range: A.get(lines, line).pipe(
      O.map((written) => written.range),
      O.getOrElse((): BlockProblem["range"] => [0, rawLength])
    )
  })

/**
 * A raw doc block, `/**` to its close, read into its lead, sections, titled examples, tags and `@see` texts, with what
 * in it breaks the layout.
 *
 * @category converting
 */
export const readBlock = (raw: string): BlockReading => readScopedBlock({ raw, moduleHeader: false })

// The description's lines: those before the first tag, with any prose on the tag's own line before it.
const descriptionLines = ({
  lines,
  tags,
  written
}: {
  readonly lines: ReadonlyArray<string>
  readonly tags: ReadonlyArray<BlockTag>
  readonly written: ReadonlyArray<BlockLine>
}): ReadonlyArray<string> =>
  O.match(A.head(tags), {
    onNone: () => lines,
    onSome: (tag) => {
      const before = A.take(lines, tag.line)
      const prefix = O.map(A.get(written, tag.line), (line) =>
        Str.trimEnd(Str.slice(0, tag.range[0] - line.range[0])(line.text))
      )
      return prefix.pipe(
        O.filter(Str.isNonEmpty),
        O.match({
          onNone: () => before,
          onSome: (prose) => A.append(before, prose)
        })
      )
    }
  })

/** A description's lines, where its tags start, and whether it has any. */
interface Spacing {
  readonly content: ReadonlyArray<string>
  readonly firstTag: number
  readonly hasTags: boolean
}

// Tags not set off from the description by exactly one blank line.
const tagSpacingProblem = ({ content, firstTag, hasTags }: Spacing): O.Option<LineProblem> => {
  const endsBlank = O.exists(A.last(content), isBlank)
  const twoBlank = endsBlank && (content.length < 2 || O.exists(A.get(content, content.length - 2), isBlank))
  return hasTags && A.isReadonlyArrayNonEmpty(content) && (!endsBlank || twoBlank)
    ? O.some(
        problem(firstTag)("invalid-spacing")(
          "JSDoc tags must be separated from description content by exactly one blank line"
        )
      )
    : O.none()
}

// The blank lines a description may not have: one exactly before the tags, none leading and none trailing; and the
// description without the blank before the tags.
const blankLineProblems = (
  spacing: Spacing
): { readonly problems: ReadonlyArray<LineProblem>; readonly withoutTagBlank: ReadonlyArray<string> } => {
  const { content, hasTags } = spacing
  const withoutTagBlank = hasTags && O.exists(A.last(content), isBlank) ? A.dropRight(content, 1) : content
  const problems = A.getSomes([
    tagSpacingProblem(spacing),
    O.exists(A.head(content), isBlank)
      ? O.some(problem(0)("leading-blank")("JSDoc must not start with a blank line"))
      : O.none(),
    O.exists(A.last(withoutTagBlank), isBlank)
      ? O.some(
          problem(withoutTagBlank.length - 1)("trailing-blank")("JSDoc description must not end with a blank line")
        )
      : O.none()
  ])
  return { problems, withoutTagBlank }
}

// A heading after the first tag, outside a Markdown code stretch: sections and examples come before the tags.
const sectionsAfterTags = ({
  code,
  firstTag,
  written
}: {
  readonly written: ReadonlyArray<BlockLine>
  readonly firstTag: number
  readonly code: ReadonlyArray<BlockProblem["range"]>
}): ReadonlyArray<LineProblem> =>
  A.filterMap(A.drop(written, firstTag + 1), (line, index) =>
    isHeadingLine(O.some(line.text)) && !A.some(code, ([start, end]) => start <= line.range[0] && line.range[0] < end)
      ? Result.succeed(
          problem(firstTag + 1 + index)("section-after-tag")("JSDoc sections and examples must appear before tags")
        )
      : Result.failVoid
  )

// The tags a block reading names: its category (and any more), whether it is deprecated, and its default.
const tagsRead = (tags: ReadonlyArray<BlockTag>): BlockReading["tags"] => {
  const categories = A.map(
    A.filter(tags, (tag) => tag.name === "category"),
    (tag) => tag.value
  )
  return {
    category: O.getOrNull(A.head(categories)),
    ...(categories.length > 1 ? { extraCategories: A.drop(categories, 1) } : {}),
    deprecated: O.getOrNull(firstValue(tags)("deprecated")),
    default: firstValue(tags)("default").pipe(O.filter(Str.isNonEmpty), O.getOrNull)
  }
}

// Two problems that say the same about the same stretch.
const sameProblem = ({ self, that }: { readonly self: BlockProblem; readonly that: BlockProblem }): boolean =>
  self.code === that.code &&
  self.message === that.message &&
  self.range[0] === that.range[0] &&
  self.range[1] === that.range[1]

/**
 * Whether the text after a see tag starts with a link and gives a purpose for following it.
 *
 * @category predicates
 */
export const hasSeePurpose = (text: string): boolean => /^\{@link\s+[^}]+\}\s+for\s+\S/s.test(text)

// A tag's problem: a `@see` that does not say what to follow it for, or a tag the block may not carry.
const tagProblems = ({
  moduleHeader,
  tag
}: {
  readonly tag: BlockTag
  readonly moduleHeader: boolean
}): ReadonlyArray<BlockProblem> => {
  if (tag.name === "see") {
    return hasSeePurpose(tag.value)
      ? []
      : [{ code: "see-purpose", message: "@see must be written as {@link X} for <purpose>", range: tag.range }]
  }
  if (allowedTag({ name: tag.name, moduleHeader })) return []
  return [
    {
      code: `forbidden-tag:@${tag.name}`,
      message:
        tag.name === "example"
          ? "@example is not allowed; use a canonical **Example** (Title) section"
          : `@${tag.name} is not allowed in declaration JSDoc`,
      range: tag.range
    }
  ]
}

/**
 * Reads a block's description, examples, tags, see links and problems, applying the module header's tag allowance only when `moduleHeader` is set.
 *
 * @category converting
 */
export const readScopedBlock = ({
  raw,
  moduleHeader,
  doc
}: {
  readonly raw: string
  readonly moduleHeader: boolean
  readonly doc?: ts.JSDoc
}): BlockReading => {
  const written = rawLines(raw)
  const lines = A.map(written, (line) => line.text)
  const fences = fencesOf({ lines: written, end: raw.length })
  const code = markdownCodeRanges(written)
  const tags = blockTags({ raw, lines: written, code, ...(doc === undefined ? {} : { doc }) })
  const content = descriptionLines({ lines, tags, written })
  const firstTag = A.head(tags).pipe(
    O.map((tag) => tag.line),
    O.getOrElse(() => lines.length)
  )
  const { problems, withoutTagBlank } = blankLineProblems({
    content,
    firstTag,
    hasTags: A.isReadonlyArrayNonEmpty(tags)
  })
  const read = descriptionOf(withoutTagBlank)
  const looseFences = A.map(
    A.filter(fences, (fence) => !A.contains(read.exampleFences, fence.line)),
    (fence) => problem(fence.line)("loose-ts-fence")("Code examples must use **Example** (Title) sections")
  )
  const layout = A.map(
    [...sectionsAfterTags({ code, firstTag, written }), ...problems, ...read.problems, ...looseFences],
    problemsAt({ lines: written, rawLength: raw.length })
  )
  return {
    description: read.description,
    examples: read.examples,
    tags: tagsRead(tags),
    see: A.filter(
      A.map(
        A.filter(tags, (tag) => tag.name === "see"),
        (tag) => tag.value
      ),
      Str.isNonEmpty
    ),
    problems: [
      ...A.dedupeWith(layout, (self, that) => sameProblem({ self, that })),
      ...A.flatMap(tags, (tag) => tagProblems({ tag, moduleHeader }))
    ]
  }
}

/**
 * The stretches of a raw doc block, as offsets into it, that a fence holds.
 *
 * @category getters
 */
export const fenceStretches = (raw: string): ReadonlyArray<readonly [number, number]> =>
  A.map(fencesOf({ lines: rawLines(raw), end: raw.length }), (fence) => fence.range)

/**
 * The exact source ranges of the Gotchas sections in a raw doc block, including their headings.
 *
 * @category getters
 */
export const docGotchas = (raw: string): ReadonlyArray<{ readonly start: number; readonly end: number }> => {
  const written = rawLines(raw)
  const code = markdownCodeRanges(written)
  const tags = blockTags({ raw, lines: written, code })
  const tagsStart = A.head(tags).pipe(
    O.map((tag) => tag.range[0]),
    O.getOrElse(() => raw.length - 2)
  )
  const isGotchas = (line: string): boolean => Str.toLowerCase(Str.trim(line)) === "**gotchas**"
  const headings = A.filter(written, (line) => {
    const [start] = line.range
    const text = Str.trim(line.text)
    return (
      start < tagsStart &&
      (isGotchas(text) || isStandardHeading(text) || exampleHeading.test(text)) &&
      !A.some(code, ([first, last]) => first <= start && start < last)
    )
  })
  return A.getSomes(
    A.map(headings, (line, index) =>
      isGotchas(line.text)
        ? O.some({
            start: line.range[0],
            end: A.get(headings, index + 1).pipe(
              O.map((next) => next.range[0]),
              O.getOrElse(() => tagsStart)
            )
          })
        : O.none()
    )
  )
}
