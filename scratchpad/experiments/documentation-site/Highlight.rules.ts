/**
 * A small TypeScript tokenizer for code blocks: effect/ui ships no highlighter, and the launch page uses Shiki, which
 * this repository does not install. Each token's kind maps to a theme token's class, so both themes hold.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

/**
 * What a run of characters is.
 *
 * @see {@link TokenKind.Encoded} for the `"Comment" | "String" | "Keyword" | "Number" | "Type" | "Plain"` input
 */
export const TokenKind = LiteralKit(["Comment", "String", "Keyword", "Number", "Type", "Plain"])
export type TokenKind = typeof TokenKind.Type
export declare namespace TokenKind {
  /**
   * The input representation of `TokenKind`.
   *
   * @see {@link TokenKind} for the schema that checks the `"Comment" | "String" | "Keyword" | "Number" | "Type" | "Plain"` input
   * @category models
   */
  export type Encoded = "Comment" | "String" | "Keyword" | "Number" | "Type" | "Plain"
}

/** One run of characters and its kind. */
export interface Token {
  readonly text: string
  readonly kind: TokenKind
}

const keywords = HashSet.make(
  "import",
  "from",
  "export",
  "const",
  "let",
  "type",
  "interface",
  "return",
  "function",
  "readonly",
  "as",
  "new",
  "true",
  "false",
  "null",
  "undefined",
  "if",
  "else",
  "yield",
  "declare",
  "namespace",
  "typeof",
  "keyof",
  "extends"
)

const pattern =
  /(\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)|(\s+|[^\sA-Za-z_$\d"'`/]+|\/)/g

/** The tokens of one line. */
export const tokenizeLine = (line: string): ReadonlyArray<Token> =>
  A.map(A.fromIterable(Str.matchAll(pattern)(line)), (match): Token => {
    const [text, comment, string, number, word] = match
    if (O.isSome(O.fromUndefinedOr(comment))) return { text, kind: TokenKind.Enum.Comment }
    if (O.isSome(O.fromUndefinedOr(string))) return { text, kind: TokenKind.Enum.String }
    if (O.isSome(O.fromUndefinedOr(number))) return { text, kind: TokenKind.Enum.Number }
    const identifier = O.fromUndefinedOr(word)
    if (O.isSome(identifier)) {
      if (HashSet.has(keywords, identifier.value)) return { text, kind: TokenKind.Enum.Keyword }
      if (/^[A-Z]/.test(identifier.value)) return { text, kind: TokenKind.Enum.Type }
    }
    return { text, kind: TokenKind.Enum.Plain }
  })

/** Every line's tokens. */
export const tokenize = (code: string): ReadonlyArray<ReadonlyArray<Token>> =>
  A.map(Str.split("\n")(code), tokenizeLine)

/** The class each kind is drawn with: theme tokens only, no palette colour. */
export const tokenClass: R.ReadonlyRecord<TokenKind, string> = {
  Comment: "text-muted-foreground italic",
  String: "text-brand",
  Keyword: "font-semibold text-foreground",
  Number: "text-brand",
  Type: "text-sidebar-ring",
  Plain: "text-foreground"
}
