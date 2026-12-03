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
import * as Str from "effect/String"

import type { DocExample, DocSections, DocTags } from "./DocModel.schema.ts"

/**
 * One finding of the block parser: a code, as Effect's checker names it, and its sentence.
 *
 * @category models
 */
export interface BlockProblem {
  readonly code: string
  readonly message: string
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
}

const standardHeadings = ["**When to use**", "**Details**", "**Gotchas**"] as const

const whenToUsePrefixes = ["Use to", "Use when", "Use as", "Use with"] as const

// A finding of a code, said in a sentence.
const problem =
  (code: string) =>
  (message: string): BlockProblem => ({ code, message })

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

/**
 * A block's lines without its `/**` and its close, each line's leading `*` and the one space after it taken off and its
 * trailing spaces dropped, and one blank line at either end left out: Effect's `parseLooseJSDocBlock`.
 *
 * @category converting
 */
export const blockLines = (raw: string): ReadonlyArray<string> => {
  const body = pipe(raw, Str.replace(/^\/\*\*[ \t]?/, ""), Str.replace(/\*\/$/, ""))
  const lines = A.map(Str.split(body, /\r\n|\r|\n/), (line) => Str.trimEnd(Str.replace(/^\s*\* ?/, "")(line)))
  const fromStart = O.exists(A.head(lines), isBlank) ? A.drop(lines, 1) : lines
  return O.exists(A.last(fromStart), isBlank) ? A.dropRight(fromStart, 1) : fromStart
}

interface TagState {
  readonly tags: ReadonlyArray<BlockTag>
  readonly open: boolean
  readonly inFence: boolean
}

// A tag line opens a tag; a line after it adds to it until a blank line; a fence closes it and its lines are no tag's.
const tagsOf = (lines: ReadonlyArray<string>): ReadonlyArray<BlockTag> =>
  A.reduce(
    lines,
    { tags: A.empty<BlockTag>(), open: false, inFence: false },
    (state: TagState, line, index): TagState => {
      const trimmed = Str.trim(line)
      if (Str.startsWith("```")(trimmed)) return { ...state, open: false, inFence: !state.inFence }
      if (state.inFence) return state
      const match = /^@([A-Za-z][\w-]*)(?:\s+(.*))?$/.exec(trimmed)
      if (match !== null) {
        const value = match[2] ?? ""
        return {
          ...state,
          open: true,
          tags: A.append(state.tags, {
            name: match[1] ?? "",
            value: Str.trim(value),
            line: index
          })
        }
      }
      if (state.open && !Str.isEmpty(trimmed)) {
        return {
          ...state,
          tags: O.match(A.last(state.tags), {
            onNone: () => state.tags,
            onSome: (last) =>
              A.append(A.dropRight(state.tags, 1), {
                ...last,
                value: Str.isEmpty(last.value) ? trimmed : `${last.value}\n${trimmed}`
              })
          })
        }
      }
      return Str.isEmpty(trimmed) ? { ...state, open: false } : state
    }
  ).tags

interface Step<A> {
  readonly value: O.Option<A>
  readonly next: number
  readonly problems: ReadonlyArray<BlockProblem>
}

// A section from its heading to the blank line before the next heading: Effect's `parseSection`.
const sectionAt =
  (lines: ReadonlyArray<string>) =>
  (headingIndex: number): Step<string> => {
    const line = lineAt(lines)
    const heading = O.getOrElse(O.map(line(headingIndex), Str.trim), () => "")
    let problems = A.empty<BlockProblem>()
    if (!blankAt(lines)(headingIndex + 1)) {
      problems = A.append(problems, problem("invalid-spacing")(`${heading} must be followed by exactly one blank line`))
    }
    const start = blankAt(lines)(headingIndex + 1) ? headingIndex + 2 : headingIndex + 1
    let index = start
    let inFence = false
    while (index < lines.length) {
      const trimmed = O.getOrElse(O.map(line(index), Str.trim), () => "")
      if (Str.startsWith("```")(trimmed)) inFence = !inFence
      if (!inFence && (isHeadingLine(line(index)) || (Str.isEmpty(trimmed) && isHeadingLine(line(index + 1))))) break
      if (!inFence && !Str.isEmpty(trimmed) && isMarkdownHeading(trimmed)) {
        problems = A.append(
          problems,
          problem("invalid-heading")("Markdown headings are not allowed in JSDoc descriptions")
        )
      }
      index += 1
    }
    const body = between(lines)([start, index])
    if (Str.isEmpty(Str.trim(joinBody(body)))) {
      problems = A.append(problems, problem("empty-section")(`${heading} must have a non-empty body`))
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
  (headingIndex: number): Step<DocExample.Encoded> => {
    const line = lineAt(lines)
    const heading = O.getOrElse(O.map(line(headingIndex), Str.trim), () => "")
    const title = O.flatMap(O.fromNullishOr(exampleHeading.exec(heading)), (match) =>
      O.liftPredicate(Str.trim(match[1] ?? ""), Str.isNonEmpty)
    )
    let problems = A.empty<BlockProblem>()
    if (O.isNone(title)) {
      problems = A.append(
        problems,
        insideHeading.test(heading)
          ? problem("example-heading-spelling")(
              "Example headings are written **Example** (Title), not **Example (Title)**"
            )
          : problem("malformed-example")("Examples must be titled **Example** (Title)")
      )
    }
    if (!blankAt(lines)(headingIndex + 1)) {
      problems = A.append(
        problems,
        problem("invalid-spacing")("Example headings must be followed by exactly one blank line")
      )
    }
    const bodyStart = headingIndex + 2
    let index = bodyStart
    let fence = O.none<number>()
    while (index < lines.length) {
      const trimmed = O.getOrElse(O.map(line(index), Str.trim), () => "")
      if (Str.startsWith("```")(trimmed)) {
        fence = O.some(index)
        break
      }
      if (Str.isEmpty(trimmed) && isHeadingLine(line(index + 1))) break
      if (Str.startsWith("@")(trimmed)) break
      index += 1
    }
    if (O.isNone(fence)) {
      return {
        value: O.none(),
        next: index,
        problems: A.append(problems, problem("malformed-example")("Examples must include a non-empty code fence"))
      }
    }
    const fenceIndex = fence.value
    const bodyLines = between(lines)([bodyStart, fenceIndex])
    const prose = joinBody(bodyLines)
    if (Str.isNonEmpty(prose) && !O.exists(A.last(bodyLines), isBlank)) {
      problems = A.append(
        problems,
        problem("invalid-spacing")("Example prose must be separated from code by exactly one blank line")
      )
    }
    const opened = fenceInfo(O.getOrElse(line(fenceIndex), () => "```"))
    if (opened.info !== "ts" && opened.info !== "ts check") {
      problems = A.append(problems, problem("example-language")("Examples must use a ts or ts check fence"))
    }
    const codeStart = fenceIndex + 1
    index = codeStart
    while (index < lines.length && !O.exists(line(index), (written) => Str.trim(written) === "```")) index += 1
    const code = joinBody(between(lines)([codeStart, index]))
    if (index >= lines.length) {
      problems = A.append(problems, problem("malformed-example")("Examples must close the code fence"))
    }
    if (Str.isEmpty(Str.trim(code))) {
      problems = A.append(problems, problem("malformed-example")("Examples must include non-empty code"))
    }
    index += 1
    if (
      index < lines.length &&
      !O.exists(line(index), (written) => Str.isEmpty(Str.trim(written)) || Str.startsWith("@")(Str.trim(written)))
    ) {
      problems = A.append(
        problems,
        problem("invalid-spacing")("Examples must be separated from following content by exactly one blank line")
      )
    }
    const value = O.flatMap(title, (written) =>
      Str.isEmpty(Str.trim(code))
        ? O.none<DocExample.Encoded>()
        : O.some({ title: written, body: nonEmpty(prose), language: opened.language, info: opened.info, code })
    )
    return { value, next: index, problems }
  }

interface Sections {
  readonly whenToUse: string | null
  readonly details: string | null
  readonly gotchas: string | null
}

const sectionKey = (heading: string): keyof Sections =>
  heading === "**When to use**" ? "whenToUse" : heading === "**Details**" ? "details" : "gotchas"

// The lead, the sections and the examples of the lines before the first tag: Effect's `parseDescriptionContent`.
const descriptionOf = (
  lines: ReadonlyArray<string>
): {
  readonly description: DocSections.Encoded
  readonly examples: ReadonlyArray<DocExample.Encoded>
  readonly problems: ReadonlyArray<BlockProblem>
} => {
  const line = lineAt(lines)
  let problems = A.empty<BlockProblem>()
  let index = 0
  while (index < lines.length && !blankAt(lines)(index) && !isHeadingLine(line(index))) {
    if (O.exists(line(index), isMarkdownHeading)) {
      problems = A.append(
        problems,
        problem("invalid-heading")("Markdown headings are not allowed in JSDoc descriptions")
      )
    }
    index += 1
  }
  const lead = joinBody(A.take(lines, index))
  if (Str.isEmpty(Str.trim(lead))) {
    problems = A.append(problems, problem("missing-description")("JSDoc must include a short description"))
  }
  if (blankAt(lines)(index) && index + 1 < lines.length && !isHeadingLine(line(index + 1))) {
    problems = A.append(
      problems,
      problem("multiple-description-paragraphs")("JSDoc short description must be one paragraph")
    )
  }
  let sections: Sections = { whenToUse: null, details: null, gotchas: null }
  let examples = A.empty<DocExample.Encoded>()
  let order = -1
  let examplesStarted = false
  while (index < lines.length) {
    if (blankAt(lines)(index)) {
      if (blankAt(lines)(index + 1)) {
        problems = A.append(
          problems,
          problem("invalid-spacing")("JSDoc sections must be separated by exactly one blank line")
        )
        while (blankAt(lines)(index + 1)) index += 1
      }
      index += 1
      if (index >= lines.length) break
    } else if (!isHeadingLine(line(index))) {
      // A paragraph under no heading: named, then passed over to the next blank line.
      problems = A.append(
        problems,
        problem("invalid-description")("JSDoc description content must appear under a standard section heading")
      )
      while (index < lines.length && !blankAt(lines)(index)) index += 1
      continue
    } else if (index > 0) {
      // A heading straight after the lead, with no blank line between them: named, and its section still read.
      problems = A.append(
        problems,
        problem("invalid-spacing")("JSDoc sections must be separated by exactly one blank line")
      )
    }
    const trimmed = O.getOrElse(O.map(line(index), Str.trim), () => "")
    if (isExampleLine(trimmed)) {
      examplesStarted = true
      const step = exampleAt(lines)(index)
      problems = A.appendAll(problems, step.problems)
      if (O.isSome(step.value)) {
        const key = Str.toLowerCase(step.value.value.title)
        if (A.some(examples, (example) => Str.toLowerCase(example.title) === key)) {
          problems = A.append(
            problems,
            problem("duplicate-example")(`Duplicate example title: ${step.value.value.title}`)
          )
        }
        examples = A.append(examples, step.value.value)
      }
      index = Math.max(step.next, index + 1)
      continue
    }
    if (isStandardHeading(trimmed)) {
      if (examplesStarted) {
        problems = A.append(problems, problem("section-after-example")(`${trimmed} must appear before examples`))
      }
      const at = A.findFirstIndex(standardHeadings, (heading) => heading === trimmed)
      const headingOrder = O.getOrElse(at, () => order)
      if (headingOrder <= order) {
        problems = A.append(problems, problem("section-out-of-order")(`${trimmed} is out of order or duplicated`))
      }
      order = Math.max(order, headingOrder)
      const key = sectionKey(trimmed)
      const step = sectionAt(lines)(index)
      problems = A.appendAll(problems, step.problems)
      if (sections[key] !== null) {
        problems = A.append(problems, problem("duplicate-section")(`${trimmed} may appear at most once`))
      } else {
        sections = { ...sections, [key]: O.getOrNull(step.value) }
      }
      index = Math.max(step.next, index + 1)
      continue
    }
    if (isNearMissHeading(trimmed)) {
      problems = A.append(problems, problem("invalid-heading")(`Invalid JSDoc section heading: ${trimmed}`))
    } else if (isBoldOnlyLine(trimmed)) {
      problems = A.append(problems, problem("unknown-heading")(`Unknown JSDoc section heading: ${trimmed}`))
    } else if (isMarkdownHeading(trimmed)) {
      problems = A.append(
        problems,
        problem("invalid-heading")("Markdown headings are not allowed in JSDoc descriptions")
      )
    } else if (isFenceLine(trimmed)) {
      problems = A.append(problems, problem("loose-ts-fence")("Code examples must use **Example** (Title) sections"))
      index += 1
      while (index < lines.length && !O.exists(line(index), isFenceLine)) index += 1
      index += 1
      continue
    } else {
      problems = A.append(
        problems,
        problem("invalid-description")("JSDoc description content must appear under a standard section heading")
      )
    }
    while (index < lines.length && !blankAt(lines)(index)) index += 1
  }
  const whenToUse = sections.whenToUse
  if (
    whenToUse !== null &&
    !A.some(whenToUsePrefixes, (prefix) => {
      const written = Str.trimStart(whenToUse)
      return written === prefix || Str.startsWith(`${prefix} `)(written)
    })
  ) {
    problems = A.append(
      problems,
      problem("when-to-use-format")(
        `**When to use** must start with one of: ${A.join(
          A.map(whenToUsePrefixes, (prefix) => `\`${prefix}\``),
          ", "
        )}`
      )
    )
  }
  return {
    description: { lead: nonEmpty(lead), ...sections },
    examples,
    problems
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

// Each problem once, in the order first met: Effect's `uniqueDiagnostics`.
const uniqueProblems = (problems: ReadonlyArray<BlockProblem>): ReadonlyArray<BlockProblem> =>
  A.dedupeWith(problems, (self, that) => self.code === that.code && self.message === that.message)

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
  moduleHeader
}: {
  readonly raw: string
  readonly moduleHeader: boolean
}): BlockReading => {
  const lines = blockLines(raw)
  const tags = tagsOf(lines)
  const firstTag = O.getOrElse(
    O.map(A.head(tags), (tag) => tag.line),
    () => lines.length
  )
  const content = A.take(lines, firstTag)
  let problems = A.empty<BlockProblem>()
  if (A.isReadonlyArrayEmpty(lines)) {
    problems = A.append(problems, problem("missing-description")("JSDoc must include a short description"))
  }
  if (A.isReadonlyArrayNonEmpty(tags) && A.isReadonlyArrayNonEmpty(content)) {
    const endsBlank = O.exists(A.last(content), isBlank)
    const twoBlank = endsBlank && (content.length < 2 || O.exists(A.get(content, content.length - 2), isBlank))
    if (!endsBlank || twoBlank) {
      problems = A.append(
        problems,
        problem("invalid-spacing")("JSDoc tags must be separated from description content by exactly one blank line")
      )
    }
  }
  if (O.exists(A.head(content), isBlank)) {
    problems = A.append(problems, problem("leading-blank")("JSDoc must not start with a blank line"))
  }
  const withoutTagBlank =
    A.isReadonlyArrayNonEmpty(tags) && O.exists(A.last(content), isBlank) ? A.dropRight(content, 1) : content
  if (O.exists(A.last(withoutTagBlank), isBlank)) {
    problems = A.append(problems, problem("trailing-blank")("JSDoc description must not end with a blank line"))
  }
  const read = descriptionOf(withoutTagBlank)
  const category = firstValue(tags)("category")
  return {
    description: read.description,
    examples: read.examples,
    tags: {
      category: O.getOrNull(O.filter(category, Str.isNonEmpty)),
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
      ...(A.some(A.drop(lines, firstTag), (line) => isHeadingLine(O.some(line)))
        ? [problem("section-after-tag")("JSDoc sections and examples must appear before tags")]
        : []),
      ...(A.filter(lines, isFenceLine).length > 2 * read.examples.length &&
      !A.some(
        read.problems,
        (found) =>
          found.code === "loose-ts-fence" ||
          found.code === "malformed-example" ||
          found.code === "example-heading-spelling"
      )
        ? [problem("loose-fence")("Code examples must use **Example** (Title) sections")]
        : []),
      ...uniqueProblems(A.appendAll(problems, read.problems)),
      ...A.flatMap(tags, (tag): ReadonlyArray<BlockProblem> => {
        if (tag.name === "see") {
          return /^\{@link\s+[^}]+\}\s+for\s+\S/s.test(tag.value)
            ? []
            : [problem("see-purpose")("@see must be written as {@link X} for <purpose>")]
        }
        if (
          A.contains(["category", "deprecated", "default"], tag.name) ||
          (moduleHeader && tag.name === "packageDocumentation")
        )
          return []
        return [
          problem(`forbidden-tag:@${tag.name}`)(
            tag.name === "example"
              ? "@example is not allowed; use a canonical **Example** (Title) section"
              : `@${tag.name} is not allowed in declaration JSDoc`
          )
        ]
      })
    ]
  }
}

/**
 * The stretches of a raw doc block, as offsets into it, that a fence holds: a link written there is code, not a link
 * of the block's prose.
 *
 * @category getters
 */
export const fenceStretches = (raw: string): ReadonlyArray<readonly [number, number]> => {
  const lines = Str.split(raw, "\n")
  let offset = 0
  let open = O.none<number>()
  let stretches = A.empty<readonly [number, number]>()
  for (const line of lines) {
    const end = offset + line.length
    if (isFenceLine(Str.replace(/^\s*\*? ?/, "")(line))) {
      if (O.isSome(open)) {
        stretches = A.append(stretches, [open.value, end] as const)
        open = O.none()
      } else {
        open = O.some(offset)
      }
    }
    offset = end + 1
  }
  return O.match(open, {
    onNone: () => stretches,
    onSome: (start) => A.append(stretches, [start, raw.length] as const)
  })
}
