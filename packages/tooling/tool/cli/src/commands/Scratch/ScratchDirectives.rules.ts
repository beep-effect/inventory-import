/**
 * Where a file of the scratchpad turns a check off: the Effect directive, `@ts-nocheck`, `@ts-ignore` and the two
 * comments that silence `leakingRequirements`, read from the comments a parser finds. `scratch check` refuses each.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import { diagnosticDirective } from "./ScratchTemplates.data.ts"

/**
 * Where a file turns an Effect diagnostic off. No file may: the one line a decide file once held (decision 33 of the
 * Alchemy brief) went when the prover came to read `.make` (its reversal, 2026-11-22). Each line is a refusal, with its
 * line number from 1.
 *
 * **Example** (Where a file turns an Effect diagnostic off)
 *
 * ```ts
 * import { diagnosticLines } from "./ScratchDirectives.rules.ts"
 *
 * diagnosticLines("export const count = 1\n") // => []
 * ```
 *
 * @category getters
 */
export const diagnosticLines = (text: string): ReadonlyArray<number> =>
  A.flatMap(Str.split("\n")(Str.replace(/\r/g, "")(text)), (line, index) =>
    Str.includes(diagnosticDirective)(line) ? [index + 1] : []
  )

/**
 * The two comments that silence the `leakingRequirements` diagnostic: the first on a service's declaration, the
 * second, with a service's name, above the service that leaks it. They are one more spelling of "turn a diagnostic
 * off", and no decision allows them in the scratchpad.
 *
 * @category constants
 */
// literal-case: the Effect language service's directive words
export const leakingComments = ["@effect-leakable-service", "@effect-expect-leaking"] as const

/**
 * The lines of a file that name one of the {@link leakingComments}, numbered from 1, in any mix of capitals and
 * wherever they stand: the checker looks for the first in the whole text of a declaration, a string included.
 *
 * **Example** (Locating a service leak annotation)
 *
 * ```ts
 * import { leakingLines } from "./ScratchDirectives.rules.ts"
 *
 * leakingLines("/** @effect-leakable-service *\/\nexport class Database {}\n") // => [1]
 * ```
 *
 * @category getters
 */
export const leakingLines = (text: string): ReadonlyArray<number> =>
  A.flatMap(Str.split("\n")(text), (line, index) =>
    /@effect-(?:leakable-service|expect-leaking)/i.test(line) ? [index + 1] : []
  )

/** A comment of a file: the line it starts on, from 1, and its text with its marks. */
type Comment = { readonly line: number; readonly text: string }

// Where the compiler ends a line: a line feed, a carriage return (with its line feed as one), and the two Unicode
// separators. A `//` comment ends there, so a directive after a lone carriage return is a comment of its own.
const lineEnd = /\r\n|[\n\r\u2028\u2029]/

/**
 * The comments of a TypeScript file, in order, as a parser finds them (oxc-parser, the one the repository's laws
 * read code with): what a string, a template, a regular expression or the text of a JSX element holds is no comment,
 * and a slash is a division, a tag's or a regular expression's by the grammar, not by a guess at what stands before
 * it. The path says whether the file is read as JSX. Nothing when the parser refuses the file: its comments past the
 * error are not known.
 *
 * **Example** (Ignoring comment markers inside a string)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { commentsOf } from "./ScratchDirectives.rules.ts"
 *
 * commentsOf("Try.ts")('const sample = "// no"\n// yes\n') // => O.some([{ line: 2, text: "// yes" }])
 * ```
 *
 * @category getters
 */
export const commentsOf =
  (path: string) =>
  (text: string): O.Option<ReadonlyArray<Comment>> => {
    const parsed = parseSync(path, text)
    return A.isReadonlyArrayNonEmpty(parsed.errors)
      ? O.none()
      : O.some(
          A.map(parsed.comments, (comment) => ({
            line: Str.split(lineEnd)(Str.slice(0, comment.start)(text)).length,
            text: Str.slice(comment.start, comment.end)(text)
          }))
        )
  }

// The lines on which a comment starts with a directive, where the compiler reads one: after the comment's marks and
// spaces, on a `//` comment, and for a directive it reads in a block comment too on that comment's last line, the
// only one it looks at. A sentence that only mentions it is no directive, and neither is a line of a doc comment that
// starts with it and is not the last. In a file the parser refuses nobody knows which lines are comments, so every
// line that names the directive is given: the file has to be mended before it type-checks anyway, and a line that
// hides an error must not pass meanwhile.
const directiveLines: {
  (blocks: "LastLine" | "Never"): (directive: string) => (path: string) => (text: string) => ReadonlyArray<number>
  (directive: string, blocks: "LastLine" | "Never"): (path: string) => (text: string) => ReadonlyArray<number>
} = dual(
  2,
  (directive: string, blocks: "LastLine" | "Never"): ((path: string) => (text: string) => ReadonlyArray<number>) =>
    (path: string) =>
    (text: string): ReadonlyArray<number> => {
      const names = new RegExp(directive, "i")
      const starts = new RegExp(`^[/*]*\\s*${directive}`, "i")
      return !names.test(text)
        ? []
        : O.match(commentsOf(path)(text), {
            onNone: () => A.flatMap(Str.split(lineEnd)(text), (row, index) => (names.test(row) ? [index + 1] : [])),
            onSome: (comments) =>
              A.flatMap(comments, (comment) => {
                const rows = Str.split(lineEnd)(comment.text)
                const last = rows.length - 1
                const read = blocks === "LastLine" || Str.startsWith("//")(comment.text)
                return read && starts.test(Str.trimStart(rows[last] ?? "")) ? [comment.line + last] : []
              })
          })
    }
)

/**
 * The comment that turns the type-checker, and with it every Effect diagnostic, off for a whole file. It is another
 * spelling of "turn a diagnostic off", so the scratchpad refuses it as it refuses the Effect directive.
 *
 * @category constants
 */
export const noCheck = "@ts-nocheck"

/**
 * The lines of a file where a comment starts with {@link noCheck}, numbered from 1, in any mix of capitals: the
 * compiler lower-cases the name before it looks it up, so `@TS-NoCheck` turns the checks off as well. The compiler
 * honours it only in a `//` comment before the code; the scratchpad refuses it at the start of any `//` comment, so
 * nobody has to reason about which comment is the leading one. A string, a sentence that names it or a block comment
 * that holds it is left alone: the compiler does not read those (asked of tsrs 7.1.0-beta, 2026-11-22). In a file the
 * parser refuses, every line that names it is given.
 *
 * **Example** (Locating a file-wide type-check suppression)
 *
 * ```ts
 * import { uncheckedLines } from "./ScratchDirectives.rules.ts"
 *
 * uncheckedLines("Try.ts")("// @ts-nocheck\nexport const count = 1\n") // => [1]
 * uncheckedLines("Try.ts")('export const sample = "// @ts-nocheck"\n') // => []
 * uncheckedLines("Try.ts")("/* @ts-nocheck *\/\nexport const count = 1\n") // => []
 * ```
 *
 * @category getters
 */
export const uncheckedLines = directiveLines(noCheck, "Never")

/**
 * The comment that hides whatever type error the next line has, and goes on hiding it once the code is right. The
 * scratchpad refuses it (Benjamin's decision of 2026-11-22: "Refuse ignore, allow expect-error").
 *
 * @category constants
 */
export const ignore = "@ts-ignore"

/**
 * The comment an experiment may write instead of {@link ignore}: it says the next line must not compile, and is an
 * error itself as soon as that line does.
 *
 * @category constants
 */
export const expectError = "@ts-expect-error"

/**
 * The lines of a file where a comment starts with {@link ignore}, numbered from 1: a `//` comment, one at the end of
 * a line of code, or the last line of a block comment, which is the only line of one the compiler reads for it. A
 * line of a doc comment that starts with it and is not the last hides nothing, and is left alone (asked of tsrs
 * 7.1.0-beta, 2026-11-22). The compiler honours only the exact capitals; the scratchpad refuses any, which costs
 * nothing. The path says whether the file is read as JSX.
 *
 * **Example** (Locating a single-line type-check suppression)
 *
 * ```ts
 * import { ignoredLines } from "./ScratchDirectives.rules.ts"
 *
 * ignoredLines("Try.ts")("const count = 1\n// @ts-ignore\ncount()\n") // => [2]
 * ignoredLines("Try.ts")("/** Replaces @ts-ignore with the other. *\/\n") // => []
 * ignoredLines("Try.ts")("/**\n * @ts-ignore is what this replaces.\n *\/\n") // => []
 * ignoredLines("Try.ts")("/*\n * why\n * @ts-ignore *\/\ncount()\n") // => [3]
 * ```
 *
 * @category getters
 */
export const ignoredLines = directiveLines(ignore, "LastLine")
