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
 * console.log(S.is(YamlTokenKind)("Scalar")) // true
 * ```
 *
 * @category schemas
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
 * console.log(flowDepthDelta("FlowSeqStart")) // 1
 * console.log(flowDepthDelta("FlowMapEnd")) // -1
 * console.log(flowDepthDelta("Scalar")) // 0
 * ```
 *
 * @category utilities
 */
export const flowDepthDelta = (kind: YamlTokenKind): number => {
  if (kind === "FlowMapStart" || kind === "FlowSeqStart") return 1
  return kind === "FlowMapEnd" || kind === "FlowSeqEnd" ? -1 : 0
}

/**
 * The plain record shape of a lexer token, read on the lexer's hot path.
 *
 * Raw lexer token payload, constructed without per-token decoding.
 *
 * **Details**
 *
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
 * console.log(S.is(YamlToken)(token)) // true
 * ```
 *
 * @category schemas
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

/**
 * The plain record shape of a lexer token, read on the lexer's hot path.
 *
 * **Example** (Type a lexer token)
 *
 * ```ts
 * import { lexAll } from "./lexer.ts"
 * import type { YamlToken } from "./token.ts"
 *
 * const tokens: ReadonlyArray<YamlToken.Data> = lexAll("a: 1")
 * console.log(tokens[0]?.kind)
 * ```
 *
 * @category type-level
 */
export declare namespace YamlToken {
  /**
   * The structural token the lexer emits on its hot path — the
   * {@link YamlToken} fields without the nominal brand, so each token is a
   * plain record built without per-token decoding.
   *
   * @category type-level
   */
  export type Data = S.Struct.Type<typeof YamlToken.fields>
}
