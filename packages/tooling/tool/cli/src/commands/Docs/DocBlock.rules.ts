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
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { Parser } from "commonmark"
import { ts } from "ts-morph"

import type { DocExample, DocSections, DocTags } from "./DocModel.schema.ts"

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
  node.kind >= ts.SyntaxKind.FirstJSDocTagNode && node.kind <= ts.SyntaxKind.LastJSDocTagNode

// TypeScript treats some code in fences as tags. Their spans locate the real tags once fenced spans are excluded.
const tagsOf = ({
  raw,
  lines,
  code,
  doc,
  preserveMarkdown
}: {
  readonly raw: string
  readonly lines: ReadonlyArray<BlockLine>
  readonly code: ReadonlyArray<BlockProblem["range"]>
  readonly doc: ts.JSDoc
  readonly preserveMarkdown?: boolean
}): ReadonlyArray<BlockTag> => {
  let tags = A.empty<BlockTag>()
  const nodes = A.empty<ts.JSDocTag>()
  const visit = (node: ts.Node): void => {
    if (isDocTag(node)) nodes.push(node)
    ts.forEachChild(node, visit)
  }
  visit(doc)
  const ordered =
    preserveMarkdown === true
      ? A.sort(
          nodes,
          Order.mapInput(Order.Number, (node: ts.JSDocTag) => node.pos)
        )
      : nodes
  for (const [index, node] of ordered.entries()) {
    const start = node.pos - doc.pos
    const end = node.tagName.end - doc.pos
    if (!A.some(code, ([from, to]) => from <= start && start < to)) {
      const line = A.findFirstIndex(
        lines,
        ({ range, text }) =>
          range[0] <= start && start < range[1] && !(preserveMarkdown === true && isTagBoundary(Str.trim(text)))
      )
      if (O.isSome(line)) {
        // A callback or typedef can own other tag nodes. Each tag gets only the text before the next tag.
        const next = ordered[index + 1]
        const valueLimit =
          preserveMarkdown === true
            ? Math.min(node.end - doc.pos, (next?.pos ?? doc.end) - doc.pos, raw.length - 2)
            : node.end - doc.pos
        const rawValue = Str.slice(end, valueLimit)(raw)
        const [first, ...rest] = A.map(
          A.fromIterable(Str.matchAll(/([^\r\n]*)(?:\r\n|\r|\n|$)/g)(rawValue)),
          (match) => {
            const offset = match.index ?? 0
            const written = Str.trimEnd(match[1] ?? "")
            return {
              text: Str.trim(offset === 0 ? written : Str.replace(/^[ \t]*\* ?/, "")(written)),
              end: end + offset + written.length
            }
          }
        )
        const parts = A.prepend(
          A.takeWhile(
            rest,
            ({ text }) =>
              !isBlank(text) &&
              !isFenceLine(text) &&
              (!(preserveMarkdown === true || node.tagName.text === "category") || !isTagBoundary(text))
          ),
          first ?? { text: "", end }
        )
        tags = A.append(tags, {
          name: node.tagName.text,
          value: Str.trim(
            A.join(
              A.map(parts, (part) => part.text),
              "\n"
            )
          ),
          line: line.value,
          range: [start, end],
          valueEnd: O.getOrElse(
            O.map(A.last(parts), (part) => part.end),
            () => end
          )
        })
      }
    }
  }
  return tags
}

interface Step<A> {
  readonly value: O.Option<A>
  readonly next: number
  readonly problems: ReadonlyArray<LineProblem>
}

// A section from its heading to the blank line before the next heading: Effect's `parseSection`.
const sectionAt =
  (lines: ReadonlyArray<string>) =>
  (headingIndex: number): Step<string> => {
    const line = lineAt(lines)
    const heading = O.getOrElse(O.map(line(headingIndex), Str.trim), () => "")
    let problems = A.empty<LineProblem>()
    if (!blankAt(lines)(headingIndex + 1)) {
      problems = A.append(
        problems,
        problem(headingIndex)("invalid-spacing")(`${heading} must be followed by exactly one blank line`)
      )
    }
    const start = blankAt(lines)(headingIndex + 1) ? headingIndex + 2 : headingIndex + 1
    let index = start
    let inFence = false
    while (index < lines.length) {
      const trimmed = O.getOrElse(O.map(line(index), Str.trim), () => "")
      if (inFence ? isFenceClose(trimmed) : isFenceLine(trimmed)) inFence = !inFence
      if (!inFence && (isHeadingLine(line(index)) || (Str.isEmpty(trimmed) && isHeadingLine(line(index + 1))))) break
      if (!inFence && !Str.isEmpty(trimmed) && isMarkdownHeading(trimmed)) {
        problems = A.append(
          problems,
          problem(index)("invalid-heading")("Markdown headings are not allowed in JSDoc descriptions")
        )
      }
      index += 1
    }
    const body = between(lines)([start, index])
    if (Str.isEmpty(Str.trim(joinBody(body)))) {
      problems = A.append(problems, problem(headingIndex)("empty-section")(`${heading} must have a non-empty body`))
    }
    return { value: O.liftPredicate(joinBody(body), Str.isNonEmpty), next: index, problems }
  }

// The fence's info string, split into its language (the first word) and the whole, both absent on a bare fence.
const fenceInfo = (line: string): { readonly language: string | null; readonly info: string | null } => {
  const info = Str.trim(Str.slice(3)(Str.trim(line)))
  if (Str.isEmpty(info)) return { language: null, info: null }
  return { language: O.getOrElse(A.head(Str.split(info, /\s+/)), () => info), info }
}

// An example from its title to its fence's close: Effect's `parseExample`, with the title written `**Example** (Title)`.
const exampleAt =
  (lines: ReadonlyArray<string>) =>
  (headingIndex: number): Step<DocExample.Encoded> & { readonly fence: O.Option<number> } => {
    const line = lineAt(lines)
    const heading = O.getOrElse(O.map(line(headingIndex), Str.trim), () => "")
    const title = O.flatMap(O.fromNullishOr(exampleHeading.exec(heading)), (match) =>
      O.liftPredicate(Str.trim(match[1] ?? ""), Str.isNonEmpty)
    )
    let problems = A.empty<LineProblem>()
    if (O.isNone(title)) {
      problems = A.append(
        problems,
        insideHeading.test(heading)
          ? problem(headingIndex)("example-heading-spelling")(
              "Example headings are written **Example** (Title), not **Example (Title)**"
            )
          : problem(headingIndex)("malformed-example")("Examples must be titled **Example** (Title)")
      )
    }
    if (!blankAt(lines)(headingIndex + 1)) {
      problems = A.append(
        problems,
        problem(headingIndex)("invalid-spacing")("Example headings must be followed by exactly one blank line")
      )
    }
    const bodyStart = blankAt(lines)(headingIndex + 1) ? headingIndex + 2 : headingIndex + 1
    let index = bodyStart
    let fence = O.none<number>()
    while (index < lines.length) {
      const trimmed = O.getOrElse(O.map(line(index), Str.trim), () => "")
      if (isFenceLine(trimmed)) {
        fence = O.some(index)
        break
      }
      if (isHeadingLine(line(index)) || (Str.isEmpty(trimmed) && isHeadingLine(line(index + 1)))) break
      if (Str.startsWith("@")(trimmed)) break
      index += 1
    }
    if (O.isNone(fence)) {
      return {
        value: O.none(),
        next: index,
        fence,
        problems: A.append(
          problems,
          problem(headingIndex)("malformed-example")("Examples must include a non-empty code fence")
        )
      }
    }
    const fenceIndex = fence.value
    const bodyLines = between(lines)([bodyStart, fenceIndex])
    const prose = joinBody(bodyLines)
    if (Str.isNonEmpty(prose) && !O.exists(A.last(bodyLines), isBlank)) {
      problems = A.append(
        problems,
        problem(headingIndex)("invalid-spacing")("Example prose must be separated from code by exactly one blank line")
      )
    }
    const opened = fenceInfo(O.getOrElse(line(fenceIndex), () => "```"))
    if (opened.info !== "ts" && opened.info !== "ts check") {
      problems = A.append(problems, problem(fenceIndex)("example-language")("Examples must use a ts or ts check fence"))
    }
    const codeStart = fenceIndex + 1
    index = codeStart
    while (index < lines.length && !O.exists(line(index), isFenceClose)) index += 1
    const code = joinBody(between(lines)([codeStart, index]))
    if (index >= lines.length) {
      problems = A.append(problems, problem(fenceIndex)("malformed-example")("Examples must close the code fence"))
    }
    if (Str.isEmpty(Str.trim(code))) {
      problems = A.append(problems, problem(fenceIndex)("malformed-example")("Examples must include non-empty code"))
    }
    index += 1
    if (
      index < lines.length &&
      !O.exists(line(index), (written) => Str.isEmpty(Str.trim(written)) || Str.startsWith("@")(Str.trim(written)))
    ) {
      problems = A.append(
        problems,
        problem(headingIndex)("invalid-spacing")(
          "Examples must be separated from following content by exactly one blank line"
        )
      )
    }
    const value = O.flatMap(title, (written) =>
      Str.isEmpty(Str.trim(code))
        ? O.none<DocExample.Encoded>()
        : O.some({ title: written, body: nonEmpty(prose), language: opened.language, info: opened.info, code })
    )
    return { value, next: index, fence, problems }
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
  const problems = A.empty<LineProblem>()
  if (lead === null) problems.push(problem(0)("missing-description")("JSDoc must include a short description"))
  if (blank(next) && next + 1 < lines.length && !startsDescriptionPart(line(next + 1))) {
    problems.push(problem(next)("multiple-description-paragraphs")("JSDoc short description must be one paragraph"))
  }
  return { lead, next, problems }
}

/** A heading beside the lead or after several blank lines still starts its own section. */
const separatorAt = (lines: ReadonlyArray<string>) => (start: number) => {
  const blank = blankAt(lines)
  let next = start
  while (blank(next)) next += 1
  const gap = next - start
  const tight = gap === 0 && start > 0 && isHeadingLine(lineAt(lines)(start))
  const problems =
    gap > 1 || tight
      ? [problem(start)("invalid-spacing")("JSDoc sections must be separated by exactly one blank line")]
      : []
  return { next, problems }
}

const unrecognizedHeading = ({ heading, index }: { readonly heading: string; readonly index: number }) => {
  if (isNearMissHeading(heading)) return problem(index)("invalid-heading")(`Invalid JSDoc section heading: ${heading}`)
  if (isBoldOnlyLine(heading)) return problem(index)("unknown-heading")(`Unknown JSDoc section heading: ${heading}`)
  if (isMarkdownHeading(heading))
    return problem(index)("invalid-heading")("Markdown headings are not allowed in JSDoc descriptions")
  return problem(index)("invalid-description")("JSDoc description content must appear under a standard section heading")
}

const skipPassage = (lines: ReadonlyArray<string>) => (index: number) => {
  const heading = Str.trim(lines[index] ?? "")
  let next = index + 1
  if (isFenceLine(heading)) {
    while (next < lines.length && !O.exists(lineAt(lines)(next), isFenceClose)) next += 1
    return { next: next + 1, problems: [] }
  }
  while (next < lines.length && !blankAt(lines)(next)) next += 1
  return { next, problems: [unrecognizedHeading({ heading, index })] }
}

interface ReadSections {
  readonly sections: Sections
  readonly order: number
  readonly whenToUseIndex: number
}

const readSection =
  (lines: ReadonlyArray<string>) =>
  (input: {
    readonly prior: ReadSections
    readonly index: number
    readonly heading: string
    readonly afterExample: boolean
  }) => {
    const { prior, index, heading, afterExample } = input
    const problems = A.empty<LineProblem>()
    if (afterExample) problems.push(problem(index)("section-after-example")(`${heading} must appear before examples`))
    const order = O.getOrElse(
      A.findFirstIndex(standardHeadings, (candidate) => candidate === heading),
      () => prior.order
    )
    if (order <= prior.order)
      problems.push(problem(index)("section-out-of-order")(`${heading} is out of order or duplicated`))
    const step = sectionAt(lines)(index)
    problems.push(...step.problems)
    const key = sectionKey(heading)
    let { sections, whenToUseIndex } = prior
    if (sections[key] !== null) {
      problems.push(problem(index)("duplicate-section")(`${heading} may appear at most once`))
    } else {
      sections = { ...sections, [key]: O.match(step.value, { onNone: () => null, onSome: (text) => text }) }
      if (key === "whenToUse") whenToUseIndex = index
    }
    return { next: step.next, problems, result: { sections, whenToUseIndex, order: Math.max(order, prior.order) } }
  }

const readExample =
  (lines: ReadonlyArray<string>) =>
  ({ index, earlier }: { readonly index: number; readonly earlier: ReadonlyArray<DocExample.Encoded> }) => {
    const step = exampleAt(lines)(index)
    if (O.isNone(step.value)) return step
    const { title } = step.value.value
    const key = Str.toLowerCase(title)
    if (!A.some(earlier, (example) => Str.toLowerCase(example.title) === key)) return step
    return {
      ...step,
      problems: A.append(step.problems, problem(index)("duplicate-example")(`Duplicate example title: ${title}`))
    }
  }

const whenToUseProblems = ({ sections, whenToUseIndex }: ReadSections): ReadonlyArray<LineProblem> => {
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
  const problems = [...lead.problems]
  let sections: ReadSections = {
    sections: { whenToUse: null, details: null, gotchas: null },
    order: -1,
    whenToUseIndex: 0
  }
  const examples = A.empty<DocExample.Encoded>()
  const exampleFences = A.empty<number>()
  let examplesStarted = false
  let next = lead.next
  while (next < lines.length) {
    const gap = separatorAt(lines)(next)
    problems.push(...gap.problems)
    const index = gap.next
    if (index >= lines.length) break
    const heading = Str.trim(lines[index] ?? "")
    if (isExampleLine(heading)) {
      examplesStarted = true
      const step = readExample(lines)({ index, earlier: examples })
      problems.push(...step.problems)
      examples.push(...O.toArray(step.value))
      exampleFences.push(...O.toArray(step.fence))
      next = Math.max(index + 1, step.next)
    } else if (isStandardHeading(heading)) {
      const step = readSection(lines)({ index, heading, prior: sections, afterExample: examplesStarted })
      problems.push(...step.problems)
      sections = step.result
      next = Math.max(index + 1, step.next)
    } else {
      const step = skipPassage(lines)(index)
      problems.push(...step.problems)
      next = step.next
    }
  }
  return {
    description: { lead: lead.lead, ...sections.sections },
    examples,
    exampleFences,
    problems: [...problems, ...whenToUseProblems(sections)]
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
  let open = O.none<Fence>()
  let fences = A.empty<Fence>()
  A.forEach(lines, (line, index) => {
    if (O.isSome(open)) {
      if (!closesMarkdownFence(open.value.marker)(line.text)) return
      fences = A.append(fences, { ...open.value, range: [open.value.range[0], line.range[1]] })
      open = O.none()
    } else {
      open = O.map(fenceMarker(line.text), (marker) => ({ line: index, range: [line.range[0], end], marker }))
    }
  })
  return O.isSome(open) ? A.append(fences, open.value) : fences
}

const blockTags = ({
  raw,
  lines,
  code,
  doc,
  preserveMarkdown
}: {
  readonly raw: string
  readonly lines: ReadonlyArray<BlockLine>
  readonly code: ReadonlyArray<BlockProblem["range"]>
  readonly doc?: ts.JSDoc
  readonly preserveMarkdown?: boolean
}): ReadonlyArray<BlockTag> =>
  O.match(
    O.orElse(O.fromNullishOr(doc), () => parseDoc(raw)),
    {
      onNone: () => A.empty<BlockTag>(),
      onSome: (doc) => tagsOf({ raw, lines, code, doc, ...(preserveMarkdown === true ? { preserveMarkdown } : {}) })
    }
  )

const removeTagRange =
  (raw: string) =>
  (tag: BlockTag): BlockProblem["range"] => {
    const [start] = tag.range
    const end = tag.valueEnd
    const prefix = /[^\r\n]*$/.exec(Str.slice(0, start)(raw))?.[0] ?? ""
    const rest = Str.slice(end)(raw)
    const restOfLine = /^[^\r\n]*/.exec(rest)?.[0] ?? ""
    if (/^[ \t]*\*?[ \t]*$/.test(prefix)) {
      const newline = /^[ \t]*(?:\r\n|\r|\n)/.exec(rest)
      if (newline !== null) return [start - prefix.length, end + newline[0].length]
      if (/^[ \t]*\*\/$/.test(restOfLine)) return [start - prefix.length, end]
    }
    if (Str.isNonEmpty(Str.trim(Str.replace(/\*\/$/, "")(restOfLine)))) {
      const gap = /^[ \t]*/.exec(restOfLine)?.[0].length ?? 0
      return [start, end + gap]
    }
    const gap = /[ \t]*$/.exec(prefix)?.[0].length ?? 0
    return [start - gap, end]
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
    let text = raw
    for (const tag of A.reverse(tags)) {
      const replaced = role !== null && tag === first
      if (replaced && tag.value === role) continue
      const [start, end] = replaced ? [tag.range[0], tag.valueEnd] : removeTagRange(text)(tag)
      let replacement = replaced ? `@category ${role}` : ""
      // A continuation on the closing line leaves that line's close on its own line.
      if (replaced && /^[ \t]*\*\/$/.test(Str.slice(end)(text))) {
        replacement += /(\r\n|\r|\n)[^\r\n]*$/.exec(Str.slice(start, end)(text))?.[1] ?? ""
      }
      text = Str.slice(0, start)(text) + replacement + Str.slice(end)(text)
    }
    return O.some(text)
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
  const ranges = A.empty<BlockProblem["range"]>()
  for (let step = walk.next(); step !== null; step = walk.next()) {
    const { entering, node } = step
    if (!entering || node.type !== "code_block") continue
    const [[first], [last]] = node.sourcepos
    const start = lines[first - 1]?.range[0]
    const end = lines[last - 1]?.range[1]
    if (start !== undefined && end !== undefined) ranges.push([start, end])
  }
  return ranges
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
  let text = ""
  let cursor = 0
  for (const [start, end] of ranges) {
    if (start < 3 || end < start || end > raw.length - 2 || A.some(code, ([from, to]) => start < to && from < end))
      return Result.fail("A refused tag removal would touch a JSDoc delimiter or fence")
    if (start < cursor && !isBlank(Str.slice(start, cursor)(raw))) return Result.fail("Refused tag removals overlap")
    text += Str.slice(cursor, Math.max(start, cursor))(raw)
    // Keep the closing delimiter on its own line when the final tag spanned into that line.
    if (!/[\r\n]/.test(raw[end - 1] ?? "") && /^[ \t]*\*\/$/.test(Str.slice(end)(raw)))
      text += /(\r\n|\r|\n)[^\r\n]*$/.exec(Str.slice(start, end)(raw))?.[1] ?? ""
    cursor = Math.max(end, cursor)
  }
  text += Str.slice(cursor)(raw)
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
    range: O.getOrElse(
      O.map(A.get(lines, line), (written) => written.range),
      (): BlockProblem["range"] => [0, rawLength]
    )
  })

/**
 * A raw doc block, `/**` to its close, read into its lead, sections, titled examples, tags and `@see` texts, with what
 * in it breaks the layout.
 *
 * @category converting
 */
export const readBlock = (raw: string): BlockReading => readScopedBlock({ raw, moduleHeader: false })

/** Reads a block with the module header's tag allowance. */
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
  const content = O.match(A.head(tags), {
    onNone: () => lines,
    onSome: (tag) => {
      const before = A.take(lines, tag.line)
      const prefix = O.map(A.get(written, tag.line), (line) =>
        Str.trimEnd(Str.slice(0, tag.range[0] - line.range[0])(line.text))
      )
      return O.match(O.filter(prefix, Str.isNonEmpty), {
        onNone: () => before,
        onSome: (prose) => A.append(before, prose)
      })
    }
  })
  let problems = A.empty<LineProblem>()
  const firstTag = O.getOrElse(
    O.map(A.head(tags), (tag) => tag.line),
    () => lines.length
  )
  if (A.isReadonlyArrayNonEmpty(tags) && A.isReadonlyArrayNonEmpty(content)) {
    const endsBlank = O.exists(A.last(content), isBlank)
    const twoBlank = endsBlank && (content.length < 2 || O.exists(A.get(content, content.length - 2), isBlank))
    if (!endsBlank || twoBlank) {
      problems = A.append(
        problems,
        problem(firstTag)("invalid-spacing")(
          "JSDoc tags must be separated from description content by exactly one blank line"
        )
      )
    }
  }
  if (O.exists(A.head(content), isBlank)) {
    problems = A.append(problems, problem(0)("leading-blank")("JSDoc must not start with a blank line"))
  }
  const withoutTagBlank =
    A.isReadonlyArrayNonEmpty(tags) && O.exists(A.last(content), isBlank) ? A.dropRight(content, 1) : content
  if (O.exists(A.last(withoutTagBlank), isBlank)) {
    problems = A.append(
      problems,
      problem(withoutTagBlank.length - 1)("trailing-blank")("JSDoc description must not end with a blank line")
    )
  }
  const read = descriptionOf(withoutTagBlank)
  const sectionAfterTag = A.filterMap(A.drop(written, firstTag + 1), (line, index) =>
    isHeadingLine(O.some(line.text)) && !A.some(code, ([start, end]) => start <= line.range[0] && line.range[0] < end)
      ? Result.succeed(
          problem(firstTag + 1 + index)("section-after-tag")("JSDoc sections and examples must appear before tags")
        )
      : Result.failVoid
  )
  const looseFences = A.map(
    A.filter(fences, (fence) => !A.contains(read.exampleFences, fence.line)),
    (fence) => problem(fence.line)("loose-ts-fence")("Code examples must use **Example** (Title) sections")
  )
  const layout = A.map(
    [...sectionAfterTag, ...problems, ...read.problems, ...looseFences],
    problemsAt({ lines: written, rawLength: raw.length })
  )
  const categories = A.map(
    A.filter(tags, (tag) => tag.name === "category"),
    (tag) => tag.value
  )
  return {
    description: read.description,
    examples: read.examples,
    tags: {
      category: O.getOrNull(A.head(categories)),
      ...(categories.length > 1 ? { extraCategories: A.drop(categories, 1) } : {}),
      deprecated: O.getOrNull(firstValue(tags)("deprecated")),
      default: O.getOrNull(O.filter(firstValue(tags)("default"), Str.isNonEmpty))
    },
    see: A.filter(
      A.map(
        A.filter(tags, (tag) => tag.name === "see"),
        (tag) => tag.value
      ),
      Str.isNonEmpty
    ),
    problems: [
      ...A.dedupeWith(
        layout,
        (self, that) =>
          self.code === that.code &&
          self.message === that.message &&
          self.range[0] === that.range[0] &&
          self.range[1] === that.range[1]
      ),
      ...A.flatMap(tags, (tag): ReadonlyArray<BlockProblem> => {
        if (tag.name === "see") {
          return /^\{@link\s+[^}]+\}\s+for\s+\S/s.test(tag.value)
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
      })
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
  const tagsStart = O.getOrElse(
    O.map(A.head(tags), (tag) => tag.range[0]),
    () => raw.length - 2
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
            end: O.getOrElse(
              O.map(A.get(headings, index + 1), (next) => next.range[0]),
              () => tagsStart
            )
          })
        : O.none()
    )
  )
}
