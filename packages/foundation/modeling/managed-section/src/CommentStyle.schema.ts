/**
 * How a file format writes comments, so section markers can be rendered
 * and recognised as comments in that format.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * A comment delimiter: non-empty, and free of control characters.
 *
 * **Details**
 *
 * Every constraint is load-bearing rather than decorative. An empty delimiter
 * would make the marker scanner match every line in a document. A delimiter
 * containing a line break would let a caller inject arbitrary lines into a
 * rendered marker. And a delimiter containing NUL would collide in
 * {@link CommentStyle.id}, where NUL is the field separator — `{ prefix: "a\0b" }`
 * and `{ prefix: "a", suffix: "b" }` would key the same lookup entry. All of
 * them fail at construction.
 *
 * The pattern is a negated character class with a single quantifier, so it
 * cannot backtrack on hostile input.
 */
const Delimiter = S.String.check(
  S.isPattern(/^[^\u0000-\u001f\u007f-\u009f]+$/u, {
    description: "A comment delimiter is non-empty and contains no control characters.",
    message: "Expected a non-empty comment delimiter without control characters."
  })
).pipe($I.annotate("Delimiter", { description: "A non-empty comment delimiter free of control characters." }))

/**
 * How a managed section's markers are commented out in a given file format.
 *
 * **Details**
 *
 * A **line** style carries only a `prefix` (`#`, `//`); a **wrapped** style
 * carries a `suffix` as well (`<!--` … `-->`). The wrapped form is what makes
 * managed sections representable in Markdown, HTML and XML.
 *
 * The preset set is a convenience, not a closed world: a format nobody
 * anticipated is one `CommentStyle.make({ prefix: "%" })` away.
 *
 * **Example** (Use preset and custom comment styles)
 *
 * ```ts
 * import { CommentStyle } from "@beep/managed-section/CommentStyle"
 *
 * CommentStyle.hash.prefix // => "#"
 * CommentStyle.html.suffix // => "-->"
 * // ML comments need no preset.
 * CommentStyle.make({ prefix: "(*", suffix: "*)" }).suffix // => "*)"
 * ```
 *
 * @see {@link CommentStyle.Encoded} for the `prefix` and `suffix` fields
 * @category models
 */
export class CommentStyle extends S.Class<CommentStyle, { readonly brand: unique symbol }>($I.id("CommentStyle"))(
  {
    /**
     * Opens the comment. Non-empty, single-line.
     */
    prefix: Delimiter.pipe(S.annotateKey({ description: "Opens the comment. Non-empty, single-line." })),
    /**
     * Closes the comment, for wrapped styles. Omitted for line styles.
     */
    suffix: S.optionalKey(Delimiter).pipe(
      S.annotateKey({
        description: "Closes the comment, for wrapped styles. Omitted for line styles."
      })
    )
  },
  {
    description: "How a managed section's markers are commented out in a given file format."
  }
) {
  /**
   * Provides hash-prefixed comments for Shell, YAML, TOML, Python, Dockerfile, and `.env`.
   *
   * **Example** (Inspect the hash preset)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   *
   * CommentStyle.hash.prefix // => "#"
   * ```
   *
   * @category constants
   */
  static readonly hash: CommentStyle = CommentStyle.make({ prefix: "#" })

  /**
   * Provides slash-prefixed comments for JavaScript, TypeScript, C, Go, Rust, and JSONC.
   *
   * **Example** (Inspect the slash preset)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   *
   * CommentStyle.slash.prefix // => "//"
   * ```
   *
   * @category constants
   */
  static readonly slash: CommentStyle = CommentStyle.make({ prefix: "//" })

  /**
   * Provides semicolon-prefixed comments for INI, Lisp, and assembly.
   *
   * **Example** (Inspect the semicolon preset)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   *
   * CommentStyle.semicolon.prefix // => ";"
   * ```
   *
   * @category constants
   */
  static readonly semicolon: CommentStyle = CommentStyle.make({ prefix: ";" })

  /**
   * Provides dash-prefixed comments for SQL, Lua, and Haskell.
   *
   * **Example** (Inspect the dash preset)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   *
   * CommentStyle.dash.prefix // => "--"
   * ```
   *
   * @category constants
   */
  static readonly dash: CommentStyle = CommentStyle.make({ prefix: "--" })

  /**
   * Wraps comments for Markdown, HTML, and XML.
   *
   * **Example** (Inspect the html preset)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   *
   * CommentStyle.html.prefix // => "<!--"
   * ```
   *
   * @category constants
   */
  static readonly html: CommentStyle = CommentStyle.make({ prefix: "<!--", suffix: "-->" })

  /**
   * Provides block comments for CSS and the block form of every C-family language.
   *
   * **Example** (Inspect the block preset)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   *
   * CommentStyle.block.prefix // => "/*"
   * ```
   *
   * @category constants
   */
  static readonly block: CommentStyle = CommentStyle.make({ prefix: "/*", suffix: "*/" })

  /**
   * Every preset, in the order a reader would expect: line styles first,
   * then wrapped.
   *
   * **Details**
   *
   * A grouped static over variants of one concept that live in one module
   * and reach nothing heavier than each other — nothing sits behind a preset
   * but a two-field object, so this is not the namespace-object hazard.
   *
   * **Example** (Count the built-in styles)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   *
   * CommentStyle.presets.length // => 6
   * ```
   *
   * @category constants
   */
  static readonly presets: ReadonlyArray<CommentStyle> = [
    CommentStyle.hash,
    CommentStyle.slash,
    CommentStyle.semicolon,
    CommentStyle.dash,
    CommentStyle.html,
    CommentStyle.block
  ]

  /**
   * A stable string identity, for keying a lookup table.
   *
   * **Details**
   *
   * The `NUL` separator is not cosmetic: without it `{ prefix: "ab" }`
   * and `{ prefix: "a", suffix: "b" }` would produce the same id and two
   * genuinely different styles would collide in a lookup table. `NUL`
   * cannot occur in a delimiter, because delimiters exclude control characters,
   * so the encoding is unambiguous.
   *
   * **Example** (Inspect the collision-safe identity)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   *
   * CommentStyle.hash.id === "#\u0000" // => true
   * ```
   *
   * @category getters
   */
  get id(): string {
    return O.match(O.fromUndefinedOr(this.suffix), {
      onNone: () => `${this.prefix}\u0000`,
      onSome: (suffix) => `${this.prefix}\u0000${suffix}`
    })
  }

  /**
   * True when the style wraps its content, i.e. it carries a suffix.
   *
   * **Example** (Distinguish wrapped comments)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   *
   * CommentStyle.html.isWrapped // => true
   * CommentStyle.hash.isWrapped // => false
   * ```
   *
   * @category predicates
   */
  get isWrapped(): boolean {
    return P.isNotUndefined(this.suffix)
  }

  /**
   * Decodes a comment style into a `Result`.
   *
   * **Example** (Decode a comment style)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   *
   * Result.isSuccess(CommentStyle.decodeResult({ prefix: "#" })) // => true
   * ```
   *
   * @category converting
   */
  static readonly decodeResult = S.decodeResult(CommentStyle)

  /**
   * Comment out one line of text in this style.
   *
   * **Details**
   *
   * One space separates the prefix from the text and, for a wrapped style,
   * the text from the suffix. Every marker a `SectionDialect` renders goes
   * through this spelling, so a marker's comment shell is written in one place.
   *
   * **Example** (Comment out a line)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   *
   * CommentStyle.html.comment("generated") // => "<!-- generated -->"
   * CommentStyle.hash.comment("generated") // => "# generated"
   * ```
   *
   * @category formatting
   */
  comment(text: string): string {
    return O.match(O.fromUndefinedOr(this.suffix), {
      onNone: () => `${this.prefix} ${text}`,
      onSome: (suffix) => `${this.prefix} ${text} ${suffix}`
    })
  }
}

export declare namespace CommentStyle {
  /**
   * `CommentStyle` as it is encoded.
   *
   * @see {@link CommentStyle} for the schema that checks the `prefix` and `suffix` fields
   * @category models
   */
  export interface Encoded {
    readonly prefix: string
    readonly suffix?: string
  }
}
