/**
 * The lexer's raw token: its kind, its text and its position. A token's offset and length cover its text in the source exactly.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./identity.ts"

/**
 * Lexical categories shared by raw and public YAML tokens.
 *
 * **Details**
 *
 * The 22 token kinds produced by the YAML lexer.
 *
 * **Example** (Validate lexer token kinds)
 *
 * ```ts
 * import { YamlTokenKind } from "./token.ts"
 * import * as S from "effect/Schema"
 *
 * S.is(YamlTokenKind)("Scalar") // => true
 * ```
 *
 * @see {@link YamlTokenKind.Encoded} for the input alternatives including `"Tag"` and `"Anchor"`
 * @category models
 */
export const YamlTokenKind = LiteralKit([
  "DocumentStart",
  "DocumentEnd",
  "Directive",
  "Tag",
  "Anchor",
  "Alias",
  "Scalar",
  "BlockMapStart",
  "BlockMapKey",
  "BlockMapValue",
  "BlockSeqStart",
  "BlockSeqEntry",
  "FlowMapStart",
  "FlowMapEnd",
  "FlowSeqStart",
  "FlowSeqEnd",
  "FlowSeparator",
  "Newline",
  "Whitespace",
  "Comment",
  "ByteOrderMark",
  "Error"
]).pipe($I.annotate("YamlTokenKind", { description: "Lexical categories shared by raw and public YAML tokens." }))
export type YamlTokenKind = typeof YamlTokenKind.Type

export declare namespace YamlTokenKind {
  /**
   * `YamlTokenKind` as it is encoded.
   *
   * @see {@link YamlTokenKind} for the schema that distinguishes the cases including `"Tag"` and `"Anchor"`
   * @category models
   */
  export type Encoded =
    | "Tag"
    | "Anchor"
    | "Comment"
    | "Directive"
    | "Alias"
    | "Whitespace"
    | "Newline"
    | "Error"
    | "DocumentStart"
    | "DocumentEnd"
    | "Scalar"
    | "BlockMapStart"
    | "BlockMapKey"
    | "BlockMapValue"
    | "BlockSeqStart"
    | "BlockSeqEntry"
    | "FlowMapStart"
    | "FlowMapEnd"
    | "FlowSeqStart"
    | "FlowSeqEnd"
    | "FlowSeparator"
    | "ByteOrderMark"
}

/**
 * The change in flow-collection depth a token of the given kind makes.
 *
 * **Details**
 *
 * A flow map or sequence start opens one level, its end closes one, and every other kind leaves the depth unchanged.
 *
 * **Example** (Track flow depth across token kinds)
 *
 * ```ts
 * import { flowDepthDelta } from "./token.ts"
 *
 * flowDepthDelta("FlowSeqStart") // => 1
 * flowDepthDelta("FlowMapEnd") // => -1
 * flowDepthDelta("Scalar") // => 0
 * ```
 *
 * @category getters
 */
export const flowDepthDelta = (kind: YamlTokenKind): number => {
  if (kind === "FlowMapStart" || kind === "FlowSeqStart") return 1
  return kind === "FlowMapEnd" || kind === "FlowSeqEnd" ? -1 : 0
}

/**
 * Raw lexer token payload, constructed without per-token decoding.
 *
 * **Details**
 *
 * The plain record shape of a lexer token, read on the lexer's hot path.
 * A lexer payload with a processed value and zero-based source coordinates.
 *
 * Quoted scalar values omit their quotes and decode escapes. Offsets and lengths
 * count UTF-16 code units. CR, LF and CRLF each end one line; synthetic start
 * markers record construct indentation in their column.
 *
 * **Example** (Validate a processed scalar token)
 *
 * ```ts
 * import { YamlToken } from "./token.ts"
 * import * as S from "effect/Schema"
 *
 * const token = { kind: "Scalar", value: "hello", offset: 0, length: 5, line: 0, column: 0 }
 * S.is(YamlToken)(token) // => true
 * ```
 *
 * @see {@link YamlToken.Encoded} for fields such as `kind` and `value`
 * @category models
 */
export class YamlToken extends S.Opaque<YamlToken, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: YamlTokenKind.pipe(S.annotateKey({ description: "Lexical category assigned by the scanner." })),
    value: S.String.pipe(
      S.annotateKey({
        description: "Processed token value; quoted scalars omit quotes and decode escapes."
      })
    ),
    offset: S.Finite.pipe(S.annotateKey({ description: "Zero-based source offset in UTF-16 code units." })),
    length: S.Finite.pipe(S.annotateKey({ description: "Raw source span length in UTF-16 code units." })),
    line: S.Finite.pipe(S.annotateKey({ description: "Zero-based source line; CR, LF and CRLF each end one line." })),
    column: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based source column, or construct indentation on synthetic start markers."
      })
    )
  }).pipe(
    $I.annotate("RawYamlToken", { description: "Raw lexer token payload, constructed without per-token decoding." })
  )
) {}

export declare namespace YamlToken {
  /**
   * `YamlToken` as it is encoded.
   *
   * @see {@link YamlToken} for the schema that checks fields such as `kind` and `value`
   * @category models
   */
  export interface Encoded {
    readonly kind: YamlTokenKind.Encoded
    readonly value: string
    readonly offset: number
    readonly length: number
    readonly line: number
    readonly column: number
  }
}

export declare namespace YamlToken {
  /**
   * The structural token the lexer emits on its hot path — the
   * {@link YamlToken} fields without the nominal brand, so each token is a
   * plain record built without per-token decoding.
   *
   * @category models
   */
  export type Data = S.Struct.Type<typeof YamlToken.fields>
}
