/**
 * Build-time grammar highlighting. Shiki identifies tokens and the site stylesheet supplies their colours.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { Highlighter } from "shiki"

/**
 * Languages preloaded for the reference. Other fences retain plain text.
 *
 * @category constants
 */
export const languages = ["typescript", "tsx", "javascript", "jsx", "json", "bash", "sql", "yaml"] as const

/**
 * A span of source text and its optional theme class.
 *
 * @category models
 */
export interface CodeToken {
  readonly text: string
  readonly syntax: string
}

const styles: R.ReadonlyRecord<string, string> = {
  "#D73A49": "keyword",
  "#032F62": "literal",
  "#005CC5": "literal",
  "#22863A": "literal",
  "#6F42C1": "name",
  "#6A737D": "comment",
  "#d73a49": "keyword",
  "#032f62": "literal",
  "#005cc5": "literal",
  "#22863a": "literal",
  "#6f42c1": "name",
  "#6a737d": "comment"
}

const syntaxStyle = (color: string | undefined): string =>
  O.fromNullishOr(color).pipe(
    O.flatMap((color) => R.get(styles, color)),
    O.toArray,
    A.join("")
  )

// From each token the grammar looks ahead to the end of the line, so the cost of a line grows with the square of its
// length, and a printed type can fill one line with thousands of characters. A longer line is coloured in pieces.
const longestLine = 400
const shortestPiece = 160

// Quoted text and comments come first and are matched whole, so a separator inside one is no place to break. The
// grammar ends a quoted string and a line comment with their line: broken there, the closing quote would open another
// string over the code that follows. Brackets, templates and block comments stay open from one line to the next.
const separators = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|\/\*.*?\*\/|\/\/.*|(; |, | \| | & |=> |\{ )/g

const breaksOf = (line: string): ReadonlyArray<number> =>
  line.length <= longestLine
    ? []
    : A.flatMap(A.fromIterable(Str.matchAll(separators)(line)), ({ 1: separator, index }) =>
        O.fromUndefinedOr(separator).pipe(
          O.zipWith(O.fromUndefinedOr(index), (text, start) => start + text.length),
          O.toArray
        )
      )

const piecesOf = function* (line: string): Iterable<string> {
  let from = 0
  for (const end of breaksOf(line)) {
    if (end - from >= shortestPiece) {
      yield Str.slice(from, end)(line)
      from = end
    }
  }
  yield Str.slice(from)(line)
}

/**
 * Highlights one block with the installed grammar while retaining its source text.
 *
 * @category converting
 */
export const tokenize = (input: {
  readonly highlighter: Highlighter
  readonly lang: string
  readonly code: string
}): ReadonlyArray<ReadonlyArray<CodeToken>> => {
  const alias: R.ReadonlyRecord<string, string> = { ts: "typescript", js: "javascript", sh: "bash", yml: "yaml" }
  const lang = A.findFirst(languages, (lang) => lang === input.lang || O.contains(R.get(alias, input.lang), lang))
  return O.match(lang, {
    onNone: () => [[{ text: input.code, syntax: "" }]],
    onSome: (lang) => {
      // Zero sets no time limit. Under one, how much of a line is coloured depends on how fast the machine is.
      const options = { lang, theme: "github-light", tokenizeTimeLimit: 0 } as const
      const colour = (code: string): ReadonlyArray<ReadonlyArray<CodeToken>> =>
        A.map(input.highlighter.codeToTokens(code, options).tokens, (line) =>
          A.map(line, (token) => ({ text: token.content, syntax: syntaxStyle(token.color) }))
        )
      // The separators and the quotes are TypeScript's. A line of another language is coloured whole.
      const lines = A.map(Str.split("\n")(input.code), (line) =>
        lang === "typescript" ? A.fromIterable(piecesOf(line)) : [line]
      )
      const pieces = colour(A.join(A.flatten(lines), "\n"))
      const [, joined] = A.mapAccum(lines, 0, (at, line) => [
        at + line.length,
        A.flatten(A.take(A.drop(pieces, at), line.length))
      ])
      const text = A.join(
        A.map(joined, (line) =>
          A.join(
            A.map(line, (token) => token.text),
            ""
          )
        ),
        "\n"
      )
      return text === input.code ? joined : colour(input.code)
    }
  })
}
