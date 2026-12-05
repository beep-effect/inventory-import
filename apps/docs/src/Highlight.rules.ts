/**
 * Build-time grammar highlighting. Shiki identifies tokens and the site stylesheet supplies their colours.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"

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

const styles: Readonly<Record<string, string>> = {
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
  const alias: Readonly<Record<string, string>> = { ts: "typescript", js: "javascript", sh: "bash", yml: "yaml" }
  const lang = A.findFirst(languages, (lang) => lang === input.lang || O.contains(R.get(alias, input.lang), lang))
  return O.match(lang, {
    onNone: () => [[{ text: input.code, syntax: "" }]],
    onSome: (lang) => {
      const { tokens } = input.highlighter.codeToTokens(input.code, { lang, theme: "github-light" })
      return A.map(tokens, (line) =>
        A.map(line, (token) => ({ text: token.content, syntax: syntaxStyle(token.color) }))
      )
    }
  })
}
