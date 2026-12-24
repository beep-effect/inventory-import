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
 * Tell a CST node's category with the kit's guards, `CstNodeType.is.Comment(node.type)`, in place of comparing the
 * word by hand.
 *
 * **Example** (Test a node's category)
 *
 * ```ts
 * import { CstNodeType } from "./cst.ts"
 *
 * CstNodeType.is["BlockMap"]("BlockMap") // => true
 * ```
 *
 * @see {@link CstNodeType.Encoded} for the input alternatives including `"Tag"` and `"Anchor"`
 * @category models
 */
export const CstNodeType = LiteralKit([
  "Document",
  "Directive",
  "Comment",
  "BlockMap",
  "BlockSeq",
  "FlowMap",
  "FlowSeq",
  "BlockScalar",
  "FlowScalar",
  "Alias",
  "Anchor",
  "Tag",
  "Whitespace",
  "Newline",
  "Error"
]).pipe($I.annotate("CstNodeType", { description: "The fifteen categories produced by the YAML CST parser." }))

export type CstNodeType = typeof CstNodeType.Type

export declare namespace CstNodeType {
  /**
   * `CstNodeType` as it is encoded.
   *
   * @see {@link CstNodeType} for the schema that distinguishes the cases including `"Tag"` and `"Anchor"`
   * @category models
   */
  export type Encoded =
    | "Tag"
    | "Anchor"
    | "Comment"
    | "Document"
    | "Directive"
    | "BlockMap"
    | "BlockSeq"
    | "FlowMap"
    | "FlowSeq"
    | "BlockScalar"
    | "FlowScalar"
    | "Alias"
    | "Whitespace"
    | "Newline"
    | "Error"
}

const cstNodeFields = {
  type: CstNodeType.pipe(S.annotateKey({ description: "Syntactic category of the raw node." })),
  source: S.String.pipe(
    S.annotateKey({
      description: "Uninterpreted source slice, including structural punctuation."
    })
  ),
  offset: S.Finite.pipe(S.annotateKey({ description: "Zero-based UTF-16 offset in the input source." })),
  length: S.Finite.pipe(S.annotateKey({ description: "Length of the source slice in UTF-16 code units." }))
}

/**
 * Recursive concrete syntax tree preserving every raw source span.
 *
 * **Details**
 *
 * Recursive raw syntax node codec, retaining child source spans.
 *
 * **Example** (Validate a nested raw node)
 *
 * ```ts
 * import { CstNode } from "./cst.ts"
 * CstNode.is(CstNode.make({ type: "Document", source: "", offset: 0, length: 0, children: [] })) // => true
 * ```
 *
 * @see {@link CstNode.Encoded} for fields such as `length` and `offset`
 * @category models
 */
export class CstNode extends S.Class<CstNode, { readonly brand: unique symbol }>($I.id("CstNode"))(
  {
    ...cstNodeFields,
    children: S.suspend((): S.Codec<CstNode, CstNode.Encoded> => CstNode).pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({ description: "Ordered raw children of a container; absent on leaf nodes." })
    )
  },
  { description: "Recursive concrete syntax tree preserving every raw source span." }
) {
  /** Checks whether an unknown value is a CST node. */
  static readonly is = S.is(this)
}

export declare namespace CstNode {
  /**
   * `CstNode` as it is encoded.
   *
   * @see {@link CstNode} for the schema that checks fields such as `length` and `offset`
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
 * import { childrenOf, CstNode } from "./cst.ts"
 *
 * childrenOf(CstNode.make({ type: "Comment", source: "# a", offset: 0, length: 3 })).length // => 0
 * ```
 *
 * @category getters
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
 * hasWidth({ length: 0 }) // => false
 * hasWidth({ length: 2 }) // => true
 * ```
 *
 * @category predicates
 */
export const hasWidth = (span: { readonly length: number }): boolean => Num.isGreaterThan(span.length, 0)
