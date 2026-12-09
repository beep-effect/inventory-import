/**
 * The concrete syntax tree the CST parser builds from the lexer's tokens. A CST node covers its source span exactly, trivia included.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Num from "effect/Number"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./identity.ts"

/**
 * The fifteen categories produced by the YAML CST parser.
 *
 * **When to use**
 *
 * Tell a CST node's category with the kit's guards, `CstNodeType.is.comment(node.type)`, in place of comparing the
 * word by hand.
 *
 * **Example** (Test a node's category)
 *
 * ```ts
 * import { CstNodeType } from "./cst.ts"
 *
 * console.log(CstNodeType.is["block-map"]("block-map")) // true
 * ```
 *
 * @category models
 */
export const CstNodeType = LiteralKit([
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

export declare namespace CstNodeType {
  /**
   * `CstNodeType` as it is encoded.
   *
   * @category models
   */
  export type Encoded =
    | "tag"
    | "anchor"
    | "comment"
    | "document"
    | "directive"
    | "block-map"
    | "block-seq"
    | "flow-map"
    | "flow-seq"
    | "block-scalar"
    | "flow-scalar"
    | "alias"
    | "whitespace"
    | "newline"
    | "error"
}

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
type CstNodeFields = typeof CstNodeFields.Type

interface RecursiveCstNode extends CstNodeFields {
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
  children: S.suspend((): S.Codec<RecursiveCstNode, CstNode.Encoded> => CstNode).pipe(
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

export declare namespace CstNode {
  /**
   * `CstNode` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly length: number
    readonly offset: number
    readonly type: CstNodeType.Encoded
    readonly source: string
    readonly children?: ReadonlyArray<CstNode.Encoded>
  }
}

/**
 * The ordered children of a CST node, none for a leaf.
 *
 * **When to use**
 *
 * Read a node's children wherever a leaf and a container are walked alike.
 *
 * **Details**
 *
 * A leaf node carries no `children` key; this reads that as no children, so a
 * walk over a leaf visits nothing.
 *
 * **Example** (Read a leaf's children)
 *
 * ```ts
 * import { childrenOf } from "./cst.ts"
 *
 * console.log(childrenOf({ type: "comment", source: "# a", offset: 0, length: 3 }).length) // 0
 * ```
 *
 * @category accessors
 */
export const childrenOf = (node: CstNode): ReadonlyArray<CstNode> =>
  P.isUndefined(node.children) ? A.empty() : node.children

/**
 * Whether a source span covers at least one character: a CST node, a YAML
 * node or a token whose `length` is above zero.
 *
 * **Details**
 *
 * A span's `length` is a count of source characters, never a collection, so
 * the test reads it as a number.
 *
 * **Example** (Tell a synthetic node from a written one)
 *
 * ```ts
 * import { hasWidth } from "./cst.ts"
 *
 * console.log(hasWidth({ offset: 3, length: 0 }), hasWidth({ offset: 3, length: 2 })) // false true
 * ```
 *
 * @category predicates
 */
export const hasWidth = (span: { readonly length: number }): boolean => Num.isGreaterThan(span.length, 0)
