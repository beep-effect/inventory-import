/**
 * Internal trusted node brand constructor for the parser materialization pass.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { defect } from "@beep/utils/Defect"

import type {
  MarkdownNode,
  MdxJsxAttributeContent,
  MdxJsxAttributeValueExpression,
  Point,
  Position
} from "../MarkdownNode.ts"
import { $I } from "./identity.ts"

class TrustedNodeBrandError extends S.TaggedError<TrustedNodeBrandError, { readonly brand: unique symbol }>(
  $I.id("TrustedNodeBrandError")
)(
  "TrustedNodeBrandError",
  {
    message: S.String.pipe(
      S.annotateKey({
        description: "Diagnostic message describing the broken brand predicate invariant."
      })
    )
  },
  {
    description: "An internal parser defect raised if the trustedNode brand predicate ever returned false."
  }
) {}

/**
 * Any value of the node vocabulary: a tree node, a JSX attribute carrier, a
 * {@link Position} or a {@link Point}.
 *
 * @category models
 */
export type NodeValue = MarkdownNode | MdxJsxAttributeContent | MdxJsxAttributeValueExpression | Position | Point

/**
 * The plain shape of a node value: the same fields without the nominal
 * brand, distributed over unions.
 *
 * @category models
 */
export type TrustedFields<N extends NodeValue> = N extends unknown
  ? { readonly [K in keyof N as K extends "brand" ? never : K]: N[K] }
  : never

const isBrandedNode = <N extends NodeValue>(_fields: unknown): _fields is N => true

/**
 * Stamp the node brand on a plain value the parser built, without walking or
 * copying it.
 *
 * **Details**
 *
 * The parser's single checked admission: materialization builds every
 * node, position and point as a plain typed value through this constructor,
 * and the public entry point admits the finished tree once (`Root.make` in
 * `Markdown.parseResult`). A per-node `make` would re-walk every descendant
 * (struct `make` copies its input), which costs O(n·depth). Internal only:
 * public callers construct with `X.make`.
 *
 * **Gotchas**
 *
 * Nothing is checked here. A value built through this constructor is only
 * trustworthy once the tree that contains it has been admitted; never hand
 * one to a caller before that.
 *
 * **Example** (Build a plain text node)
 *
 * ```ts
 * import { Position, Text } from "@beep/markdown/MarkdownNode";
 * import { trustedNode } from "./nodes.ts";
 *
 * const text = trustedNode<Text>({ type: "text", value: "hi", position: Position.synthetic });
 * void Text.make(text).value
 * ```
 *
 * @category constructors
 */
export const trustedNode = <N extends NodeValue>(fields: TrustedFields<N>): N => {
  if (isBrandedNode<N>(fields)) {
    return fields
  }
  return defect(TrustedNodeBrandError.make({ message: "trustedNode brand predicate never returns false" }))
}
