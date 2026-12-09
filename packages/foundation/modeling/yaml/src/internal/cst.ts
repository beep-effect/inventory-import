/**
 * The concrete syntax tree the CST parser builds from the lexer's tokens. A CST node covers its source span exactly, trivia included.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./identity.ts"

const CstNodeType = LiteralKit([
  "document",
  "directive",
  "comment",
  "block-map",
  "block-seq",
  "flow-map",
  "flow-seq",
  "block-scalar",
  "flow-scalar",
  "alias",
  "anchor",
  "tag",
  "whitespace",
  "newline",
  "error"
]).pipe($I.annotate("CstNodeType", { description: "The fifteen categories produced by the YAML CST parser." }))

/**
 * @category type-level
 */
export type CstNodeType = typeof CstNodeType.Type

const CstNodeFields = S.Struct({
  type: CstNodeType.pipe(S.annotateKey({ description: "Syntactic category of the raw node." })),
  source: S.String.pipe(
    S.annotateKey({
      description: "Uninterpreted source slice, including structural punctuation."
    })
  ),
  offset: S.Finite.pipe(S.annotateKey({ description: "Zero-based UTF-16 offset in the input source." })),
  length: S.Finite.pipe(S.annotateKey({ description: "Length of the source slice in UTF-16 code units." }))
}).pipe($I.annotate("CstNodeFields", { description: "Non-recursive fields of a concrete syntax node." }))

type RecursiveCstNode = typeof CstNodeFields.Type & {
  readonly children?: ReadonlyArray<RecursiveCstNode>
}

/**
 * Recursive raw syntax node codec, retaining child source spans.
 *
 * **Example** (Validate a nested raw node)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { CstNode } from "./cst.ts"
 * console.log(S.is(CstNode)({ type: "document", source: "", offset: 0, length: 0, children: [] })) // true
 * ```
 *
 * @category schemas
 */
export const CstNode = S.Struct({
  ...CstNodeFields.fields,
  children: S.suspend((): S.Codec<RecursiveCstNode> => CstNode).pipe(
    S.Array,
    S.optionalKey,
    S.annotateKey({ description: "Ordered raw children of a container; absent on leaf nodes." })
  )
}).pipe($I.annotate("CstNode", { description: "Recursive concrete syntax tree preserving every raw source span." }))

/**
 * A single YAML CST node: its type, raw source slice, span, and optional
 * recursive children. No interpretation occurs at the CST level — `true` is
 * still the string `"true"`.
 *
 * @category type-level
 */
export type CstNode = typeof CstNode.Type
