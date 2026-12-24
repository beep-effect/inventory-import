/**
 * The structured diagnostic concept: MarkdownDiagnostic and the
 * error-code literal union.
 *
 * **Details**
 *
 * Cycle firewall: the internal engine emits raw `RawDiagnostic` records
 * (`code`, `message`, `offset`, `length`; carriers); this
 * module materializes them into MarkdownDiagnostic, deriving
 * `line`/`character` from `offset` against the source text. The dependency
 * edge runs from the public modules to the engine only (toml
 * TomlDiagnostic precedent).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { MarkdownParseErrorCodeRaw } from "./internal/carriers.ts"
import { $I } from "./internal/identity.ts"

/**
 * Error codes `Markdown.parse`/`MarkdownDocument.parse` can fail with. Currently exactly one, `"NestingDepthExceeded"`, the hardening-guard trip; the union may widen as new fatal conditions are identified.
 *
 * @see {@link MarkdownParseErrorCode.Encoded} for the `"NestingDepthExceeded"` input for MarkdownParseErrorCode
 * @category models
 
 */
export const MarkdownParseErrorCode = MarkdownParseErrorCodeRaw.pipe(
  $I.annotate("MarkdownParseErrorCode", {
    description:
      'Error codes `Markdown.parse`/`MarkdownDocument.parse` can fail with. Currently exactly one, `"NestingDepthExceeded"`, the hardening-guard trip; the union may widen as new fatal conditions are identified.'
  })
)

export type MarkdownParseErrorCode = typeof MarkdownParseErrorCode.Type

export declare namespace MarkdownParseErrorCode {
  /**
   * The encoded form accepted by `MarkdownParseErrorCode`.
   *
   * @see {@link MarkdownParseErrorCode} for the schema that checks the `"NestingDepthExceeded"` input for MarkdownParseErrorCode
   * @category models
   */
  export type Encoded = "NestingDepthExceeded"
}

/**
 * One structured diagnostic: its (MarkdownParseErrorCode:type), a human-readable `message`, and its exact position (`offset`/`length`, plus zero-based `line`/`character`).
 *
 * @see {@link MarkdownDiagnostic.Encoded} for fields such as `code` and `message`
 * @see {@link MarkdownParseErrorCode} for the fatal conditions the code can identify
 * @category models
 
 */
export class MarkdownDiagnostic extends S.Opaque<MarkdownDiagnostic, { readonly brand: unique symbol }>()(
  S.Struct({
    code: MarkdownParseErrorCode.pipe(
      S.annotateKey({
        description: "Fatal condition identifier, currently `NestingDepthExceeded` for a nesting guard violation"
      })
    ),
    message: S.String.pipe(
      S.annotateKey({
        description: "Human-readable explanation of the reported condition"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based UTF-16 source offset of the reported condition"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description: "Extent of the reported source span in UTF-16 code units; nesting guard violations use zero"
      })
    ),
    line: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based source line containing the reported offset, counting CRLF as one line break"
      })
    ),
    character: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based UTF-16 position within the source line at the reported offset"
      })
    )
  }).pipe(
    $I.annotate("MarkdownDiagnostic", {
      description:
        "One structured diagnostic: its (MarkdownParseErrorCode:type), a human-readable `message`, and its exact position (`offset`/`length`, plus zero-based `line`/`character`)."
    })
  )
) {
  /**
   * Materialize an engine record, deriving zero-based `line`/`character`
   * from `offset` against the source text.
   *
   * **Details**
   *
   * Advanced — the parse entry points call this for you.
   *
   * @category constructors
   */
  static readonly fromRaw: {
    /**
     * Data-first: pass the source text and raw engine diagnostic together.
     *
     * **Example** (Locate an engine diagnostic after a CRLF line break)
     *
     * ```ts
     * import { MarkdownDiagnostic } from "@beep/markdown/MarkdownDiagnostic"
     *
     * const diagnostic = MarkdownDiagnostic.fromRaw("a\r\nbc", {
     *   code: "NestingDepthExceeded",
     *   message: "Maximum nesting depth exceeded",
     *   offset: 4,
     *   length: 0
     * })
     * void diagnostic.line
     * void diagnostic.character
     * ```
     */
    (
      source: string,
      raw: {
        readonly code: MarkdownParseErrorCode
        readonly message: string
        readonly offset: number
        readonly length: number
      }
    ): MarkdownDiagnostic
    /**
     * Data-last: supply the raw engine diagnostic first for use in a pipe.
     *
     * **Example** (Pipe source text into diagnostic materialization)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { MarkdownDiagnostic } from "@beep/markdown/MarkdownDiagnostic"
     *
     * const diagnostic = pipe(
     *   "a\r\nbc",
     *   MarkdownDiagnostic.fromRaw({
     *     code: "NestingDepthExceeded",
     *     message: "Maximum nesting depth exceeded",
     *     offset: 4,
     *     length: 0
     *   })
     * )
     * void diagnostic.line
     * ```
     */
    (raw: {
      readonly code: MarkdownParseErrorCode
      readonly message: string
      readonly offset: number
      readonly length: number
    }): (source: string) => MarkdownDiagnostic
  } = dual(
    2,
    (
      source: string,
      raw: {
        readonly code: MarkdownParseErrorCode
        readonly message: string
        readonly offset: number
        readonly length: number
      }
    ): MarkdownDiagnostic => {
      const { line, character } = lineChar(source, raw.offset)
      return MarkdownDiagnostic.make({
        code: raw.code,
        message: raw.message,
        offset: raw.offset,
        length: raw.length,
        line,
        character
      })
    }
  )
}

export declare namespace MarkdownDiagnostic {
  /**
   * The encoded form accepted by `MarkdownDiagnostic`.
   *
   * @see {@link MarkdownDiagnostic} for the schema that checks fields such as `code` and `message`
   * @category models
   */
  export interface Encoded {
    readonly code: MarkdownParseErrorCode.Encoded
    readonly message: string
    readonly offset: number
    readonly length: number
    readonly line: number
    readonly character: number
  }
}

/**
 * Compute the zero-based line/character position of `offset` within `text`.
 * Recognizes `\n`, `\r` and `\r\n` as line breaks; a CRLF pair counts as a
 * single newline (toml `TomlDiagnostic` precedent — kept independent of
 * `lineIndex`, which answers a different, one-based question
 * for AST positions).
 */
const lineChar: {
  (text: string, offset: number): { readonly line: number; readonly character: number }
  (offset: number): (text: string) => { readonly line: number; readonly character: number }
} = dual(2, (text: string, offset: number): { readonly line: number; readonly character: number } => {
  const limit = Math.min(offset, text.length)
  // Both code units of a CRLF must precede the offset before the line
  // advances, so a CR whose LF sits at the offset is left uncounted.
  const straddlesCrlf = limit > 0 && Str.slice(limit - 1, limit + 1)(text) === "\r\n"
  const prefix = Str.slice(0, straddlesCrlf ? limit - 1 : limit)(text)
  const matches = A.fromIterable(Str.matchAll(/\r\n|\r|\n/g)(prefix))
  const line = A.length(matches)
  const lineStart = A.matchRight(matches, {
    onEmpty: () => 0,
    onNonEmpty: (_init, last) => (P.isNumber(last.index) ? last.index : 0) + last[0].length
  })
  return { line, character: offset - lineStart }
})
