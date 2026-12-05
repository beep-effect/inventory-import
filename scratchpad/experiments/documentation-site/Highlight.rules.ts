/**
 * A small TypeScript tokenizer for code blocks: effect/ui ships no highlighter, and the launch page uses Shiki, which
 * this repository does not install. Each token's kind maps to a theme token's class, so both themes hold.
 */
import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as Str from "effect/String"

/** What a run of characters is. */
export type TokenKind = "comment" | "string" | "keyword" | "number" | "type" | "plain"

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
  A.map(Array.from(Str.matchAll(pattern)(line)), (match): Token => {
    const [text, comment, string, number, word] = match
    if (comment !== undefined) return { text, kind: "comment" }
    if (string !== undefined) return { text, kind: "string" }
    if (number !== undefined) return { text, kind: "number" }
    if (word !== undefined) {
      if (HashSet.has(keywords, word)) return { text, kind: "keyword" }
      if (/^[A-Z]/.test(word)) return { text, kind: "type" }
    }
    return { text, kind: "plain" }
  })

/** Every line's tokens. */
export const tokenize = (code: string): ReadonlyArray<ReadonlyArray<Token>> =>
  A.map(Str.split("\n")(code), tokenizeLine)

/** The class each kind is drawn with: theme tokens only, no palette colour. */
export const tokenClass: Readonly<Record<TokenKind, string>> = {
  comment: "text-muted-foreground italic",
  string: "text-brand",
  keyword: "font-semibold text-foreground",
  number: "text-brand",
  type: "text-sidebar-ring",
  plain: "text-foreground"
}
