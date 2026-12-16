/**
 * The safe fix of `module-headers:check`: an opening `//` run or `/* *\/` block with a blank line after it is written
 * as a JSDoc header closed by `@packageDocumentation`, and a header with no blank line after it is given one. The one
 * thing not to break: it changes the comment's form and never its words, and only at the place the law names, read by
 * the law's own reading of the file (`headersBroken`, `openingComment`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { RewriteDraft, SpanEdit } from "../../Fix/Fix.schema.ts"
import type { SourceComment } from "./idiomsCode.ts"
import {
  commentsOf,
  followedByBlank,
  headersBroken,
  isHeader,
  isJsDoc,
  isLineCommentType,
  isToolDirective,
  openingComment
} from "./idiomsCode.ts"
import type { ListedSource } from "./listed.ts"
import type { Node } from "./tryCode.ts"

/** What the fix reads of one file: its text and every comment in it, in the order of the source. */
interface Facts {
  readonly source: string
  readonly comments: ReadonlyArray<SourceComment>
}

/** The opening comment the law reads as the header, and the offset it names. */
interface Place {
  readonly opening: SourceComment
  readonly at: number
}

/** The run of comments a header is written from, and the offset after its last. */
interface Run {
  readonly comments: A.NonEmptyReadonlyArray<SourceComment>
  readonly end: number
}

/**
 * Text no header can be written from: a `///` line, a licence block (`/*!`, `@license`, `@preserve`), a header's own
 * tag, or a `*\/` that would close the new block early.
 */
const unplainText = /^\/|^!|@license\b|@preserve\b|@packageDocumentation\b|\*\//

/**
 * A pragma or a tool's marker, which its tool reads from the comment as it is written: a JSX pragma (TypeScript reads
 * `@jsxImportSource` and its kin only from a block), a fast-refresh mark, a coverage or formatter ignore, a test
 * environment, and a lint directive anywhere in the text.
 */
const toolMarker =
  /@jsx(?:ImportSource|Frag|Runtime)?\b|@refresh\b|\b(?:istanbul|c8|v8)\s+ignore\b|\b(?:prettier|oxfmt|biome)-ignore\b|@(?:vitest|jest)-environment\b|\b(?:eslint|oxlint)-[a-z]/

/** A licence written plainly: an SPDX identifier, a line that opens with `Copyright`, a `(c)` or the copyright sign. */
const licenceText = /\bSPDX-License-Identifier\b|^[ \t*]*Copyright\b|\([cC]\)|\u{00A9}/mu

/** The line end that closes the line a text starts on: `\r\n` where the file is written so, else `\n`. */
const lineEndOf = (rest: string): string => (/^[ \t]*\r\n/.test(rest) ? "\r\n" : "\n")

/** Whether only a line break and indentation stand between a comment and the line comment after it. */
const adjacent =
  (source: string) =>
  (pair: readonly [SourceComment, SourceComment]): boolean =>
    isLineCommentType(pair[1].type) && /^\r?\n[ \t]*$/.test(Str.slice(pair[0].end, pair[1].start)(source))

/** The run a comment opens: a block alone, a line comment with each line comment right under it. */
const runOf =
  (facts: Facts) =>
  (opening: SourceComment): Run => {
    if (!isLineCommentType(opening.type)) return { comments: [opening], end: opening.end }
    const from = A.dropWhile(facts.comments, (comment) => comment.start < opening.start)
    const joined = A.takeWhile(A.zip(from, A.drop(from, 1)), adjacent(facts.source))
    const comments = A.prepend(
      A.map(joined, (pair) => pair[1]),
      opening
    )
    return { comments, end: A.lastNonEmpty(comments).end }
  }

/** Whether a comment starts its line: at the file's start, after a byte-order mark, or after a line break. */
const startsLine =
  (source: string) =>
  (comment: SourceComment): boolean =>
    /(?:^\uFEFF?|\n)$/.test(Str.slice(0, comment.start)(source))

/** Whether the text at a comment's offset opens as its type says, so the offsets the parser gave are the text's. */
const markedAs =
  (source: string) =>
  (comment: SourceComment): boolean =>
    Str.slice(comment.start, comment.start + 2)(source) === (isLineCommentType(comment.type) ? "//" : "/*")

/** Whether a comment of a run is plain text: no tool's directive or marker, no licence, and none of `unplainText`. */
const plainComment = (comment: SourceComment): boolean =>
  !isToolDirective(comment) &&
  !unplainText.test(comment.value) &&
  !toolMarker.test(comment.value) &&
  !licenceText.test(comment.value)

/**
 * Whether a run is one header the fix may write: it starts its line where the parser said, is plain, a blank line
 * follows it, and the file has no header elsewhere that it would double.
 */
const rewritable =
  (facts: Facts) =>
  (run: Run): boolean =>
    startsLine(facts.source)(A.headNonEmpty(run.comments)) &&
    markedAs(facts.source)(A.headNonEmpty(run.comments)) &&
    A.every(run.comments, plainComment) &&
    followedByBlank({ source: facts.source, end: run.end }) &&
    !A.some(facts.comments, isHeader)

/** A line comment's text: the comment with `//` and the one space or tab after it removed. */
const lineText = (comment: SourceComment): string => pipe(comment.value, Str.replace(/^[ \t]/, ""), Str.trimEnd)

/** Whether every line of a block after its first is blank or opens with a `*`. */
const starred = (lines: ReadonlyArray<string>): boolean =>
  A.every(A.drop(lines, 1), (line) => Str.isEmpty(Str.trim(line)) || /^[ \t]*\*/.test(line))

/**
 * A block's lines, when it is one line or each line after the first opens with a `*`; none for any other block. The
 * first loses the space after `/*`, each other its leading ` * `.
 */
const blockText = (comment: SourceComment): O.Option<ReadonlyArray<string>> => {
  const lines = Str.split(/\r?\n/)(comment.value)
  return starred(lines)
    ? O.some(
        A.map(lines, (line, index) => pipe(line, Str.replace(index === 0 ? /^ / : /^[ \t]*\* ?/, ""), Str.trimEnd))
      )
    : O.none()
}

/** The lines a run says, each as written. */
const runLines = (run: Run): O.Option<ReadonlyArray<string>> => {
  const opening = A.headNonEmpty(run.comments)
  return isLineCommentType(opening.type) ? O.some(A.map(run.comments, lineText)) : blockText(opening)
}

/** The lines without the empty ones before the first word and after the last. */
const withoutBlankEdges = (lines: ReadonlyArray<string>): ReadonlyArray<string> =>
  pipe(A.dropWhile(lines, Str.isEmpty), A.reverse, (reversed) => A.dropWhile(reversed, Str.isEmpty), A.reverse)

/** The lines, when there is one at least: a run with no words is no header. */
const someLines = (lines: ReadonlyArray<string>): O.Option<A.NonEmptyReadonlyArray<string>> =>
  A.isReadonlyArrayNonEmpty(lines) ? O.some(lines) : O.none()

/** The JSDoc header of the lines, closed by `@packageDocumentation`, its lines ended as the file's are. */
const headerText = (block: { readonly lines: A.NonEmptyReadonlyArray<string>; readonly lineEnd: string }): string =>
  pipe(
    A.map(block.lines, (line) => (Str.isEmpty(line) ? " *" : ` * ${line}`)),
    A.prepend("/**"),
    A.appendAll([" *", " * @packageDocumentation", " */"]),
    A.join(block.lineEnd)
  )

/** The rewrite of an opening `//` run or `/* *\/` block into a header, when the fix may write it. */
const commentDraft =
  (facts: Facts) =>
  (opening: SourceComment): O.Option<RewriteDraft> => {
    const run = runOf(facts)(opening)
    if (!rewritable(facts)(run)) return O.none()
    const lineEnd = lineEndOf(Str.slice(run.end)(facts.source))
    return pipe(
      runLines(run),
      O.map(withoutBlankEdges),
      O.flatMap(someLines),
      O.map((lines) =>
        RewriteDraft.make({
          at: opening.start,
          what: "a JSDoc module header closed by @packageDocumentation for an opening plain comment",
          edits: [SpanEdit.make({ start: opening.start, end: run.end, text: headerText({ lines, lineEnd }) })]
        })
      )
    )
  }

/** The rewrite that adds a blank line after a header, when the header ends its line. */
const blankLineDraft =
  (source: string) =>
  (at: number): O.Option<RewriteDraft> => {
    const rest = Str.slice(at)(source)
    return /^[ \t]*\r?\n/.test(rest)
      ? O.some(
          RewriteDraft.make({
            at,
            what: "a blank line after the module header",
            edits: [SpanEdit.make({ start: at, end: at, text: lineEndOf(rest) })]
          })
        )
      : O.none()
  }

/** The rewrite of the place the law names: the opening comment's form, or the blank line a header lacks. */
const draftAt =
  (facts: Facts) =>
  (place: Place): O.Option<RewriteDraft> => {
    if (place.at === place.opening.start) return isJsDoc(place.opening) ? O.none() : commentDraft(facts)(place.opening)
    return isHeader(place.opening) && place.at === place.opening.end ? blankLineDraft(facts.source)(place.at) : O.none()
  }

/**
 * The rewrites that give a module the header form I3 asks for, keeping every word: an opening `//` run or `/* *\/`
 * block with a blank line after it becomes a JSDoc block closed by `@packageDocumentation`, and a header with no blank
 * line after it is given one.
 *
 * **When to use**
 *
 * As the `fix` of `moduleHeadersSpec`, given the tree and text its `offsets` reads.
 *
 * **Details**
 *
 * It rewrites only the place `headersBroken` names, and only when that place is the comment `openingComment` reads
 * as the header. A run is the opening `//` comment, which must start its line with no indentation, and each `//`
 * comment right under it, with nothing but a line break and indentation between (an indented line under the first is
 * joined); each line keeps its text, `//` and the one space or tab after it removed, and an empty `//` is
 * written ` *`. A `/* *\/` block is read the same way, its markers and each line's leading ` * ` removed; a block of
 * several lines where a line does not open with `*` is left. The header is written in the form every module's header
 * has, its lines ended as the file's are (`\r\n` or `\n`).
 *
 * Everything else is left, and the law still refuses it: a comment with no blank line before the first statement (it
 * may be that declaration's comment), a JSDoc block with no `@packageDocumentation`, a source module with no comment,
 * a header after `"use client"`, an opening comment not at the start of its line (an indented first line included), a
 * run with a tool's directive or marker in it (a TypeScript, oxlint or eslint directive, a JSX pragma, `@refresh`, an
 * istanbul, c8 or v8 ignore, a prettier, oxfmt or biome ignore, a vitest or jest environment), a `///` line, a licence
 * (a `/*!` block, `@license`, `@preserve`, an SPDX identifier, a line opening with `Copyright`, `(c)` or the copyright
 * sign) or a `*\/` in it, a run that mixes `//` and `/* *\/`, a file that already has a header further on,
 * and a header whose line goes on after `*\/`.
 *
 * **Example** (Writing a line comment as a header)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { moduleHeaderRewrites } from "./moduleHeadersFix.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const file = "packages/x/src/a.ts"
 * const source = "// What the module is for.\n\nexport const a = 1\n"
 * const parsed = parsedAs({ file, source })
 * const program = O.getOrThrow(parsed.program)
 * const drafts = moduleHeaderRewrites({ file, source, comments: parsed.comments })(program)
 * A.map(drafts, (draft) => A.headNonEmpty(draft.edits).text)
 * // => ["/**\n * What the module is for.\n *\n * @packageDocumentation\n *\/"]
 * ```
 *
 * @category getters
 */
export const moduleHeaderRewrites: {
  /**
   * Data-last. Leaving a comment that touches the first statement.
   *
   * **Example** (Leaving a comment that touches the first statement)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { moduleHeaderRewrites } from "./moduleHeadersFix.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "packages/x/src/a.ts"
   * const source = "// What the module is for.\nexport const a = 1\n"
   * const parsed = parsedAs({ file, source })
   * const program = O.getOrThrow(parsed.program)
   * moduleHeaderRewrites({ file, source, comments: parsed.comments })(program) // => []
   * ```
   */
  (read: ListedSource): (program: Node) => ReadonlyArray<RewriteDraft>
  /**
   * Data-first. Adding the blank line after a header.
   *
   * **Example** (Adding the blank line after a header)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { appliedTo } from "../../Fix/Fix.rules.ts"
   * import { moduleHeaderRewrites } from "./moduleHeadersFix.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "packages/x/src/a.ts"
   * const source = "/**\n * The module.\n *\n * @packageDocumentation\n *\/\nexport const a = 1\n"
   * const parsed = parsedAs({ file, source })
   * const program = O.getOrThrow(parsed.program)
   * const drafts = moduleHeaderRewrites(program, { file, source, comments: parsed.comments })
   * appliedTo(source, A.flatMap(drafts, (draft) => draft.edits))
   * // => "/**\n * The module.\n *\n * @packageDocumentation\n *\/\n\nexport const a = 1\n"
   * ```
   */
  (program: Node, read: ListedSource): ReadonlyArray<RewriteDraft>
} = dual(2, (program: Node, read: ListedSource): ReadonlyArray<RewriteDraft> => {
  const facts: Facts = { source: read.source, comments: commentsOf(read) }
  return O.match(openingComment({ program, read }), {
    onNone: () => A.empty(),
    onSome: (opening) =>
      A.filterMap(
        headersBroken(program, read),
        Filter.fromPredicateOption((at: number) => draftAt(facts)({ opening, at }))
      )
  })
})
