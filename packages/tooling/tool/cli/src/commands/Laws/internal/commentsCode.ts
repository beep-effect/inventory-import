/**
 * What the comment laws read in one file: each line of each comment the parser gave, with where it starts, whether
 * it is a line comment, a block or a doc block, and whether it is code (a fenced block, an `@example`, a `///`
 * directive), which no comment law reads as words. From those lines, the places each law refuses.
 *
 * **Details**
 *
 * - Provenance: a date, a person's name, a goal's path or name, a plan step and a pull request number. A date, a
 *   step, a number and a goal's bare name inside backticks are data or a command's name, not where a rule came from,
 *   and are passed; a decision's file name (`<date>-<slug>.md`) is not, in backticks or out. A line that opens
 *   `Step <n>:` is a step of what the code does and is passed; a step that opens a line in another form is a plan's.
 * - Paths: a repository path, a token with a slash that ends in a file's extension or starts at one of the
 *   repository's top folders; a web address, a package's name (`@scope/name`) and a module's path (`effect/Array`)
 *   are no path.
 * - The hazard form: `// hazard:` inside a function's body, and nowhere else; another spelling of the mark (`Hazard:`,
 *   `Warning:`, `Gotcha:`, a block comment), or the mark outside a body or in a doc block, where it is **Gotchas**.
 * - The decision pointer: a comment line that is `decision: <slug>` and nothing else.
 *
 * A line comment is read by its own words. What a law cannot tell from words (a step of an algorithm that reads
 * `Step 2`, a name that is not a person's) it decides by the patterns here, and the false positives a reading found
 * are passed by name.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { memoize, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { RewriteDraft, SpanEdit } from "../../Fix/Fix.schema.ts"
import { nodesOf } from "./shapesCode.ts"
import type { Node } from "./tryCode.ts"
import { isNode, nodes } from "./tryCode.ts"

/**
 * One line of a comment: its words, the offset of their first character in the file, and what kind of line it is.
 *
 * @category models
 */
export interface CommentLine {
  /** The line's words, its comment marks (`//`, a leading `*`) left out. */
  readonly text: string
  /** The offset in the file of the first character of `text`. */
  readonly at: number
  /** The offset in the file where the whole comment starts. */
  readonly comment: number
  /** Whether the comment is a `//` line. */
  readonly line: boolean
  /** Whether the comment is a doc block, `/** … *\/`. */
  readonly doc: boolean
  /** Whether the line is code: in a fenced block, under `@example`, or a `///` directive. */
  readonly code: boolean
}

/** A comment as the parser gives it: its kind, its words between the marks, and where it starts. */
interface Parsed {
  readonly block: boolean
  readonly value: string
  readonly start: number
}

const parsedComment = (comment: unknown): O.Option<Parsed> =>
  P.isObject(comment) && P.isString(comment["value"]) && P.isNumber(comment["start"]) && P.isString(comment["type"])
    ? O.some({ block: comment["type"] === "Block", value: comment["value"], start: comment["start"] })
    : O.none()

/** The marks a line of a block opens with: blanks and one run of stars, and the blank after them. */
const blockMarks = /^\s*\*+\s?|^\s+/

/** The lines of one comment, each with its offset, in order. */
const linesOfComment = (comment: Parsed): ReadonlyArray<CommentLine> => {
  const doc = comment.block && Str.startsWith("*")(comment.value)
  if (!comment.block) {
    // `/// <reference …/>` is a directive to the compiler, not a comment.
    const directive = /^\/\s*</.test(comment.value)
    return A.of({
      text: comment.value,
      at: comment.start + 2,
      comment: comment.start,
      line: true,
      doc: false,
      code: directive
    })
  }
  const raw = Str.split("\n")(comment.value)
  const starts = A.scan(raw, comment.start + 2, (at, line) => at + Str.length(line) + 1)
  const stripped = A.map(raw, (line, index) => {
    const marks = O.match(Str.match(blockMarks)(line), { onNone: () => 0, onSome: (found) => Str.length(found[0]) })
    return {
      text: Str.slice(marks)(line),
      at: O.getOrElse(A.get(starts, index), () => comment.start) + marks
    }
  })
  // A fence opens and closes code; `@example` opens it to the next tag.
  const [, lines] = A.mapAccum(stripped, { fenced: false, example: false }, (state, { text, at }) => {
    const fence = Str.startsWith("```")(Str.trimStart(text))
    const tag = Str.startsWith("@")(Str.trimStart(text))
    const example = tag ? Str.startsWith("@example")(Str.trimStart(text)) : state.example
    const fenced = fence ? !state.fenced : state.fenced
    const code = fence || state.fenced || example
    return [
      { fenced, example },
      { text, at, comment: comment.start, line: false, doc, code }
    ]
  })
  return lines
}

/**
 * Every line of every comment the parser gave, in order.
 *
 * **Example** (Locating text after the line comment marker)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { commentLines } from "./commentsCode.ts"
 *
 * const lines = commentLines([{ type: "Line", value: " a", start: 0, end: 4 }])
 * A.map(lines, (line) => [line.text, line.at]) // => [[" a", 2]]
 * ```
 *
 * @category getters
 */
export const commentLines = (comments: ReadonlyArray<unknown>): ReadonlyArray<CommentLine> =>
  A.flatMap(A.filterMap(comments, Filter.fromPredicateOption(parsedComment)), linesOfComment)

/**
 * The lines a law reads as words: every comment line that is not code.
 *
 * @category getters
 */
export const proseLines = (comments: ReadonlyArray<unknown>): ReadonlyArray<CommentLine> =>
  A.filter(commentLines(comments), (line) => !line.code)

/** A text with each match of `pattern` (global) blanked to spaces, so every offset stays where it was. */
const blanked =
  (pattern: RegExp) =>
  (text: string): string => {
    const spans = A.map(A.fromIterable(Str.matchAll(pattern)(text)), (found) => {
      const start = O.getOrElse(O.fromUndefinedOr(found.index), () => 0)
      return { start, end: start + Str.length(found[0]) }
    })
    return A.isReadonlyArrayEmpty(spans)
      ? text
      : A.join(
          A.map(Str.split("")(text), (character, index) =>
            A.some(spans, (span) => index >= span.start && index < span.end) ? " " : character
          ),
          ""
        )
  }

/** A web address, which names no file of the repository. */
const webAddress = /\b[a-z][a-z0-9+.-]*:\/\/\S+/gi

/** A span in backticks, on one line. */
const backticked = /`[^`]*`/g

/** The offsets, in `text`, of each match of `pattern` (global). */
const offsetsIn =
  (pattern: RegExp) =>
  (text: string): ReadonlyArray<number> =>
    A.map(A.fromIterable(Str.matchAll(pattern)(text)), (found) => O.getOrElse(O.fromUndefinedOr(found.index), () => 0))

/** A pointer to a decision: the whole line is `decision: <slug>`. */
const pointerLine = /^\s*decision:\s+([a-z0-9][a-z0-9-]*)\s*$/

/**
 * The slug a line points at, when the line is a decision pointer and nothing else.
 *
 * **Example** (The slug a line points at, when the line is a decision pointer and nothing else)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { pointedSlug } from "./commentsCode.ts"
 *
 * pointedSlug(" decision: a-choice") // => O.some("a-choice")
 * ```
 *
 * @category getters
 */
export const pointedSlug = (text: string): O.Option<string> =>
  O.flatMap(Str.match(pointerLine)(text), (found) => A.get(found, 1))

// Provenance.

/** A day written `YYYY-MM-DD`. */
const date = /\b20\d{2}-[01]\d-[0-3]\d\b/g

/**
 * The people whose names a comment does not carry.
 *
 * @category constants
 */
export const people: ReadonlyArray<string> = ["Benjamin"]

/** A goal's or an exploration's folder, named as a path. */
const packetPath = /(?<![\w./-])(?:goals|explorations)\/[a-z0-9][\w-]*/g

/** A step of a plan, by its number. */
const planStep = /\b[Ss]teps? \d+\b/g

/**
 * A step of what the code does, in the one form the law passes: the line opens with `Step <n>:` and says what it
 * does. A step a line opens with in another form (`Step 7 adds`, `step 6).`, a reference wrapped from the line before)
 * is a plan's.
 */
const procedureStep = /^\s*[Ss]tep \d+:/

/** A decision's file name, `<date>-<slug>.md`: where a rule came from, in backticks or not. */
const decisionFileName = /\b20\d{2}-[01]\d-[0-3]\d-[a-z0-9][a-z0-9-]*\.md\b/g

/**
 * A pull request or issue by its number: `#12`, `PR 12`, `pull request 12`, and another repository's, `effect#12`.
 */
const pullRequest = /\bPR\s?#?\d+\b|\bpull requests? #?\d+\b|(?<![\w&#/])#\d{2,5}\b|\b[\w.-]+\/?[\w.-]*#\d{2,6}\b/g

/** A person's name as a whole word. */
const personName = (name: string): RegExp => new RegExp(`\\b${name}\\b`, "g")

const escaped = (text: string): string => Str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")(text)

/**
 * A goal's bare name: a name of more than one word (`ui-grammar`) as it stands, a name of one word only beside the
 * word goal (`the forms goal`). Neither inside a path or a package's name.
 */
const goalName = (name: string): RegExp =>
  Str.includes("-")(name)
    ? new RegExp(`(?<![\\w./@#-])${escaped(name)}(?![\\w/-]|\\.\\w| laws?\\b)`, "g")
    : new RegExp(`(?<![\\w./@#-])${escaped(name)} goal\\b|\\bgoal ${escaped(name)}\\b`, "g")

/** Each goal with the pattern of its name, made once for a list of goals: a run reads every line against one list. */
const goalPatterns = memoize((goals: ReadonlyArray<string>) =>
  A.map(goals, (name) => ({ name, pattern: goalName(name) }))
)

/** The offset in a line of its first mark of provenance, if it has one. */
const provenanceIn =
  (goals: ReadonlyArray<string>) =>
  (text: string): O.Option<number> => {
    const plain = blanked(webAddress)(text)
    // A date, a step or a number, or a goal's name, in backticks is data or a command, not where a rule came from; a
    // decision's file name is not, in backticks or out.
    const outsideTicks = blanked(backticked)(plain)
    const lead = Str.length(text) - Str.length(Str.trimStart(text))
    const found = A.flatten([
      offsetsIn(date)(outsideTicks),
      offsetsIn(decisionFileName)(plain),
      A.flatMap(people, (name) => offsetsIn(personName(name))(plain)),
      offsetsIn(packetPath)(plain),
      A.filter(offsetsIn(planStep)(outsideTicks), (at) => !(at === lead && procedureStep.test(text))),
      offsetsIn(pullRequest)(outsideTicks),
      // A goal's pattern writes its name out and reads its case, so it matches no line without the name.
      A.flatMap(goalPatterns(goals), ({ name, pattern }) =>
        Str.includes(name)(outsideTicks) ? offsetsIn(pattern)(outsideTicks) : []
      )
    ])
    return A.head(A.sort(found, Order.Number))
  }

/**
 * The offsets of the comment lines that carry provenance, one a line: a date, a person's name, a goal's path or
 * name, a plan step, a pull request number. A decision pointer's line is not read.
 *
 * @category getters
 */
export const provenanceOffsets = (input: {
  readonly comments: ReadonlyArray<unknown>
  readonly goals: ReadonlyArray<string>
}): ReadonlyArray<number> =>
  A.filterMap(
    proseLines(input.comments),
    Filter.fromPredicateOption((line) =>
      O.isSome(pointedSlug(line.text))
        ? O.none()
        : O.map(provenanceIn(input.goals)(line.text), (offset) => line.at + offset)
    )
  )

// Paths.

/** A file's extensions a path ends in. */
const extensions =
  "(?:d\\.ts|[cm]?[jt]sx?|jsonc?|mdx?|sql|ya?ml|toml|css|html|txt|csv|xlsx|sh|py|lock|svg|png|wasm|zip|ttl|owl|rq)"

/**
 * The repository's top folders, and the app's own (`src/`, `test/`), a path may start at.
 *
 * @category constants
 */
export const topFolders: ReadonlyArray<string> = [
  ".agents",
  ".claude",
  ".codex",
  ".github",
  "apps",
  "decisions",
  "docs",
  "explorations",
  "goals",
  "ledgers",
  "migrations",
  "node_modules",
  "packages",
  "public",
  "scratchpad",
  "scripts",
  "src",
  "test"
]

/** A token with a slash: maybe `./` or `../` first, then segments a path is made of. */
const pathToken = /(?<![\w@$./<>*{}-])(?:\.{1,2}\/)*[\w$.<>*{}-]+(?:\/[\w$.<>*{}-]+)+/g

/** Whether a token with a slash names a file of the repository or one of its folders. */
const isPath = (token: string): boolean => {
  const trimmed = Str.replace(/[.,:;]+$/, "")(token)
  const first = pipe(
    Str.replace(/^(?:\.{1,2}\/)+/, "")(trimmed),
    Str.split("/"),
    A.head,
    O.getOrElse(() => "")
  )
  // A pattern (`./internal/*`) is a package's key or a glob, and names the repository only from a top folder.
  if (Str.includes("*")(trimmed)) return A.contains(topFolders, first)
  return (
    new RegExp(`\\.${extensions}$`).test(trimmed) ||
    Str.startsWith("./")(trimmed) ||
    Str.startsWith("../")(trimmed) ||
    A.contains(topFolders, first)
  )
}

/**
 * The offsets of each repository path in the comment lines, one a path.
 *
 * @category getters
 */
export const pathOffsets = (comments: ReadonlyArray<unknown>): ReadonlyArray<number> =>
  A.flatMap(proseLines(comments), (line) => {
    const plain = blanked(webAddress)(line.text)
    return A.filterMap(
      A.fromIterable(Str.matchAll(pathToken)(plain)),
      Filter.fromPredicateOption((found) =>
        isPath(found[0]) ? O.some(line.at + O.getOrElse(O.fromUndefinedOr(found.index), () => 0)) : O.none()
      )
    )
  })

// The hazard form.

/** A line that marks a hazard, in any spelling: `hazard:`, `Warning:`, `Gotcha -`, `Careful!`; the word is its group. */
const hazardMark = /^\s*(hazard|gotchas?|warning|caution|danger|beware|careful)\b\s*[:!—-]/i

/** The one spelling of the mark: `hazard: ` and what it warns of. */
const hazardForm = /^ hazard: \S/

/** The ranges of every function's body: a hazard is marked there and nowhere else. */
const bodiesOf = (program: Node): ReadonlyArray<{ readonly start: number; readonly end: number }> =>
  A.filterMap(
    nodesOf(program),
    Filter.fromPredicateOption((node) =>
      (node.type === "FunctionDeclaration" ||
        node.type === "FunctionExpression" ||
        node.type === "ArrowFunctionExpression" ||
        node.type === "StaticBlock") &&
      isNode(node["body"])
        ? O.some({ start: node["body"].start, end: node["body"].end })
        : node.type === "StaticBlock"
          ? O.some({ start: node.start, end: node.end })
          : O.none()
    )
  )

/** A hazard line the law refuses, with whether it is a comment that starts inside a function's body. */
interface RefusedHazard {
  readonly line: CommentLine
  readonly inBody: boolean
}

/**
 * Each hazard written in another form than the one allowed: a mark in a doc block (it is **Gotchas**), in a block
 * comment, outside a function's body, or spelt another way than `// hazard: `. The law's offsets and its fix read
 * these lines and nothing else.
 */
const refusedHazards = (input: {
  readonly program: Node
  readonly comments: ReadonlyArray<unknown>
}): ReadonlyArray<RefusedHazard> => {
  const marked = A.filter(proseLines(input.comments), (line) => hazardMark.test(line.text))
  if (A.isReadonlyArrayEmpty(marked)) return []
  const bodies = bodiesOf(input.program)
  const inBody = (at: number) => A.some(bodies, (body) => at > body.start && at < body.end)
  return A.filterMap(
    marked,
    Filter.fromPredicateOption((line) => {
      const placed = { line, inBody: inBody(line.comment) }
      return line.line && hazardForm.test(line.text) && placed.inBody ? O.none() : O.some(placed)
    })
  )
}

/**
 * The offsets of each hazard written in another form than the one allowed: a mark in a doc block (it is **Gotchas**),
 * in a block comment, outside a function's body, or spelt another way than `// hazard: `.
 *
 * @category getters
 */
export const hazardOffsets = (input: {
  readonly program: Node
  readonly comments: ReadonlyArray<unknown>
}): ReadonlyArray<number> => A.map(refusedHazards(input), ({ line }) => line.at)

/** Whether the word a mark opens with is `hazard`, in any case: the one word the fix may write as the mark. */
const isHazardWord = (found: RegExpMatchArray): boolean =>
  O.exists(A.get(found, 1), (word) => Str.toLowerCase(word) === "hazard")

/** What a line says after its mark, its leading blanks left out: none when the mark is not `hazard` or says nothing. */
const hazardSaid = (text: string): O.Option<string> =>
  pipe(
    Str.match(hazardMark)(text),
    O.filter(isHazardWord),
    O.map((found) => pipe(text, Str.slice(Str.length(found[0])), Str.trimStart)),
    O.filter(Str.isNonEmpty)
  )

/** The rewrite of one refused hazard, when it is in the safe set: the line comment's text after `//` written again. */
const hazardRewriteOf = (refused: RefusedHazard): O.Option<RewriteDraft> =>
  pipe(
    O.liftPredicate(refused.line, (line: CommentLine) => line.line && refused.inBody),
    O.flatMap((line: CommentLine) =>
      O.map(hazardSaid(line.text), (said) =>
        RewriteDraft.make({
          at: line.at,
          what: "// hazard: for another spelling of the mark",
          edits: [SpanEdit.make({ start: line.at, end: line.at + Str.length(line.text), text: ` hazard: ${said}` })]
        })
      )
    )
  )

/**
 * The safe fix of `hazardOffsets`: each refused line comment in a function's body whose mark is the word `hazard`,
 * written in the one spelling, `// hazard: ` and what it warns of.
 *
 * **Details**
 *
 * The word may be in any case and followed by any of `:`, `!`, `—` or `-`, with any blanks around it, or none after
 * `//`. The one edit is the comment's text after `//`, written as ` hazard: ` and the rest of the line with its leading
 * blanks left out, so every word after the mark is kept; its offset is the place `hazardOffsets` gives. No code
 * changes, and no import.
 *
 * A place is left as it is, still refused, when the mark is another word (`Warning:`, `Gotcha`, `Caution`, `Danger`,
 * `Beware`, `Careful`: calling it a hazard is a reading a person makes), when it is in a block comment or a doc block,
 * when it stands outside a function's body (it is the declaration's **Gotchas**, which a person words), or when
 * nothing follows the mark.
 *
 * **Example** (Writing a hazard spelt with a capital)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { hazardRewrites } from "./commentsCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "const f = () => {\n  // HAZARD - the cache is shared\n}\n"
 * const parsed = parsedAs({ file: "a.ts", source })
 * const program = O.getOrThrow(parsed.program)
 * A.map(hazardRewrites({ program, comments: parsed.comments }), (draft) => A.headNonEmpty(draft.edits).text) // => [" hazard: the cache is shared"]
 * ```
 *
 * @category getters
 */
export const hazardRewrites = (input: {
  readonly program: Node
  readonly comments: ReadonlyArray<unknown>
}): ReadonlyArray<RewriteDraft> => A.filterMap(refusedHazards(input), Filter.fromPredicateOption(hazardRewriteOf))

// The decision pointer.

/**
 * A pointer at its place: the slug it names and the offset of its line.
 *
 * @category models
 */
export interface Pointer {
  readonly slug: string
  readonly at: number
}

/**
 * Every decision pointer in the comments, in order.
 *
 * @category getters
 */
export const pointersIn = (comments: ReadonlyArray<unknown>): ReadonlyArray<Pointer> =>
  A.filterMap(
    proseLines(comments),
    Filter.fromPredicateOption((line) => O.map(pointedSlug(line.text), (slug) => ({ slug, at: line.at })))
  )

/** A pointer inside a sentence: `decision:` and a slug of two words or more, with more on the line. */
const inlinePointer = /\bdecision:\s+[a-z0-9]+(?:-[a-z0-9]+)+\b/

/**
 * The offsets of each line that holds a pointer inside a sentence, which no law can check: it is a line of its own.
 *
 * @category getters
 */
export const inlinePointerOffsets = (comments: ReadonlyArray<unknown>): ReadonlyArray<number> =>
  A.filterMap(
    proseLines(comments),
    Filter.fromPredicateOption((line) =>
      O.isNone(pointedSlug(line.text)) && inlinePointer.test(line.text) ? O.some(line.at) : O.none()
    )
  )

/** The names one top-level statement declares: a value, a function, a class, a type, an interface, a namespace. */
const declaredBy = (statement: Node): ReadonlyArray<string> => {
  const inner =
    (statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration") &&
    isNode(statement["declaration"])
      ? statement["declaration"]
      : statement
  const nameOf = (node: unknown): O.Option<string> =>
    isNode(node) && P.isString(node["name"]) ? O.some(node["name"]) : O.none()
  const own = nameOf(inner["id"])
  const declared =
    inner.type === "VariableDeclaration"
      ? A.filterMap(
          nodes(inner["declarations"]),
          Filter.fromPredicateOption((declarator) => nameOf(declarator["id"]))
        )
      : O.match(own, { onNone: () => [], onSome: A.of })
  return statement.type === "ExportDefaultDeclaration" ? A.append(declared, "default") : declared
}

/**
 * The names the declaration a comment sits in, or stands above, declares: the top-level statement whose range holds
 * the offset, else the first one after it. None for a comment after the last statement.
 *
 * @category getters
 */
export const declarationAt = (input: { readonly program: Node; readonly at: number }): ReadonlyArray<string> =>
  pipe(
    nodes(input.program["body"]),
    A.findFirst((statement) => statement.end > input.at),
    O.match({ onNone: () => [], onSome: declaredBy })
  )

/**
 * Every name declared at the top of a module.
 *
 * @category getters
 */
export const declaredNames = (program: Node): ReadonlyArray<string> => A.flatMap(nodes(program["body"]), declaredBy)
