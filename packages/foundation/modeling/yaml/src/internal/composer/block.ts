/**
 * Composes block mappings and block sequences from the CST into YAML AST nodes. Every node keeps the offset and length of its source span, which the lint rules and the editor read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual, pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as MutableHashSet from "effect/MutableHashSet"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { defect } from "@beep/utils/Defect"
import * as O from "@beep/utils/Option"

import type { YamlErrorCode } from "../../YamlDiagnostic.schema.ts"
import { YamlAlias, YamlMap, YamlNode, YamlPair, YamlScalar, YamlSeq } from "../../YamlNode.ts"
import { RawDiagnostic } from "../../YamlRawDocument.schema.ts"
import type { Buffer } from "../buffer.ts"
import { childrenOf, hasWidth } from "../cst.ts"
import { CstNode } from "../cst.ts"
import { CstNodeType } from "../cst.ts"
import { $I } from "../identity.ts"
import { isBlank, scalarText, trimmed, trimmedEnd } from "../text.ts"
import { checkAnchorOnAlias, getAnchorName, makeAlias, registerAnchor, registerMetaAnchor } from "./anchors.ts"
import {
  CommentFields,
  EscapedComment,
  PendingComment,
  blankAboveIsKeepChompContent,
  columnAt,
  hasBlankLineAbove,
  isAfterIndicatorOnly,
  isOwnLineAt,
  joinComments,
  joinPendingComments,
  lastNonBlankBefore,
  leadingCommentFields,
  lineBreakBefore,
  rawCommentText,
  sameLineSpan,
  withCommentFields
} from "./comments.ts"
import {
  blockMapStartsWithValueSep,
  classifyPlainNumeric,
  collectMultilineKey,
  collectMultilinePlainScalar,
  findFirstContent,
  findLastContent,
  findNextContentInList,
  findNextSignificantChild,
  findValueSepOffset,
  getScalarStyle,
  hasValueSepAfterInList,
  hasValueSepBetween,
  hasValueSepThroughPlainScalars,
  makeScalar,
  plainScalarWithMeta,
  resolveScalar,
  scalarWithMeta,
  scanWhile,
  shouldPreserveRaw
} from "./scalars.ts"
import type { ComposerState } from "./state.ts"
import {
  NodeMeta,
  enterNesting,
  exitNesting,
  hasMeta,
  hasNonWhitespaceBeforeOnLine,
  lineCol,
  lineIndentColumn,
  recordPendingTag,
  reportUnexpectedContent,
  sameLine
} from "./state.ts"

class ComposerInvariantFailure extends S.TaggedError<ComposerInvariantFailure, { readonly brand: unique symbol }>(
  $I.id("ComposerInvariantFailure")
)(
  "ComposerInvariantFailure",
  {
    message: S.String.pipe(
      S.annotateKey({
        description: "The composer invariant that the scanned block children broke."
      })
    )
  },
  {
    description: "A defect raised when the block composer meets a shape its own scan ruled out."
  }
) {}

const isYamlAlias = S.is(YamlAlias)
const isYamlScalar = S.is(YamlScalar)

/**
 * Records a fatal diagnostic before a second property overwrites its pending slot.
 *
 * **Example** (Reject a second scalar anchor)
 *
 * ```ts
 * import { CstNode } from "../cst.ts"
 * import { ParseOptionsInput } from "../options.ts"
 * import { NodeMeta } from "./state.ts"
 * import { validatePendingProperty } from "./block.ts"
 * import { createState } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 *
 * const state = createState("&a &b value", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * validatePendingProperty(CstNode.make({ type: "Anchor", source: "&b", offset: 3, length: 2 }), NodeMeta.make({ anchor: "a" }), state)
 * state.errors.items()[0]?.code // => "UnexpectedToken"
 * ```
 *
 * @category programs
 */
export function validatePendingProperty(
  ...[child, meta, state]: [child: CstNode, meta: NodeMeta, state: ComposerState]
): void {
  if (
    (CstNodeType.is.Anchor(child.type) && P.isNotUndefined(meta.anchor)) ||
    (CstNodeType.is.Tag(child.type) && P.isNotUndefined(meta.tag))
  ) {
    state.errors.push(
      RawDiagnostic.make({
        code: "UnexpectedToken",
        message: `Node cannot have two ${CstNodeType.is.Anchor(child.type) ? "anchor" : "tag"} declarations`,
        offset: child.offset,
        length: child.length
      })
    )
  }
}

/**
 * Compose a block map from its CST children, with an optional external first key.
 *
 * **Details**
 *
 * CST pattern for `a: 1, b: true`:
 *   `[flow-scalar("a"), block-map(children: [":"," ","1","\\n","b",":"," ","true"])]`
 *
 * The first key is external (sibling before block-map in document/parent).
 * Subsequent keys are inside the block-map children.
 *
 * **Example** (Compose an empty anchored mapping)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { composeBlockMap } from "./block.ts"
 * import { createState, NodeMeta } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 * import { CstNode } from "../cst.ts"
 *
 * const state = createState("", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const source: CstNode = CstNode.make({ type: "BlockMap", source: "", offset: 0, length: 0 })
 * const map = composeBlockMap(source, state, undefined, NodeMeta.make({ anchor: "config" }))
 * const summary = `${map.style}:${map.items.length}:${map.anchor}` // => "block:0:config"
 * ```
 *
 * @category converting
 */
export const composeBlockMap: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Compose an empty anchored mapping in a pipe)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeBlockMap } from "./block.ts"
   * import { createState, NodeMeta } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { CstNode } from "../cst.ts"
   * import { pipe } from "effect/Function"
   *
   * const state = createState("", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const source: CstNode = CstNode.make({ type: "BlockMap", source: "", offset: 0, length: 0 })
   * const map = pipe(source, composeBlockMap(state, undefined, NodeMeta.make({ anchor: "config" })))
   * const summary = `${map.style}:${map.items.length}:${map.anchor}` // => "block:0:config"
   * ```
   */
  (state: ComposerState, externalFirstKey?: YamlNode, meta?: NodeMeta): (blockMapCst: CstNode) => YamlMap
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Compose an empty anchored mapping)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeBlockMap } from "./block.ts"
   * import { createState, NodeMeta } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { CstNode } from "../cst.ts"
   *
   * const state = createState("", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const source: CstNode = CstNode.make({ type: "BlockMap", source: "", offset: 0, length: 0 })
   * const map = composeBlockMap(source, state, undefined, NodeMeta.make({ anchor: "config" }))
   * const summary = `${map.style}:${map.items.length}:${map.anchor}` // => "block:0:config"
   * ```
   */
  (blockMapCst: CstNode, state: ComposerState, externalFirstKey?: YamlNode, meta?: NodeMeta): YamlMap
} = dual(
  (args) => P.hasProperty(args[0], "source"),
  (blockMapCst: CstNode, state: ComposerState, externalFirstKey?: YamlNode, meta?: NodeMeta): YamlMap => {
    if (!enterNesting(state, blockMapCst)) {
      return YamlMap.make({
        items: [],
        style: "block",
        offset: blockMapCst.offset,
        length: blockMapCst.length
      })
    }
    const parsed = composeBlockMapInner({ blockMapCst, state, externalFirstKey, meta })
    exitNesting(state)
    return parsed
  }
)

const composeBlockMapInner = ({
  blockMapCst,
  state,
  externalFirstKey,
  meta
}: {
  readonly blockMapCst: CstNode
  readonly state: ComposerState
  readonly externalFirstKey: YamlNode | undefined
  readonly meta: NodeMeta | undefined
}): YamlMap => {
  const children = childrenOf(blockMapCst)
  const pairs: YamlPair[] = []

  const extKeyOffset = externalFirstKey?.offset
  const extKeyCol = P.isNotUndefined(extKeyOffset) ? lineIndentColumn(state.text, extKeyOffset) : undefined
  const items = flattenBlockMapChildren(children, state, extKeyCol, extKeyOffset)

  if (P.isNotUndefined(externalFirstKey)) {
    items.unshift(SemanticKey.make({ kind: "Key", node: externalFirstKey }))
  }

  const trailingComment = buildPairs(items, pairs, state.text, state.escapedComments)

  if (state.options.uniqueKeys) checkDuplicateKeys(pairs, state)
  checkMultilineImplicitKeys(pairs, state)

  const offset = P.isUndefined(externalFirstKey) ? blockMapCst.offset : externalFirstKey.offset
  const end = trimDisownedTrailingComments(
    state.text,
    offset,
    blockMapCst.offset + blockMapCst.length,
    state.escapedComments.items()
  )
  const length = end - offset

  return finishBlockMap(pairs, trailingComment, meta, state, offset, length)
}

const finishBlockMap: {
  (
    trailingComment: string | undefined,
    meta: NodeMeta | undefined,
    state: ComposerState,
    offset: number,
    length: number
  ): (pairs: Array<YamlPair>) => YamlMap
  (
    pairs: Array<YamlPair>,
    trailingComment: string | undefined,
    meta: NodeMeta | undefined,
    state: ComposerState,
    offset: number,
    length: number
  ): YamlMap
} = dual(
  6,
  (
    pairs: Array<YamlPair>,
    trailingComment: string | undefined,
    meta: NodeMeta | undefined,
    state: ComposerState,
    offset: number,
    length: number
  ): YamlMap => {
    const mapComment = P.isNotUndefined(meta?.comment)
      ? P.isNotUndefined(trailingComment)
        ? `${meta.comment}\n${trailingComment}`
        : meta.comment
      : trailingComment
    const map = YamlMap.make({
      items: pairs,
      style: "block",
      offset,
      length,
      ...O.getSomesStruct({ tag: O.fromUndefinedOr(meta?.tag) }),
      ...O.getSomesStruct({ anchor: O.fromUndefinedOr(meta?.anchor) }),
      ...O.getSomesStruct({ comment: O.fromUndefinedOr(mapComment) })
    })

    registerMetaAnchor(map, meta, state, offset)
    return map
  }
)

const reportMultilineImplicitKey: {
  (state: ComposerState, key: YamlNode): void
  (key: YamlNode): (state: ComposerState) => void
} = dual(2, (state: ComposerState, key: YamlNode): void => {
  const keySource = Str.slice(key.offset, key.offset + key.length)(state.text)
  if (Str.includes("\n")(keySource) || Str.includes("\r")(keySource)) {
    state.errors.push(
      RawDiagnostic.make({
        code: "UnexpectedToken",
        message: "Implicit mapping key must not span multiple lines",
        offset: key.offset,
        length: key.length
      })
    )
  }
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-escaped-comment-channel.md
const trimDisownedTrailingComments: {
  (text: string, offset: number, end: number, disowned: ReadonlyArray<EscapedComment>): number
  (offset: number, end: number, disowned: ReadonlyArray<EscapedComment>): (text: string) => number
} = dual(4, (text: string, offset: number, end: number, disowned: ReadonlyArray<EscapedComment>): number => {
  const cut = cutBeforeDisownedComments(text, offset, end, disowned)
  return cut === end ? end : absorbBlankLinesAbove(text, offset, cut)
})

const lineStartBefore: {
  (text: string, offset: number): number
  (offset: number): (text: string) => number
} = dual(2, (text: string, offset: number): number => lineBreakBefore(text, offset - 1) + 1)

const cutBeforeDisownedComments: {
  (text: string, offset: number, end: number, disowned: ReadonlyArray<EscapedComment>): number
  (offset: number, end: number, disowned: ReadonlyArray<EscapedComment>): (text: string) => number
} = dual(4, (text: string, offset: number, end: number, disowned: ReadonlyArray<EscapedComment>): number => {
  let cut = end
  for (const ec of disowned) {
    if (ec.offset < offset || ec.offset >= cut) continue
    const lineStart = lineStartBefore(text, ec.offset)
    if (lineStart > offset && lineStart < cut) cut = lineStart
  }
  return cut
})

const blankLineStartBefore: {
  (text: string, offset: number, cut: number): number
  (offset: number, cut: number): (text: string) => number
} = dual(3, (text: string, offset: number, cut: number): number => {
  const prevEnd = text[cut - 1] === "\n" && text[cut - 2] === "\r" ? cut - 2 : cut - 1
  // Search only the prefix before `prevEnd`, as `lineBreakBefore` clamps a negative index to 0:
  // with `prevEnd` 0 the empty prefix yields -1, so the line starts at 0, not 1.
  const prevLineStart = lineBreakBefore(Str.slice(0, prevEnd)(text), prevEnd - 1) + 1
  if (prevLineStart <= offset) return -1
  return isBlank(Str.slice(prevLineStart, prevEnd)(text)) ? prevLineStart : -1
})

const absorbBlankLinesAbove: {
  (text: string, offset: number, start: number): number
  (offset: number, start: number): (text: string) => number
} = dual(3, (text: string, offset: number, start: number): number => {
  let cut = start
  while (cut > offset && (text[cut - 1] === "\n" || text[cut - 1] === "\r")) {
    const prevLineStart = blankLineStartBefore(text, offset, cut)
    if (prevLineStart < 0) break
    cut = prevLineStart
  }
  return cut
})

/**
 * An explicit or external key marker; an empty explicit key omits its node.
 *
 * **Example** (Mark an empty explicit key)
 *
 * ```ts
 * import { SemanticKey } from "./block.ts"
 *
 * const item = SemanticKey.make({ kind: "Key" })
 * item.kind // => "Key"
 * ```
 *
 * @see {@link SemanticKey.Encoded} for the `kind` and `node` fields
 * @category models
 */
export class SemanticKey extends S.Opaque<
  SemanticKey,
  {
    readonly brand: unique symbol
  }
>()(
  S.Struct({
    kind: S.tag("Key").pipe(S.annotateKey({ description: "Explicit or external key marker." })),
    node: YamlNode.pipe(
      S.optionalKey,
      S.annotateKey({ description: "Optional key node; an explicit-key marker may be empty." })
    )
  }).pipe(
    $I.annotate("SemanticKey", {
      description: "An explicit or external key marker; an empty explicit key omits its node."
    })
  )
) {}

export declare namespace SemanticKey {
  /**
   * `SemanticKey` as it is encoded.
   *
   * @see {@link SemanticKey} for the schema that checks the `kind` and `node` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Key"
    readonly node?: YamlScalar.Encoded | YamlAlias.Encoded | YamlMap.Encoded | YamlSeq.Encoded
  }
}

/**
 * A mapping value separator carrying the source offset of its colon.
 *
 * **Details**
 *
 * `closed` marks a flow separator followed directly by the `,` entry
 * separator (`{a: , b}`): the value is empty, so the next entry's key cannot
 * become it.
 *
 * **Example** (Mark a value separator)
 *
 * ```ts
 * import { SemanticValueSep } from "./block.ts"
 *
 * const item = SemanticValueSep.make({ kind: "ValueSep", offset: 4 })
 * item.kind // => "ValueSep"
 * ```
 *
 * @see {@link SemanticValueSep.Encoded} for fields such as `offset` and `kind`
 * @category models
 */
export class SemanticValueSep extends S.Opaque<
  SemanticValueSep,
  {
    readonly brand: unique symbol
  }
>()(
  S.Struct({
    kind: S.tag("ValueSep").pipe(S.annotateKey({ description: "Mapping value separator." })),
    offset: S.Finite.pipe(S.annotateKey({ description: "Source offset of the structural colon." })),
    closed: S.Boolean.pipe(
      S.optionalKey,
      S.annotateKey({
        description: "Whether a flow entry separator directly follows the colon, so the value is empty."
      })
    )
  }).pipe(
    $I.annotate("SemanticValueSep", {
      description: "A mapping value separator carrying the source offset of its colon."
    })
  )
) {}

export declare namespace SemanticValueSep {
  /**
   * `SemanticValueSep` as it is encoded.
   *
   * @see {@link SemanticValueSep} for the schema that checks fields such as `offset` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly offset: number
    readonly kind: "ValueSep"
    readonly closed?: boolean
  }
}

/**
 * A composed content node awaiting pairing.
 *
 * **Example** (Wrap a composed scalar)
 *
 * ```ts
 * import { SemanticNode } from "./block.ts"
 * import { YamlScalar } from "@beep/yaml/YamlNode"
 *
 * const item = SemanticNode.make({ kind: "Node", node: YamlScalar.make({ value: "a", style: "plain", offset: 0, length: 1 }) })
 * item.kind // => "Node"
 * ```
 *
 * @see {@link SemanticNode.Encoded} for the `kind` and `node` fields
 * @category models
 */
export class SemanticNode extends S.Opaque<
  SemanticNode,
  {
    readonly brand: unique symbol
  }
>()(
  S.Struct({
    kind: S.tag("Node").pipe(S.annotateKey({ description: "Composed content node." })),
    node: YamlNode.pipe(S.annotateKey({ description: "Composed YAML node." }))
  }).pipe($I.annotate("SemanticNode", { description: "A composed content node awaiting pairing." }))
) {}

export declare namespace SemanticNode {
  /**
   * `SemanticNode` as it is encoded.
   *
   * @see {@link SemanticNode} for the schema that checks the `kind` and `node` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Node"
    readonly node: YamlNode.Encoded
  }
}

/**
 * A raw comment awaiting attribution, with its source offset.
 *
 * **Example** (Hold a pending comment)
 *
 * ```ts
 * import { SemanticComment } from "./block.ts"
 *
 * const item = SemanticComment.make({ kind: "Comment", comment: " note", offset: 3 })
 * item.kind // => "Comment"
 * ```
 *
 * @see {@link SemanticComment.Encoded} for fields such as `offset` and `comment`
 * @category models
 */
export class SemanticComment extends S.Opaque<
  SemanticComment,
  {
    readonly brand: unique symbol
  }
>()(
  S.Struct({
    kind: S.tag("Comment").pipe(S.annotateKey({ description: "Comment awaiting attribution." })),
    comment: S.String.pipe(S.annotateKey({ description: "Raw post-indicator comment text." })),
    offset: S.Finite.pipe(S.annotateKey({ description: "Source offset of the comment." }))
  }).pipe(
    $I.annotate("SemanticComment", {
      description: "A raw comment awaiting attribution, with its source offset."
    })
  )
) {}

export declare namespace SemanticComment {
  /**
   * `SemanticComment` as it is encoded.
   *
   * @see {@link SemanticComment} for the schema that checks fields such as `offset` and `comment`
   * @category models
   */
  export interface Encoded {
    readonly offset: number
    readonly comment: string
    readonly kind: "Comment"
  }
}

/**
 * The semantic comment item for a `comment` CST node: its raw post-indicator
 * text at the node's offset.
 *
 * **Example** (Wrap a comment node)
 *
 * ```ts
 * import { CstNode } from "../cst.ts"
 * import { commentItem } from "./block.ts"
 *
 * const item = commentItem(CstNode.make({ type: "Comment", source: "# note", offset: 3, length: 6 }))
 * item.comment // => " note"
 * item.offset // => 3
 * ```
 *
 * @category constructors
 */
export const commentItem = (child: CstNode): SemanticComment =>
  SemanticComment.make({
    kind: "Comment",
    comment: rawCommentText(child.source),
    offset: child.offset
  })

/**
 * Composition tokens with kind-specific payloads; explicit keys may be node-less.
 *
 * **Details**
 *
 * Describes the semantic tokens used to pair composed mapping keys and values.
 *
 * Key markers may omit their node for an empty explicit key. Value separators
 * carry a source offset, content tokens carry a YAML node, and comment tokens
 * carry raw comment text and its source offset.
 *
 * {@link SemanticKey} marks a key and {@link SemanticValueSep} separates it from its value.
 * {@link SemanticNode} carries content and {@link SemanticComment} carries a comment.
 *
 * **Example** (Decode a structural value separator)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { SemanticItem } from "./block.ts"
 * import * as S from "effect/Schema"
 *
 * const item = await S.decodeEffect(SemanticItem)({ kind: "ValueSep", offset: 4 }).pipe(Effect.runPromise)
 * item.kind // => "ValueSep"
 * ```
 *
 * @see {@link SemanticItem.Encoded} for the input alternatives including `SemanticKey.Encoded` and `SemanticValueSep.Encoded`
 * @category models
 */
export const SemanticItem = S.Union([SemanticKey, SemanticValueSep, SemanticNode, SemanticComment]).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("SemanticItem", {
    description: "Composition tokens with kind-specific payloads; explicit keys may be node-less."
  })
)

export type SemanticItem = typeof SemanticItem.Type

export declare namespace SemanticItem {
  /**
   * `SemanticItem` as it is encoded.
   *
   * @see {@link SemanticItem} for the schema that distinguishes the cases including `SemanticKey.Encoded` and `SemanticValueSep.Encoded`
   * @category models
   */
  export type Encoded = SemanticKey.Encoded | SemanticValueSep.Encoded | SemanticNode.Encoded | SemanticComment.Encoded
}

const reportSpan: {
  (
    state: ComposerState,
    code: YamlErrorCode,
    message: string,
    span: { readonly offset: number; readonly length: number }
  ): void
  (
    code: YamlErrorCode,
    message: string,
    span: { readonly offset: number; readonly length: number }
  ): (state: ComposerState) => void
} = dual(
  4,
  (
    state: ComposerState,
    code: YamlErrorCode,
    message: string,
    span: { readonly offset: number; readonly length: number }
  ): void =>
    void state.errors.push(
      RawDiagnostic.make({
        code,
        message,
        offset: span.offset,
        length: span.length
      })
    )
)

/**
 * True when a CST node is the whitespace-class punctuation token written as `source`.
 *
 * **Example** (Recognize an explicit-key indicator)
 *
 * ```ts
 * import { CstNode } from "../cst.ts"
 * import { isPunctuationToken } from "./block.ts"
 *
 * isPunctuationToken(CstNode.make({ type: "Whitespace", source: "?", offset: 0, length: 1 }), "?") // => true
 * ```
 *
 * @category predicates
 */
export const isPunctuationToken: {
  /**
   * Data-first: the node and the punctuation it should be, in one call.
   *
   * **Example** (Recognize an explicit-key indicator)
   *
   * ```ts
   * import { CstNode } from "../cst.ts"
   * import { isPunctuationToken } from "./block.ts"
   *
   * isPunctuationToken(CstNode.make({ type: "Whitespace", source: "?", offset: 0, length: 1 }), "?") // => true
   * ```
   */
  (node: CstNode | undefined, source: string): boolean
  /**
   * Data-last: the punctuation first, giving a predicate of the node, for a pipe.
   *
   * **Example** (Recognize an explicit-key indicator in a pipe)
   *
   * ```ts
   * import { CstNode } from "../cst.ts"
   * import { isPunctuationToken } from "./block.ts"
   * import { pipe } from "effect/Function"
   *
   * pipe(CstNode.make({ type: "Whitespace", source: ":", offset: 0, length: 1 }), isPunctuationToken("?")) // => false
   * ```
   */
  (source: string): (node: CstNode | undefined) => boolean
} = dual(
  2,
  (node: CstNode | undefined, source: string): boolean =>
    CstNodeType.is.Whitespace(node?.type) && node.source === source
)

/**
 * True when a CST node is a whitespace-class token whose source is only blank space.
 *
 * **Example** (Recognize a blank whitespace token)
 *
 * ```ts
 * import { CstNode } from "../cst.ts"
 * import { isBlankWhitespaceToken } from "./block.ts"
 *
 * isBlankWhitespaceToken(CstNode.make({ type: "Whitespace", source: "  ", offset: 0, length: 2 })) // => true
 * ```
 *
 * @category predicates
 */
export const isBlankWhitespaceToken = (node: CstNode | undefined): boolean =>
  CstNodeType.is.Whitespace(node?.type) && isBlank(node.source)

const isPlainFlowScalarNode = (node: CstNode): boolean =>
  CstNodeType.is.FlowScalar(node.type) && getScalarStyle(node) === "plain"

const metaOrUndefined = (meta: NodeMeta): NodeMeta | undefined => (hasMeta(meta) ? meta : undefined)

const precedingSignificantChild: {
  (children: readonly CstNode[], index: number): CstNode | undefined
  (index: number): (children: readonly CstNode[]) => CstNode | undefined
} = dual(2, (children: readonly CstNode[], index: number): CstNode | undefined => {
  for (let p = index - 1; p >= 0; p--) {
    const prev = children[p]
    if (P.isUndefined(prev) || CstNodeType.is.Newline(prev.type) || isBlankWhitespaceToken(prev)) continue
    return prev
  }
  return undefined
})
const CstNodeList = S.declare((u: unknown): u is ReadonlyArray<CstNode> => A.isArray(u)).pipe(
  $I.annotate("CstNodeList", { description: "CST nodes, held by reference." })
)
const SemanticItemList = S.declare((u: unknown): u is Array<SemanticItem> => A.isArray(u)).pipe(
  $I.annotate("SemanticItemList", { description: "Semantic items a walk fills, held by reference." })
)
const YamlPairList = S.declare((u: unknown): u is Array<YamlPair> => A.isArray(u)).pipe(
  $I.annotate("YamlPairList", { description: "Pairs a walk fills, held by reference." })
)
const YamlNodeList = S.declare((u: unknown): u is Array<YamlNode> => A.isArray(u)).pipe(
  $I.annotate("YamlNodeList", { description: "Nodes a walk fills, held by reference." })
)
const PendingCommentList = S.declare((u: unknown): u is Array<PendingComment> => A.isArray(u)).pipe(
  $I.annotate("PendingCommentList", { description: "Comments awaiting attribution, held by reference." })
)
const StringList = S.declare((u: unknown): u is Array<string> => A.isArray(u)).pipe(
  $I.annotate("StringList", { description: "Comment texts a walk fills, held by reference." })
)

class BlockMapScan extends S.Opaque<BlockMapScan, { readonly brand: unique symbol }>()(
  S.Struct({
    children: CstNodeList.pipe(S.annotateKey({ description: "Block-map CST children being flattened." })),
    items: SemanticItemList.pipe(S.annotateKey({ description: "Semantic items emitted so far." })),
    index: S.mutableKey(S.Finite).pipe(S.annotateKey({ description: "Cursor into the CST children." })),
    pendingMeta: NodeMeta.pipe(
      S.mutableKey,
      S.annotateKey({ description: "Anchor and tag awaiting the upcoming content." })
    ),
    outerMeta: NodeMeta.pipe(
      S.mutableKey,
      S.annotateKey({
        description: "Anchor and tag that came before a newline in value position; they apply to the container."
      })
    ),
    sawNewlineSincePending: S.mutableKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether a newline followed the most recent pending property."
      })
    ),
    afterValueSep: S.mutableKey(S.Boolean).pipe(
      S.annotateKey({ description: "Whether the walk is in value position." })
    ),
    lastValueSepOffset: S.mutableKey(S.Finite).pipe(S.annotateKey({ description: "Offset of the latest `:`, or -1." })),
    lastKeyColumn: S.mutableKey(S.Finite).pipe(
      S.annotateKey({ description: "Entry column of the latest key, or -1." })
    ),
    lastKeyOffset: S.mutableKey(S.Finite).pipe(S.annotateKey({ description: "Offset of the latest key, or -1." })),
    hasExternalKeyColumn: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether the key column came from an externally-provided first key; only such a column validates key indentation, since an internally tracked one can come from a malformed CST."
      })
    ),
    pendingExplicitKeyCol: S.mutableKey(S.Finite).pipe(
      S.annotateKey({
        description:
          "Column of a `?` indicator awaiting its key, or -1; it is the entry column for key indentation until the key is consumed."
      })
    )
  }).pipe(
    $I.annotate("BlockMapScan", {
      description: "Structural state of the block-map flattening walk, constructed directly."
    })
  )
) {}

const isBlockMapScanFirst = (args: IArguments): boolean => P.hasProperty(args[0], "sawNewlineSincePending")

type ScanStep<Scan, A> = {
  (scan: Scan, child: CstNode, state: ComposerState): A
  (child: CstNode, state: ComposerState): (scan: Scan) => A
}

/**
 * Makes a dual step of a composer walk: it reads the walk's state, the CST child at hand and the composer state.
 *
 * **Example** (Describe a child from a walk)
 *
 * ```ts
 * import { CstNode } from "../cst.ts"
 * import { ParseOptionsInput } from "../options.ts"
 * import { scanStep } from "./block.ts"
 * import { createState } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 *
 * const state = createState("a", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const describe = scanStep<string, string>((scan, child) => `${scan}:${child.source}`)
 * describe("map", CstNode.make({ type: "FlowScalar", source: "a", offset: 0, length: 1 }), state) // => "map:a"
 * ```
 *
 * @category constructors
 */
export const scanStep = <Scan, A>(body: (scan: Scan, child: CstNode, state: ComposerState) => A): ScanStep<Scan, A> =>
  dual(3, body)

const makeBlockMapScan: {
  (
    children: readonly CstNode[],
    externalKeyColumn: number | undefined,
    externalKeyOffset: number | undefined
  ): BlockMapScan
  (
    externalKeyColumn: number | undefined,
    externalKeyOffset: number | undefined
  ): (children: readonly CstNode[]) => BlockMapScan
} = dual(
  3,
  (
    children: readonly CstNode[],
    externalKeyColumn: number | undefined,
    externalKeyOffset: number | undefined
  ): BlockMapScan =>
    BlockMapScan.make({
      children,
      items: [],
      index: 0,
      pendingMeta: NodeMeta.make({}),
      outerMeta: NodeMeta.make({}),
      sawNewlineSincePending: false,
      afterValueSep: false,
      lastValueSepOffset: -1,
      lastKeyColumn: P.isUndefined(externalKeyColumn) ? -1 : externalKeyColumn,
      lastKeyOffset: P.isUndefined(externalKeyOffset) ? -1 : externalKeyOffset,
      hasExternalKeyColumn: P.isNotUndefined(externalKeyColumn),
      pendingExplicitKeyCol: -1
    })
)

const diagnoseOuterPropertyCollision: {
  (scan: BlockMapScan, nextProperty: CstNode, state: ComposerState): void
  (nextProperty: CstNode, state: ComposerState): (scan: BlockMapScan) => void
} = dual(3, (scan: BlockMapScan, nextProperty: CstNode, state: ComposerState): void => {
  if (P.isNotUndefined(scan.pendingMeta.anchor))
    validatePendingProperty(
      CstNode.make(Struct.assign(nextProperty, { type: "Anchor" as const })),
      scan.outerMeta,
      state
    )
  if (P.isNotUndefined(scan.pendingMeta.tag))
    validatePendingProperty(
      CstNode.make(
        pipe(Struct.assign(nextProperty, { type: "Tag" as const }), (tag) =>
          P.isNotUndefined(scan.pendingMeta.tagSpan) ? Struct.assign(tag, scan.pendingMeta.tagSpan) : tag
        )
      ),
      scan.outerMeta,
      state
    )
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-properties-split-at-newline.md
const commitOuterIfNewlineSeen: {
  (scan: BlockMapScan, state: ComposerState, nextProperty?: CstNode): void
  (state: ComposerState, nextProperty?: CstNode): (scan: BlockMapScan) => void
} = dual(isBlockMapScanFirst, (scan: BlockMapScan, state: ComposerState, nextProperty?: CstNode): void => {
  if (scan.sawNewlineSincePending && hasMeta(scan.pendingMeta)) {
    if (P.isNotUndefined(nextProperty)) diagnoseOuterPropertyCollision(scan, nextProperty, state)
    scan.outerMeta = hasMeta(scan.outerMeta)
      ? NodeMeta.make(Struct.assign(scan.outerMeta, scan.pendingMeta))
      : scan.pendingMeta
    scan.pendingMeta = NodeMeta.make({})
  }
  scan.sawNewlineSincePending = false
})

const combinedPending = (scan: BlockMapScan): NodeMeta => {
  if (!hasMeta(scan.outerMeta)) return scan.pendingMeta
  if (!hasMeta(scan.pendingMeta)) return scan.outerMeta
  return NodeMeta.make(Struct.assign(scan.outerMeta, scan.pendingMeta))
}

const resetAllMeta = (scan: BlockMapScan): void => {
  scan.pendingMeta = NodeMeta.make({})
  scan.outerMeta = NodeMeta.make({})
  scan.sawNewlineSincePending = false
}

const entryColumn: {
  (scan: BlockMapScan, text: string, offset: number): number
  (text: string, offset: number): (scan: BlockMapScan) => number
} = dual(3, (scan: BlockMapScan, text: string, offset: number): number =>
  scan.pendingExplicitKeyCol >= 0 ? scan.pendingExplicitKeyCol : lineCol(text, offset).column
)

const validateKeyColumn: {
  (scan: BlockMapScan, state: ComposerState, col: number, child: CstNode): void
  (state: ComposerState, col: number, child: CstNode): (scan: BlockMapScan) => void
} = dual(4, (scan: BlockMapScan, state: ComposerState, col: number, child: CstNode): void => {
  if (scan.lastKeyColumn >= 0 && col !== scan.lastKeyColumn) {
    reportSpan(state, "InvalidIndentation", "Bad indentation in block mapping", child)
  }
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-escaped-comment-channel.md
const reinjectEscapedComments: {
  (items: SemanticItem[], state: ComposerState): void
  (state: ComposerState): (items: SemanticItem[]) => void
} = dual(2, (items: SemanticItem[], state: ComposerState): void => {
  for (const ec of state.escapedComments.items()) {
    items.push(
      SemanticComment.make({
        kind: "Comment",
        comment: ec.text,
        offset: ec.offset
      })
    )
  }
  state.escapedComments.replace([])
})

const pushBlockMapNode: {
  (scan: BlockMapScan, state: ComposerState, node: YamlNode, nodeOffset?: number): void
  (state: ComposerState, node: YamlNode, nodeOffset?: number): (scan: BlockMapScan) => void
} = dual(isBlockMapScanFirst, (scan: BlockMapScan, state: ComposerState, node: YamlNode, nodeOffset?: number): void => {
  if (!scan.afterValueSep && P.isNotUndefined(nodeOffset) && nodeOffset >= 0) {
    scan.lastKeyColumn = entryColumn(scan, state.text, nodeOffset)
    scan.lastKeyOffset = nodeOffset
  }
  scan.pendingExplicitKeyCol = -1
  scan.items.push(SemanticNode.make({ kind: "Node", node }))
  reinjectEscapedComments(scan.items, state)
  scan.afterValueSep = false
})

const pushConsumedBlockMapNode: {
  (scan: BlockMapScan, state: ComposerState, node: YamlNode, nodeOffset?: number): void
  (state: ComposerState, node: YamlNode, nodeOffset?: number): (scan: BlockMapScan) => void
} = dual(isBlockMapScanFirst, (scan: BlockMapScan, state: ComposerState, node: YamlNode, nodeOffset?: number): void => {
  resetAllMeta(scan)
  pushBlockMapNode(scan, state, node, nodeOffset)
})

const flushCombinedMetaAsEmpty: {
  (scan: BlockMapScan, state: ComposerState, offset: number): void
  (state: ComposerState, offset: number): (scan: BlockMapScan) => void
} = dual(3, (scan: BlockMapScan, state: ComposerState, offset: number): void => {
  const flushMeta = combinedPending(scan)
  if (hasMeta(flushMeta)) {
    pushConsumedBlockMapNode(scan, state, plainScalarWithMeta("", flushMeta, state, offset, 0))
  }
})

const pushInlineImplicitKeyMap: {
  (scan: BlockMapScan, state: ComposerState, endIdx: number): void
  (state: ComposerState, endIdx: number): (scan: BlockMapScan) => void
} = dual(3, (scan: BlockMapScan, state: ComposerState, endIdx: number): void => {
  const sliceChildren = A.take(A.drop(scan.children, scan.index + 1), endIdx - scan.index - 1)
  const innerItems = flattenBlockMapChildren(sliceChildren, state)
  const innerPairs = A.empty<YamlPair>()
  const innerTrailing = buildPairs(innerItems, innerPairs, state.text)
  O.match(O.all({ first: findFirstContent(sliceChildren), last: findLastContent(sliceChildren) }), {
    onNone: () =>
      defect(ComposerInvariantFailure.make({ message: "An inline implicit-key map was scanned with no content node" })),
    onSome: ({ first, last }) => {
      const innerMap = YamlMap.make({
        items: innerPairs,
        style: "block",
        offset: first.offset,
        length: last.offset + last.length - first.offset,
        ...O.getSomesStruct({ comment: O.fromUndefinedOr(innerTrailing) })
      })
      pushBlockMapNode(scan, state, innerMap, first.offset)
    }
  })
  scan.index = endIdx - 1
})

const flattenExplicitKeyIndicator = scanStep<BlockMapScan, void>((scan, child, state) => {
  const qCol = lineCol(state.text, child.offset).column
  scan.pendingExplicitKeyCol = qCol
  scan.afterValueSep = false
  const lookahead = scanExplicitKeyShape(scan.children, scan.index, qCol, state.text, child.offset)
  ExplicitKeyShape.$match(lookahead, {
    Terminated: (): void => undefined,
    InlineImplicitMap: ({ endIdx }): void => pushInlineImplicitKeyMap(scan, state, endIdx),
    Simple: (): void => undefined
  })
})

const flattenBlockValueSep = scanStep<BlockMapScan, void>((scan, child, state) => {
  validateNoTabAfterContinuationValueSep(child, scan.children, scan.index, state)
  flushCombinedMetaAsEmpty(scan, state, child.offset)
  scan.items.push(
    SemanticValueSep.make({
      kind: "ValueSep",
      offset: child.offset
    })
  )
  scan.afterValueSep = true
  scan.lastValueSepOffset = child.offset
})

const reportStraySequenceDash = scanStep<BlockMapScan, void>((scan, child, state) => {
  if (scan.lastValueSepOffset < 0) return
  const onSepLine = sameLine(state.text, scan.lastValueSepOffset, child.offset)
  if (onSepLine) {
    const implicitKeyBeforeSep = hasNonWhitespaceBeforeOnLine(state.text, scan.lastValueSepOffset)
    if (implicitKeyBeforeSep) {
      reportSpan(state, "UnexpectedToken", "Sequence entry on same line as mapping value indicator", child)
    }
    return
  }
  if (scan.pendingExplicitKeyCol < 0 && !precededByExplicitKeyMarker(scan.children, scan.index)) {
    reportSpan(state, "InvalidIndentation", "Block sequence entry indicator outside any sequence", child)
  }
})

const flattenBlockPunctuation = scanStep<BlockMapScan, void>((scan, child, state) => {
  if (child.source === "?") {
    flattenExplicitKeyIndicator(scan, child, state)
    return
  }
  if (child.source === ":") {
    flattenBlockValueSep(scan, child, state)
    return
  }
  if (child.source === "-") reportStraySequenceDash(scan, child, state)
})

const acceptBlockMapProperty = scanStep<BlockMapScan, void>((scan, child, state) => {
  validatePropertyContinuationColumn(child, state, scan.afterValueSep, scan.lastValueSepOffset, scan.lastKeyColumn)
  commitOuterIfNewlineSeen(scan, state, child)
  validatePendingProperty(child, scan.pendingMeta, state)
})

const flushValueMetaBeforeKey = scanStep<BlockMapScan, void>((scan, child, state) => {
  if (!scan.afterValueSep) return
  const valueSepOffset = findValueSepOffset(scan.children, scan.index + 1)
  if (valueSepOffset < 0) return
  const scalarIsKeyOfSameLineValueSep =
    lineCol(state.text, child.offset).line === lineCol(state.text, valueSepOffset).line
  if (scalarIsKeyOfSameLineValueSep) {
    flushCombinedMetaAsEmpty(scan, state, child.offset)
  }
})

const isAfterImplicitValueSep: {
  (scan: BlockMapScan, text: string): boolean
  (text: string): (scan: BlockMapScan) => boolean
} = dual(
  2,
  (scan: BlockMapScan, text: string): boolean =>
    scan.afterValueSep && scan.lastValueSepOffset >= 0 && hasNonWhitespaceBeforeOnLine(text, scan.lastValueSepOffset)
)

const reportSameLineNestedKey = scanStep<BlockMapScan, void>((scan, child, state) => {
  if (!CstNodeType.is.FlowScalar(child.type) || !isAfterImplicitValueSep(scan, state.text)) return
  const nextValueSepOffset = findValueSepOffset(scan.children, scan.index + 1)
  if (nextValueSepOffset < 0) return
  if (
    sameLine(state.text, scan.lastValueSepOffset, child.offset) &&
    sameLine(state.text, child.offset, nextValueSepOffset)
  ) {
    reportSpan(state, "UnexpectedToken", "Implicit mapping key on same line as previous value indicator", child)
  }
})

const composeNestedMapFromScalarKey = scanStep<BlockMapScan, boolean>((scan, child, state) => {
  const nextContent = findNextContentInList(scan.children, scan.index + 1)
  if (P.isNull(nextContent) || !CstNodeType.is.BlockMap(nextContent.node.type)) return false
  if (hasValueSepBetween(scan.children, scan.index + 1, nextContent.idx)) return false
  if (!scan.afterValueSep && scan.hasExternalKeyColumn) {
    validateKeyColumn(scan, state, entryColumn(scan, state.text, child.offset), child)
  }
  const key = makeScalar(child, state, metaOrUndefined(scan.pendingMeta))
  const map = composeBlockMap(nextContent.node, state, key, metaOrUndefined(scan.outerMeta))
  pushConsumedBlockMapNode(scan, state, map)
  scan.index = nextContent.idx
  return true
})

const isLayoutChild = (c: CstNode | undefined): boolean =>
  P.isUndefined(c) || CstNodeType.is.Newline(c.type) || isBlankWhitespaceToken(c)

const nextNonLayoutIndex: {
  (children: readonly CstNode[], from: number): number
  (from: number): (children: readonly CstNode[]) => number
} = dual(2, (children: readonly CstNode[], from: number): number => {
  let j = from
  while (j < children.length && isLayoutChild(children[j])) j++
  return j
})

const hasNewlineBetween: {
  (children: readonly CstNode[], from: number, to: number): boolean
  (from: number, to: number): (children: readonly CstNode[]) => boolean
} = dual(3, (children: readonly CstNode[], from: number, to: number): boolean => {
  for (let j = from; j < to; j++) if (CstNodeType.is.Newline(children[j]?.type)) return true
  return false
})

const nextLineScalarColumn: {
  (children: readonly CstNode[], index: number, text: string): number
  (index: number, text: string): (children: readonly CstNode[]) => number
} = dual(3, (children: readonly CstNode[], index: number, text: string): number => {
  const j = nextNonLayoutIndex(children, index + 1)
  const c = children[j]
  if (!CstNodeType.is.FlowScalar(c?.type) || !hasNewlineBetween(children, index + 1, j)) return -1
  return lineCol(text, c.offset).column
})

const isIndentedExplicitKeyContinuation: {
  (children: readonly CstNode[], index: number, text: string): boolean
  (index: number, text: string): (children: readonly CstNode[]) => boolean
} = dual(3, (children: readonly CstNode[], index: number, text: string): boolean => {
  const prev = precedingSignificantChild(children, index)
  if (P.isUndefined(prev) || !isPunctuationToken(prev, "?")) return false
  return nextLineScalarColumn(children, index, text) > lineCol(text, prev.offset).column
})

const isMultilineKeyCandidate: {
  (scan: BlockMapScan, child: CstNode): boolean
  (child: CstNode): (scan: BlockMapScan) => boolean
} = dual(
  2,
  (scan: BlockMapScan, child: CstNode): boolean =>
    !scan.afterValueSep &&
    isPlainFlowScalarNode(child) &&
    !hasValueSepAfterInList(scan.children, scan.index + 1) &&
    hasValueSepThroughPlainScalars(scan.children, scan.index + 1)
)

const composeExplicitMultilineKey = scanStep<BlockMapScan, boolean>((scan, child, state) => {
  if (!isMultilineKeyCandidate(scan, child)) return false
  if (!isIndentedExplicitKeyContinuation(scan.children, scan.index, state.text)) return false
  const { value: keyValue, nextIdx: keyNextIdx } = collectMultilineKey(scan.children, scan.index)
  const scalar = plainScalarWithMeta(keyValue, combinedPending(scan), state, child.offset, child.length)
  pushConsumedBlockMapNode(scan, state, scalar, child.offset)
  scan.index = keyNextIdx - 1
  return true
})

const reportTrailingKeyContent = scanStep<BlockMapScan, void>((scan, child, state) => {
  if (hasNonWhitespaceBeforeOnLine(state.text, child.offset)) return
  const prev = precedingSignificantChild(scan.children, scan.index)
  if (isPunctuationToken(prev, "-") || isPunctuationToken(prev, "?")) return
  reportSpan(state, "UnexpectedToken", "Trailing content in block mapping", child)
})

const implicitValueMinColumn: {
  (scan: BlockMapScan, text: string): number | undefined
  (text: string): (scan: BlockMapScan) => number | undefined
} = dual(2, (scan: BlockMapScan, text: string): number | undefined => {
  const isImplicitMapping =
    scan.afterValueSep &&
    scan.lastKeyColumn >= 0 &&
    scan.lastKeyOffset >= 0 &&
    scan.lastValueSepOffset >= 0 &&
    sameLine(text, scan.lastKeyOffset, scan.lastValueSepOffset)
  return isImplicitMapping ? scan.lastKeyColumn + 1 : undefined
})

const preservedRawField: {
  (
    value: string,
    resolved: unknown
  ): {
    readonly raw?: string
  }
  (resolved: unknown): (value: string) => {
    readonly raw?: string
  }
} = dual(
  2,
  (
    value: string,
    resolved: unknown
  ): {
    readonly raw?: string
  } => (!P.isString(resolved) && P.isNotUndefined(resolved) && shouldPreserveRaw(value, resolved) ? { raw: value } : {})
)

const makeMergedPlainScalar: {
  (
    scan: BlockMapScan,
    child: CstNode,
    state: ComposerState,
    collected: {
      readonly value: string
      readonly partsCount: number
      readonly endOffset: number
    }
  ): YamlScalar
  (
    child: CstNode,
    state: ComposerState,
    collected: {
      readonly value: string
      readonly partsCount: number
      readonly endOffset: number
    }
  ): (scan: BlockMapScan) => YamlScalar
} = dual(
  4,
  (
    scan: BlockMapScan,
    child: CstNode,
    state: ComposerState,
    collected: {
      readonly value: string
      readonly partsCount: number
      readonly endOffset: number
    }
  ): YamlScalar => {
    const { value, partsCount, endOffset } = collected
    const wholeFoldedSpanLength = partsCount > 1 ? endOffset - child.offset : child.length
    const plainMeta = combinedPending(scan)
    const resolved = resolveScalar(value, ["plain", plainMeta.tag, state, plainMeta.tagSpan])
    const scalar = YamlScalar.make({
      value: resolved,
      style: "plain",
      offset: child.offset,
      length: wholeFoldedSpanLength,
      ...O.getSomesStruct({ tag: O.fromUndefinedOr(plainMeta.tag) }),
      ...O.getSomesStruct({ anchor: O.fromUndefinedOr(plainMeta.anchor) }),
      ...preservedRawField(value, resolved)
    })
    if (P.isNotUndefined(plainMeta.anchor) && Str.isNonEmpty(plainMeta.anchor))
      registerAnchor(scalar, plainMeta.anchor, state, child.offset)
    return scalar
  }
)

const opensTrailingMapping: {
  (children: readonly CstNode[], idx: number, node: CstNode): boolean
  (idx: number, node: CstNode): (children: readonly CstNode[]) => boolean
} = dual(3, (children: readonly CstNode[], idx: number, node: CstNode): boolean => {
  if (CstNodeType.is.BlockMap(node.type)) return true
  if (!isPlainFlowScalarNode(node)) return false
  if (hasValueSepAfterInList(children, idx + 1)) return true
  return CstNodeType.is.BlockMap(findNextContentInList(children, idx + 1)?.node.type)
})

const reportKeyAfterMultilineValue: {
  (scan: BlockMapScan, child: CstNode, state: ComposerState, nextIdx: number): void
  (child: CstNode, state: ComposerState, nextIdx: number): (scan: BlockMapScan) => void
} = dual(4, (scan: BlockMapScan, child: CstNode, state: ComposerState, nextIdx: number): void => {
  const stoppedAtContent = findNextContentInList(scan.children, nextIdx)
  if (P.isNull(stoppedAtContent)) return
  const sn = stoppedAtContent.node
  const siblingAtParentLevel = lineCol(state.text, sn.offset).column < lineCol(state.text, child.offset).column
  if (siblingAtParentLevel) return
  if (opensTrailingMapping(scan.children, stoppedAtContent.idx, sn)) {
    reportSpan(state, "UnexpectedToken", "Mapping key after multiline plain scalar value", sn)
  }
})

const flattenPlainBlockMapScalar = scanStep<BlockMapScan, void>((scan, child, state) => {
  const isValuePosition = scan.afterValueSep
  if (!isValuePosition) reportTrailingKeyContent(scan, child, state)
  const minContCol = implicitValueMinColumn(scan, state.text)
  const collected = collectMultilinePlainScalar(
    scan.children,
    scan.index,
    minContCol,
    P.isNotUndefined(minContCol) ? state.text : undefined
  )
  const scalar = makeMergedPlainScalar(scan, child, state, collected)
  pushConsumedBlockMapNode(scan, state, scalar, child.offset)
  if (isValuePosition && collected.partsCount > 1) reportKeyAfterMultilineValue(scan, child, state, collected.nextIdx)
  scan.index = collected.nextIdx - 1
})

const flattenOtherBlockMapScalar = scanStep<BlockMapScan, void>((scan, child, state) => {
  const style = getScalarStyle(child)
  const isValuePosition = scan.afterValueSep
  const scalar = makeScalar(child, state, metaOrUndefined(combinedPending(scan)))
  pushConsumedBlockMapNode(scan, state, scalar, child.offset)
  if (isValuePosition && (style === "single-quoted" || style === "double-quoted")) {
    checkTrailingContentOnSameLine(scan.children, scan.index + 1, child, state)
    validateQuotedScalarContinuationIndent(child, state, scan.lastKeyColumn)
  }
})

const flattenBlockMapScalar = scanStep<BlockMapScan, void>((scan, child, state) => {
  validateNoDoubleAnchorOnScalar(child, scan.children, scan.index, scan.outerMeta, scan.pendingMeta, state)
  commitOuterIfNewlineSeen(scan, state)
  flushValueMetaBeforeKey(scan, child, state)
  reportSameLineNestedKey(scan, child, state)
  if (composeNestedMapFromScalarKey(scan, child, state)) return
  if (composeExplicitMultilineKey(scan, child, state)) return
  if (isPlainFlowScalarNode(child) && !hasValueSepAfterInList(scan.children, scan.index + 1)) {
    flattenPlainBlockMapScalar(scan, child, state)
    return
  }
  flattenOtherBlockMapScalar(scan, child, state)
})

const flattenBlockMapAlias = scanStep<BlockMapScan, void>((scan, child, state) => {
  commitOuterIfNewlineSeen(scan, state)
  const nextAlias = findNextContentInList(scan.children, scan.index + 1)
  if (P.isNotNull(nextAlias) && CstNodeType.is.BlockMap(nextAlias.node.type)) {
    const alias = makeAlias(child, state)
    const map = composeBlockMap(nextAlias.node, state, alias, metaOrUndefined(scan.outerMeta))
    pushConsumedBlockMapNode(scan, state, map)
    scan.index = nextAlias.idx
    return
  }
  checkAnchorOnAlias(combinedPending(scan), child, state)
  pushConsumedBlockMapNode(scan, state, makeAlias(child, state))
})

const flattenNestedBlockMap = scanStep<BlockMapScan, void>((scan, child, state) => {
  commitOuterIfNewlineSeen(scan, state)
  if (hasMeta(scan.pendingMeta) && blockMapStartsWithValueSep(child)) {
    const emptyKey = scalarWithMeta(null, scan.pendingMeta, state, child.offset, 0)
    const map = composeBlockMap(child, state, emptyKey, metaOrUndefined(scan.outerMeta))
    pushConsumedBlockMapNode(scan, state, map)
    return
  }
  const map = composeBlockMap(child, state, undefined, metaOrUndefined(combinedPending(scan)))
  pushConsumedBlockMapNode(scan, state, map)
})

const flattenNestedBlockSeq = scanStep<BlockMapScan, void>((scan, child, state) => {
  commitOuterIfNewlineSeen(scan, state)
  const seqMeta = combinedPending(scan)
  const parserPlaceholderSeq = !hasWidth(child)
  if (!scan.afterValueSep && scan.pendingExplicitKeyCol < 0 && !parserPlaceholderSeq) {
    reportSpan(state, "InvalidIndentation", "Sequence in mapping key position", child)
  }
  pushConsumedBlockMapNode(scan, state, composeBlockSeq(child, state, metaOrUndefined(seqMeta)))
})

interface FlowInBlock {
  readonly child: CstNode
  readonly state: ComposerState
  readonly meta: NodeMeta | undefined
  readonly parentBlockColumn: number
}

type ComposeFlowInBlock = (at: FlowInBlock) => YamlNode

const flattenNestedFlowCollection: {
  (scan: BlockMapScan, child: CstNode, state: ComposerState, compose: ComposeFlowInBlock): void
  (child: CstNode, state: ComposerState, compose: ComposeFlowInBlock): (scan: BlockMapScan) => void
} = dual(4, (scan: BlockMapScan, child: CstNode, state: ComposerState, compose: ComposeFlowInBlock): void => {
  commitOuterIfNewlineSeen(scan, state)
  const isValue = scan.afterValueSep
  const node = compose({
    child,
    state,
    meta: metaOrUndefined(combinedPending(scan)),
    parentBlockColumn: scan.lastKeyColumn
  })
  pushConsumedBlockMapNode(scan, state, node)
  if (isValue) checkTrailingContentOnSameLine(scan.children, scan.index + 1, child, state)
})

interface BlockMapStep {
  readonly scan: BlockMapScan
  readonly child: CstNode
  readonly state: ComposerState
}

type BlockMapHandler = (step: BlockMapStep) => void

const BLOCK_MAP_HANDLERS: Partial<Record<CstNodeType, BlockMapHandler>> = {
  Error: ({ child, state }) => reportUnexpectedContent(state, child),
  Newline: ({ scan }) => {
    if (hasMeta(scan.pendingMeta)) scan.sawNewlineSincePending = true
  },
  Whitespace: ({ scan, child, state }) => flattenBlockPunctuation(scan, child, state),
  Comment: ({ scan, child }) => {
    scan.items.push(commentItem(child))
  },
  Anchor: ({ scan, child, state }) => {
    acceptBlockMapProperty(scan, child, state)
    scan.pendingMeta = NodeMeta.make(Struct.assign(scan.pendingMeta, { anchor: getAnchorName(child, state.text) }))
  },
  Tag: ({ scan, child, state }) => {
    acceptBlockMapProperty(scan, child, state)
    scan.pendingMeta = recordPendingTag(scan.pendingMeta, child, state)
  },
  FlowScalar: ({ scan, child, state }) => flattenBlockMapScalar(scan, child, state),
  BlockScalar: ({ scan, child, state }) => flattenBlockMapScalar(scan, child, state),
  Alias: ({ scan, child, state }) => flattenBlockMapAlias(scan, child, state),
  BlockMap: ({ scan, child, state }) => flattenNestedBlockMap(scan, child, state),
  BlockSeq: ({ scan, child, state }) => flattenNestedBlockSeq(scan, child, state),
  FlowMap: ({ scan, child, state }) =>
    flattenNestedFlowCollection(scan, child, state, (at) =>
      at.state.flow.composeFlowMap(at.child, at.state, at.meta, at.parentBlockColumn)
    ),
  FlowSeq: ({ scan, child, state }) =>
    flattenNestedFlowCollection(scan, child, state, (at) =>
      at.state.flow.composeFlowSeq(at.child, at.state, at.meta, at.parentBlockColumn)
    )
}

/**
 * Converts block mapping CST children into semantic tokens for pair construction.
 *
 * **Details**
 *
 * Pending tags and anchors are attached during composition. External key columns
 * and offsets provide the parent context for indentation checks; diagnostics are
 * accumulated in the supplied state.
 *
 * **Example** (Flatten a plain scalar token)
 *
 * ```ts
 * import { pipe } from "effect/Function"
 * import * as A from "effect/Array"
 * import { ParseOptionsInput } from "../options.ts"
 * import { flattenBlockMapChildren } from "./block.ts"
 * import { createState } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 * import { CstNode } from "../cst.ts"
 *
 * const state = createState("name", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const children: CstNode[] = [CstNode.make({ type: "FlowScalar", source: "name", offset: 0, length: 4 })]
 * const items = flattenBlockMapChildren(children, state)
 * pipe(items, A.map((item) => item.kind), A.join(",")) // => "Node"
 * ```
 *
 * @category converting
 */
export const flattenBlockMapChildren: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Flatten a plain scalar token in a pipe)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { ParseOptionsInput } from "../options.ts"
   * import { flattenBlockMapChildren } from "./block.ts"
   * import { createState } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { CstNode } from "../cst.ts"
   * import { pipe } from "effect/Function"
   *
   * const state = createState("name", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const children: CstNode[] = [CstNode.make({ type: "FlowScalar", source: "name", offset: 0, length: 4 })]
   * const items = pipe(children, flattenBlockMapChildren(state, undefined, undefined))
   * pipe(items, A.map((item) => item.kind), A.join(",")) // => "Node"
   * ```
   */
  (
    state: ComposerState,
    externalKeyColumn?: number,
    externalKeyOffset?: number
  ): (children: readonly CstNode[]) => SemanticItem[]
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Flatten a plain scalar token)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as A from "effect/Array"
   * import { ParseOptionsInput } from "../options.ts"
   * import { flattenBlockMapChildren } from "./block.ts"
   * import { createState } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { CstNode } from "../cst.ts"
   *
   * const state = createState("name", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const children: CstNode[] = [CstNode.make({ type: "FlowScalar", source: "name", offset: 0, length: 4 })]
   * const items = flattenBlockMapChildren(children, state, undefined, undefined)
   * pipe(items, A.map((item) => item.kind), A.join(",")) // => "Node"
   * ```
   */
  (
    children: readonly CstNode[],
    state: ComposerState,
    externalKeyColumn?: number,
    externalKeyOffset?: number
  ): SemanticItem[]
} = dual(
  (args) => A.isArray(args[0]),
  (
    children: readonly CstNode[],
    state: ComposerState,
    externalKeyColumn?: number,
    externalKeyOffset?: number
  ): SemanticItem[] => {
    const scan = makeBlockMapScan(children, externalKeyColumn, externalKeyOffset)
    for (scan.index = 0; scan.index < children.length; scan.index++) {
      const child = children[scan.index]
      if (P.isNotUndefined(child)) BLOCK_MAP_HANDLERS[child.type]?.({ scan, child, state })
    }
    const trailingMeta = combinedPending(scan)
    if (hasMeta(trailingMeta)) {
      const scalar = plainScalarWithMeta("", trailingMeta, state, 0, 0)
      scan.items.push(SemanticNode.make({ kind: "Node", node: scalar }))
    }
    return scan.items
  }
)

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-comments-on-nodes.md
class PairBuild extends S.Opaque<PairBuild, { readonly brand: unique symbol }>()(
  S.Struct({
    items: SemanticItemList.pipe(S.annotateKey({ description: "Semantic item stream being paired." })),
    pairs: YamlPairList.pipe(S.annotateKey({ description: "Caller-owned output pairs." })),
    text: S.String.pipe(S.annotateKey({ description: "Source text of the document." })),
    index: S.mutableKey(S.Finite).pipe(S.annotateKey({ description: "Cursor into the items." })),
    pending: PendingCommentList.pipe(
      S.mutableKey,
      S.annotateKey({
        description: "Own-line comments awaiting the next pair, with offsets kept for the terminal column partition."
      })
    ),
    pendingSpace: S.mutableKey(S.Boolean).pipe(
      S.annotateKey({ description: "Whether the next pair gets `spaceBefore`." })
    ),
    lastEnd: S.mutableKey(S.Finite).pipe(
      S.annotateKey({ description: "End offset of the last pair's content, or -1." })
    ),
    lastNode: YamlNode.pipe(
      S.UndefinedOr,
      S.mutableKey,
      S.annotateKey({
        description:
          "Content node the last pair ended with; a blank line inside a keep-chomped scalar's span is content, not spaceBefore."
      })
    ),
    contentColumn: S.mutableKey(S.Finite).pipe(
      S.annotateKey({
        description: "Column of the mapping's first key, the yardstick of the terminal column partition, or -1."
      })
    )
  }).pipe(
    $I.annotate("PairBuild", { description: "Structural state of the pair-building walk, constructed directly." })
  )
) {}

const nodeEnd = (n: YamlNode): number => n.offset + n.length

const nullScalarAt = (offset: number): YamlScalar => YamlScalar.make({ value: null, style: "plain", offset, length: 0 })

const withTrailingComment: {
  (pair: YamlPair, text: string, onKey: boolean): YamlPair
  (text: string, onKey: boolean): (pair: YamlPair) => YamlPair
} = dual(3, (pair: YamlPair, text: string, onKey: boolean): YamlPair =>
  P.isNotNull(pair.value) && !onKey
    ? YamlPair.make({
        key: pair.key,
        value: withCommentFields(pair.value, CommentFields.make({ comment: text }))
      })
    : YamlPair.make({
        key: withCommentFields(pair.key, CommentFields.make({ comment: text })),
        value: pair.value
      })
)

const finishPair: {
  (pair: YamlPair, leading: CommentFields, trailing: string | undefined, trailingOnKey: boolean): YamlPair
  (leading: CommentFields, trailing: string | undefined, trailingOnKey: boolean): (pair: YamlPair) => YamlPair
} = dual(
  4,
  (pair: YamlPair, leading: CommentFields, trailing: string | undefined, trailingOnKey: boolean): YamlPair => {
    const withLeading = A.isReadonlyArrayEmpty(Struct.keys(leading))
      ? pair
      : YamlPair.make({
          key: withCommentFields(pair.key, leading),
          value: pair.value
        })
    return P.isUndefined(trailing) ? withLeading : withTrailingComment(withLeading, trailing, trailingOnKey)
  }
)

const noteContentColumn: {
  (build: PairBuild, offset: number): void
  (offset: number): (build: PairBuild) => void
} = dual(2, (build: PairBuild, offset: number): void => {
  if (build.contentColumn < 0 && offset >= 0) build.contentColumn = columnAt(build.text, offset)
})

const blankOpensPairSpace =
  (build: PairBuild) =>
  (anchorOffset: number): boolean =>
    !build.pendingSpace && build.lastEnd >= 0 && !blankAboveIsKeepChompContent(build.text, anchorOffset, build.lastNode)

const takePairPendingFields: {
  (build: PairBuild, anchorOffset: number): CommentFields
  (anchorOffset: number): (build: PairBuild) => CommentFields
} = dual(2, (build: PairBuild, anchorOffset: number): CommentFields => {
  const joined = joinPendingComments(build.pending)
  const blankAbove = anchorOffset >= 0 && hasBlankLineAbove(build.text, anchorOffset)
  if (blankAbove && O.isNone(joined) && blankOpensPairSpace(build)(anchorOffset)) {
    build.pendingSpace = true
  }
  const commentBefore = blankAbove ? O.map(joined, (comment) => `${comment}\n`) : joined
  const fields = leadingCommentFields(commentBefore, build.pendingSpace)
  build.pending = []
  build.pendingSpace = false
  return fields
})

const acceptPendingPairComment: {
  (build: PairBuild, cText: string, cOff: number): void
  (cText: string, cOff: number): (build: PairBuild) => void
} = dual(3, (build: PairBuild, cText: string, cOff: number): void => {
  const blankAbove =
    cOff >= 0 && hasBlankLineAbove(build.text, cOff) && !blankAboveIsKeepChompContent(build.text, cOff, build.lastNode)
  const firstOfRun = A.isReadonlyArrayEmpty(build.pending)
  if (blankAbove && firstOfRun && build.lastEnd >= 0) build.pendingSpace = true
  build.pending.push(
    PendingComment.make({
      text: cText,
      offset: cOff,
      blankAbove: blankAbove && !firstOfRun
    })
  )
})

const acceptPairComment: {
  (build: PairBuild, item: SemanticComment): void
  (item: SemanticComment): (build: PairBuild) => void
} = dual(2, (build: PairBuild, item: SemanticComment): void => {
  const cOff = item.offset
  const ownLine = cOff < 0 || isOwnLineAt(build.text, cOff) || isAfterIndicatorOnly(build.text, cOff)
  const lastIdx = build.pairs.length - 1
  const last = build.pairs[lastIdx]
  if (!ownLine && P.isNotUndefined(last)) {
    build.pairs[lastIdx] = withTrailingComment(last, item.comment, false)
  } else {
    acceptPendingPairComment(build, item.comment, cOff)
  }
  build.index++
})

const joinCommentRun: {
  (initial: string | undefined, comments: ReadonlyArray<string>): string | undefined
  (comments: ReadonlyArray<string>): (initial: string | undefined) => string | undefined
} = dual(2, (initial: string | undefined, comments: ReadonlyArray<string>): string | undefined => {
  let out = initial
  for (const comment of comments) out = joinComments(out, comment)
  return out
})

const leadConsumedValue = (consumed: ConsumedValue): YamlNode | null => {
  const valNode = consumed.node
  if (P.isNull(valNode) || A.isReadonlyArrayEmpty(consumed.leadingComments)) return valNode
  return withCommentFields(valNode, CommentFields.make({ commentBefore: A.join(consumed.leadingComments, "\n") }))
}

const recordPairEnd: {
  (build: PairBuild, valNode: YamlNode | null, fallbackEnd: number): void
  (valNode: YamlNode | null, fallbackEnd: number): (build: PairBuild) => void
} = dual(3, (build: PairBuild, valNode: YamlNode | null, fallbackEnd: number): void => {
  build.lastEnd = P.isNotNull(valNode) ? nodeEnd(valNode) : fallbackEnd
  build.lastNode = P.isNull(valNode) ? undefined : valNode
})

const pushValuelessPair: {
  (build: PairBuild, key: YamlNode, leading: CommentFields, trailing: string | undefined, sepOffset: number): void
  (key: YamlNode, leading: CommentFields, trailing: string | undefined, sepOffset: number): (build: PairBuild) => void
} = dual(
  5,
  (build: PairBuild, key: YamlNode, leading: CommentFields, trailing: string | undefined, sepOffset: number): void => {
    build.pairs.push(
      finishPair(
        YamlPair.make({
          key,
          value: null
        }),
        leading,
        trailing,
        false
      )
    )
    build.lastEnd = sepOffset + 1
    build.lastNode = undefined
  }
)

const buildNullKeyPair: {
  (build: PairBuild, separator: SemanticValueSep): void
  (separator: SemanticValueSep): (build: PairBuild) => void
} = dual(2, (build: PairBuild, separator: SemanticValueSep): void => {
  const valueSepOffset = separator.offset
  build.index++
  const pendingFields = takePairPendingFields(build, valueSepOffset)
  noteContentColumn(build, valueSepOffset)
  const valueNode =
    separator.closed === true ? null : consumeValueNodeForNullKey(build.items, build.index, build.text, valueSepOffset)
  const nullKey = nullScalarAt(valueSepOffset)
  if (P.isNull(valueNode)) {
    pushValuelessPair(build, nullKey, pendingFields, undefined, valueSepOffset)
    return
  }
  const pairTrailing = joinCommentRun(undefined, valueNode.sameLineComments)
  const valNode = leadConsumedValue(valueNode)
  const onKey = P.isNull(valNode) || !sameLineSpan(build.text, valueSepOffset, valNode.offset)
  build.pairs.push(
    finishPair(
      YamlPair.make({
        key: nullKey,
        value: valNode
      }),
      pendingFields,
      pairTrailing,
      onKey
    )
  )
  build.index = valueNode.nextIdx
  recordPairEnd(build, valNode, valueSepOffset + 1)
})

const takeExplicitKeyNode = (build: PairBuild): YamlNode | undefined => {
  while (build.index < build.items.length && SemanticItem.guards.Comment(build.items[build.index])) build.index++
  const next = build.items[build.index]
  if (!SemanticItem.guards.Node(next)) return undefined
  build.index++
  return next.node
}

const takeKeyComments = (build: PairBuild): string | undefined => {
  let pairTrailing: string | undefined
  for (let item = build.items[build.index]; SemanticItem.guards.Comment(item); item = build.items[build.index]) {
    pairTrailing = joinComments(pairTrailing, item.comment)
    build.index++
  }
  return pairTrailing
}

const completeKeyedPair: {
  (
    build: PairBuild,
    keyNode: YamlNode | undefined,
    leading: CommentFields,
    keyTrailing: string | undefined,
    separator: SemanticValueSep
  ): void
  (
    keyNode: YamlNode | undefined,
    leading: CommentFields,
    keyTrailing: string | undefined,
    separator: SemanticValueSep
  ): (build: PairBuild) => void
} = dual(
  5,
  (
    build: PairBuild,
    keyNode: YamlNode | undefined,
    leading: CommentFields,
    keyTrailing: string | undefined,
    separator: SemanticValueSep
  ): void => {
    const sepOffset = separator.offset
    const key = P.isUndefined(keyNode) ? nullScalarAt(0) : keyNode
    const valueResult =
      separator.closed === true ? null : consumeValueNode(build.items, build.index, build.text, sepOffset)
    if (P.isNull(valueResult)) {
      pushValuelessPair(build, key, leading, keyTrailing, sepOffset)
      return
    }
    const pairTrailing = joinCommentRun(keyTrailing, valueResult.sameLineComments)
    const valNode = leadConsumedValue(valueResult)
    const onKey = keyIsSimple(keyNode) && (P.isNull(valNode) || !sameLineSpan(build.text, sepOffset, valNode.offset))
    build.pairs.push(
      finishPair(
        YamlPair.make({
          key,
          value: valNode
        }),
        leading,
        pairTrailing,
        onKey
      )
    )
    build.index = valueResult.nextIdx
    recordPairEnd(build, valNode, sepOffset + 1)
  }
)

const buildKeyedPair: {
  (build: PairBuild, item: SemanticKey | SemanticNode): void
  (item: SemanticKey | SemanticNode): (build: PairBuild) => void
} = dual(2, (build: PairBuild, item: SemanticKey | SemanticNode): void => {
  build.index++
  const keyNode = P.isUndefined(item.node) ? takeExplicitKeyNode(build) : item.node
  if (P.isNotUndefined(keyNode)) noteContentColumn(build, keyNode.offset)
  const pendingFields = takePairPendingFields(build, P.isNotUndefined(keyNode) ? keyNode.offset : -1)
  const pairTrailing = takeKeyComments(build)
  const separator = build.items[build.index]
  if (SemanticItem.guards.ValueSep(separator)) {
    build.index++
    completeKeyedPair(build, keyNode, pendingFields, pairTrailing, separator)
    return
  }
  build.pairs.push(
    finishPair(
      YamlPair.make({
        key: P.isUndefined(keyNode) ? nullScalarAt(0) : keyNode,
        value: null
      }),
      pendingFields,
      pairTrailing,
      false
    )
  )
  if (P.isUndefined(keyNode)) return
  build.lastEnd = nodeEnd(keyNode)
  build.lastNode = keyNode
})

const stepPairBuild: {
  (build: PairBuild, item: SemanticItem): void
  (item: SemanticItem): (build: PairBuild) => void
} = dual(2, (build: PairBuild, item: SemanticItem): void => {
  if (SemanticItem.guards.Comment(item)) {
    acceptPairComment(build, item)
    return
  }
  if (SemanticItem.guards.ValueSep(item)) {
    buildNullKeyPair(build, item)
    return
  }
  buildKeyedPair(build, item)
})

const terminalRunHasLeadingBlank: {
  (text: string, lastEnd: number, lastNode: YamlNode | undefined, first: PendingComment): boolean
  (lastEnd: number, lastNode: YamlNode | undefined, first: PendingComment): (text: string) => boolean
} = dual(
  4,
  (text: string, lastEnd: number, lastNode: YamlNode | undefined, first: PendingComment): boolean =>
    lastEnd >= 0 &&
    first.offset >= 0 &&
    hasBlankLineAbove(text, first.offset) &&
    !blankAboveIsKeepChompContent(text, first.offset, lastNode)
)

const joinTerminalRun: {
  (
    text: string,
    lastEnd: number,
    lastNode: YamlNode | undefined,
    parts: ReadonlyArray<PendingComment>
  ): string | undefined
  (
    lastEnd: number,
    lastNode: YamlNode | undefined,
    parts: ReadonlyArray<PendingComment>
  ): (text: string) => string | undefined
} = dual(
  4,
  (
    text: string,
    lastEnd: number,
    lastNode: YamlNode | undefined,
    parts: ReadonlyArray<PendingComment>
  ): string | undefined =>
    O.match(joinPendingComments(parts), {
      onNone: () => undefined,
      onSome: (joined) =>
        O.match(A.head(parts), {
          onNone: () => joined,
          onSome: (first) => (terminalRunHasLeadingBlank(text, lastEnd, lastNode, first) ? `\n${joined}` : joined)
        })
    })
)

const partitionEscapedComments: {
  (
    text: string,
    parts: ReadonlyArray<PendingComment>,
    column: number,
    escaped: Buffer<EscapedComment>
  ): PendingComment[]
  (
    parts: ReadonlyArray<PendingComment>,
    column: number,
    escaped: Buffer<EscapedComment>
  ): (text: string) => PendingComment[]
} = dual(
  4,
  (
    text: string,
    parts: ReadonlyArray<PendingComment>,
    column: number,
    escaped: Buffer<EscapedComment>
  ): PendingComment[] => {
    const kept = A.empty<PendingComment>()
    for (const part of parts) {
      if (part.offset >= 0 && columnAt(text, part.offset) < column) {
        escaped.push(
          EscapedComment.make({
            text: part.text,
            offset: part.offset
          })
        )
      } else {
        kept.push(part)
      }
    }
    return kept
  }
)

/**
 * Build pairs from a semantic item stream.
 *
 * **Details**
 *
 * Pattern: node, value-sep, node produces a key:value pair.
 * Pattern: node, value-sep (no node) produces a key:null pair.
 * Pattern: value-sep, node produces a null:value pair.
 *
 * Comment attribution: a comment on the same line as the end of the
 * previous pair attaches to it as the trailing `comment`; an own-line
 * comment attaches FORWARD to the next pair as `commentBefore` (consecutive
 * lines join with `\n`); a blank line before a pair (or before its
 * `commentBefore` block) sets `spaceBefore`. Own-line comments left over
 * after the last pair are returned so the caller can attach them as the
 * containing collection's trailing `comment`.
 *
 * **Example** (Build a mapping entry with a null value)
 *
 * ```ts
 * import { buildPairs, SemanticNode, SemanticValueSep } from "./block.ts"
 * import { YamlScalar } from "@beep/yaml/YamlNode"
 * import type { YamlPair } from "@beep/yaml/YamlNode"
 *
 * const key = YamlScalar.make({ value: "name", style: "plain", offset: 0, length: 4 })
 * const pairs: YamlPair[] = []
 * buildPairs([SemanticNode.make({ kind: "Node", node: key }), SemanticValueSep.make({ kind: "ValueSep", offset: 4 })], pairs, "name:")
 * pairs[0]?.value === null // => true
 * ```
 *
 * @category converting
 */
export const buildPairs: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Build a mapping entry with a null value in a pipe)
   *
   * ```ts
   * import { buildPairs, SemanticNode, SemanticValueSep } from "./block.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   * import type { YamlPair } from "@beep/yaml/YamlNode"
   * import { pipe } from "effect/Function"
   *
   * const key = YamlScalar.make({ value: "name", style: "plain", offset: 0, length: 4 })
   * const pairs: YamlPair[] = []
   * pipe([SemanticNode.make({ kind: "Node", node: key }), SemanticValueSep.make({ kind: "ValueSep", offset: 4 })], buildPairs(pairs, "name:", undefined))
   * pairs[0]?.value === null // => true
   * ```
   */
  (pairs: YamlPair[], text: string, escaped?: Buffer<EscapedComment>): (items: SemanticItem[]) => string | undefined
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Build a mapping entry with a null value)
   *
   * ```ts
   * import { buildPairs, SemanticNode, SemanticValueSep } from "./block.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   * import type { YamlPair } from "@beep/yaml/YamlNode"
   *
   * const key = YamlScalar.make({ value: "name", style: "plain", offset: 0, length: 4 })
   * const pairs: YamlPair[] = []
   * buildPairs([SemanticNode.make({ kind: "Node", node: key }), SemanticValueSep.make({ kind: "ValueSep", offset: 4 })], pairs, "name:", undefined)
   * pairs[0]?.value === null // => true
   * ```
   */
  (items: SemanticItem[], pairs: YamlPair[], text: string, escaped?: Buffer<EscapedComment>): string | undefined
} = dual(
  (args) => A.isArray(args[1]),
  (items: SemanticItem[], pairs: YamlPair[], text: string, escaped?: Buffer<EscapedComment>): string | undefined => {
    const build: PairBuild = PairBuild.make({
      items,
      pairs,
      text,
      index: 0,
      pending: [],
      pendingSpace: false,
      lastEnd: -1,
      lastNode: undefined,
      contentColumn: -1
    })
    while (build.index < items.length) {
      const item = items[build.index]
      if (P.isUndefined(item)) build.index++
      else stepPairBuild(build, item)
    }
    if (A.isReadonlyArrayEmpty(build.pending)) return undefined
    const parts =
      P.isNotUndefined(escaped) && build.contentColumn > 0
        ? partitionEscapedComments(text, build.pending, build.contentColumn, escaped)
        : build.pending
    return joinTerminalRun(text, build.lastEnd, build.lastNode, parts)
  }
)

function keyIsSimple(keyNode: YamlNode | undefined): boolean {
  if (isYamlAlias(keyNode)) return true
  if (!isYamlScalar(keyNode)) return false
  if (P.isString(keyNode.value) && Str.includes("\n")(keyNode.value)) return false
  return keyNode.style !== "block-literal" && keyNode.style !== "block-folded"
}

class ConsumedValue extends S.Opaque<ConsumedValue, { readonly brand: unique symbol }>()(
  S.Struct({
    node: YamlNode.pipe(
      S.NullOr,
      S.mutableKey,
      S.annotateKey({ description: "Consumed value node, or null for an absent value." })
    ),
    nextIdx: S.mutableKey(S.Finite).pipe(
      S.annotateKey({ description: "Cursor immediately after the consumed value." })
    ),
    sameLineComments: StringList.pipe(
      S.mutableKey,
      S.annotateKey({
        description: "Comments on the value separator's line before the value."
      })
    ),
    leadingComments: StringList.pipe(
      S.mutableKey,
      S.annotateKey({ description: "Own-line comments between the separator and value." })
    )
  }).pipe(
    $I.annotate("ConsumedValue", { description: "Structural value-consumption result with writable comment arrays." })
  )
) {}

const consumeValueNode: {
  (items: SemanticItem[], startIdx: number, text: string, sepOffset: number): ConsumedValue | null
  (startIdx: number, text: string, sepOffset: number): (items: SemanticItem[]) => ConsumedValue | null
} = dual(4, (items: SemanticItem[], startIdx: number, text: string, sepOffset: number): ConsumedValue | null => {
  if (startsNextPairKey(items, startIdx, text, sepOffset)) return null
  const consumed: ConsumedValue = ConsumedValue.make({
    node: null,
    nextIdx: startIdx,
    sameLineComments: [],
    leadingComments: []
  })
  const firstOwnLineIdx = gatherValueComments(consumed, items, text, sepOffset)
  const item = items[consumed.nextIdx]
  if (SemanticItem.guards.Node(item)) {
    consumed.node = item.node
    consumed.nextIdx++
    return consumed
  }
  if (firstOwnLineIdx >= 0) {
    consumed.nextIdx = firstOwnLineIdx
    consumed.leadingComments = []
    return consumed
  }
  return consumed.nextIdx > startIdx ? consumed : null
})

const startsNextPairKey: {
  (items: SemanticItem[], startIdx: number, text: string, sepOffset: number): boolean
  (startIdx: number, text: string, sepOffset: number): (items: SemanticItem[]) => boolean
} = dual(4, (items: SemanticItem[], startIdx: number, text: string, sepOffset: number): boolean => {
  const peek = nextNonCommentIndex(items, startIdx)
  const candidate = items[peek]
  if (!SemanticItem.guards.Node(candidate) || !SemanticItem.guards.ValueSep(items[peek + 1])) return false
  return !sameLine(text, sepOffset, candidate.node.offset)
})

const gatherValueComments: {
  (consumed: ConsumedValue, items: SemanticItem[], text: string, sepOffset: number): number
  (items: SemanticItem[], text: string, sepOffset: number): (consumed: ConsumedValue) => number
} = dual(4, (consumed: ConsumedValue, items: SemanticItem[], text: string, sepOffset: number): number => {
  let firstOwnLineIdx = -1
  for (let item = items[consumed.nextIdx]; SemanticItem.guards.Comment(item); item = items[consumed.nextIdx]) {
    if (sameLineSpan(text, sepOffset, item.offset)) {
      consumed.sameLineComments.push(item.comment)
    } else {
      if (firstOwnLineIdx < 0) firstOwnLineIdx = consumed.nextIdx
      consumed.leadingComments.push(item.comment)
    }
    consumed.nextIdx++
  }
  return firstOwnLineIdx
})

const consumeValueNodeForNullKey: {
  (items: SemanticItem[], startIdx: number, text: string, valueSepOffset: number): ConsumedValue | null
  (startIdx: number, text: string, valueSepOffset: number): (items: SemanticItem[]) => ConsumedValue | null
} = dual(4, (items: SemanticItem[], startIdx: number, text: string, valueSepOffset: number): ConsumedValue | null =>
  consumeValueNode(items, startIdx, text, valueSepOffset)
)

/**
 * Canonical duplicate-key identity for a scalar key.
 *
 * **Details**
 *
 * Two keys collide only if
 * they are the same YAML node: same type *and* value. Resolved JS values alone
 * are ambiguous for numbers — `!!int 1` and `!!float 1.0` both become the JS
 * number `1` yet are distinct keys — so the number branch disambiguates int
 * from float via the source form (or an explicit tag). String/bool/null keys
 * are distinguished by their type prefix, so `1` (int) never collides with
 * `"1"` (string) or `true`.
 *
 * **Example** (Distinguish integer and floating keys)
 *
 * ```ts
 * import { keyIdentity } from "./block.ts"
 * import { YamlScalar } from "@beep/yaml/YamlNode"
 *
 * const integer = YamlScalar.make({ value: 1, style: "plain", offset: 0, length: 1 })
 * const floating = YamlScalar.make({ value: 1, style: "plain", offset: 0, length: 3 })
 * const summary = `${keyIdentity(integer, "1")},${keyIdentity(floating, "1.0")}` // => "i:1,f:1"
 * ```
 *
 * @category getters
 */
export const keyIdentity: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Distinguish integer and floating keys in a pipe)
   *
   * ```ts
   * import { keyIdentity } from "./block.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   * import { pipe } from "effect/Function"
   *
   * const integer = YamlScalar.make({ value: 1, style: "plain", offset: 0, length: 1 })
   * const floating = YamlScalar.make({ value: 1, style: "plain", offset: 0, length: 3 })
   * const summary = `${pipe(integer, keyIdentity("1"))},${keyIdentity(floating, "1.0")}` // => "i:1,f:1"
   * ```
   */
  (text: string): (key: YamlScalar) => string
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Distinguish integer and floating keys)
   *
   * ```ts
   * import { keyIdentity } from "./block.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   *
   * const integer = YamlScalar.make({ value: 1, style: "plain", offset: 0, length: 1 })
   * const floating = YamlScalar.make({ value: 1, style: "plain", offset: 0, length: 3 })
   * const summary = `${keyIdentity(integer, "1")},${keyIdentity(floating, "1.0")}` // => "i:1,f:1"
   * ```
   */
  (key: YamlScalar, text: string): string
} = dual(2, (key: YamlScalar, text: string): string => {
  const v = key.value
  if (P.isNull(v)) return "null"
  return Match.value(v).pipe(
    Match.when(P.isBoolean, (value) => `b:${value}`),
    Match.when(P.isString, (value) => `s:${value}`),
    Match.when(P.isBigInt, (value) => `i:${value.toString()}`),
    Match.when(P.isNumber, (value) => {
      const raw = trimmed(Str.slice(key.offset, key.offset + key.length)(text))
      const tagKind = O.exists(O.fromUndefinedOr(key.tag), Str.includes("float"))
        ? O.some("float" as const)
        : O.exists(O.fromUndefinedOr(key.tag), Str.includes("int"))
          ? O.some("int" as const)
          : O.none<"int" | "float">()
      const kind = O.orElse(tagKind, () => classifyPlainNumeric(raw))
      return `${O.contains(kind, "float") ? "f" : "i"}:${value}`
    }),
    Match.orElse((value) => `o:${scalarText(value)}`)
  )
})

/**
 * Appends duplicate-key warnings for repeated scalar key identities in a mapping.
 *
 * **Details**
 *
 * Collection keys are skipped. Repeated scalar keys are compared using
 * `keyIdentity`, and each repetition contributes a warning at that key's source span.
 *
 * **Example** (Report a repeated string key)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { checkDuplicateKeys } from "./block.ts"
 * import { createState } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 * import { YamlPair, YamlScalar } from "@beep/yaml/YamlNode"
 *
 * const state = createState("name", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const key = YamlScalar.make({ value: "name", style: "plain", offset: 0, length: 4 })
 * const pair = YamlPair.make({ key, value: null })
 * checkDuplicateKeys([pair, pair], state)
 * state.warnings.items()[0]?.code // => "DuplicateKey"
 * ```
 *
 * @category programs
 */
export const checkDuplicateKeys: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Report a repeated string key in a pipe)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { checkDuplicateKeys } from "./block.ts"
   * import { createState } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { YamlPair, YamlScalar } from "@beep/yaml/YamlNode"
   * import { pipe } from "effect/Function"
   *
   * const state = createState("name", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const key = YamlScalar.make({ value: "name", style: "plain", offset: 0, length: 4 })
   * const pair = YamlPair.make({ key, value: null })
   * pipe([pair, pair], checkDuplicateKeys(state))
   * state.warnings.items()[0]?.code // => "DuplicateKey"
   * ```
   */
  (state: ComposerState): (pairs: YamlPair[]) => void
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Report a repeated string key)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { checkDuplicateKeys } from "./block.ts"
   * import { createState } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { YamlPair, YamlScalar } from "@beep/yaml/YamlNode"
   *
   * const state = createState("name", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const key = YamlScalar.make({ value: "name", style: "plain", offset: 0, length: 4 })
   * const pair = YamlPair.make({ key, value: null })
   * checkDuplicateKeys([pair, pair], state)
   * state.warnings.items()[0]?.code // => "DuplicateKey"
   * ```
   */
  (pairs: YamlPair[], state: ComposerState): void
} = dual(2, (pairs: YamlPair[], state: ComposerState): void => {
  const seen = MutableHashSet.empty<string>()
  for (const pair of pairs) {
    if (isYamlScalar(pair.key)) {
      const id = keyIdentity(pair.key, state.text)
      if (MutableHashSet.has(seen, id)) {
        state.warnings.push(
          RawDiagnostic.make({
            code: "DuplicateKey",
            message: `Duplicate key: ${scalarText(pair.key.value)}`,
            offset: pair.key.offset,
            length: pair.key.length
          })
        )
      }
      MutableHashSet.add(seen, id)
    }
  }
})

/**
 * What follows an explicit-key indicator (`?`): a matching value indicator, an inline implicit-key map on the same
 * line, or a plain key.
 *
 * **Details**
 *
 * Made and read only while one block map composes, so it is a `Data.TaggedEnum` rather than a schema.
 *
 * @category models
 */
type ExplicitKeyShape = Data.TaggedEnum<{
  readonly Terminated: { readonly matchIdx: number }
  readonly InlineImplicitMap: { readonly endIdx: number }
  readonly Simple: {}
}>

const ExplicitKeyShape = Data.taggedEnum<ExplicitKeyShape>()

const scanExplicitKeyShape: {
  (children: readonly CstNode[], qIdx: number, qCol: number, text: string, qOffset: number): ExplicitKeyShape
  (qIdx: number, qCol: number, text: string, qOffset: number): (children: readonly CstNode[]) => ExplicitKeyShape
} = dual(
  5,
  (children: readonly CstNode[], qIdx: number, qCol: number, text: string, qOffset: number): ExplicitKeyShape => {
    const qLine = lineCol(text, qOffset).line
    let inlineColonOnQLine = false
    let endIdx = children.length
    for (let j = qIdx + 1; j < children.length; j++) {
      const kind = classifyExplicitKeyToken(children[j], qCol, qLine, text)
      if (kind === "terminate") return ExplicitKeyShape.Terminated({ matchIdx: j })
      if (kind === "sibling") {
        endIdx = j
        break
      }
      inlineColonOnQLine = inlineColonOnQLine || kind === "inline"
    }
    if (inlineColonOnQLine) return ExplicitKeyShape.InlineImplicitMap({ endIdx })
    return ExplicitKeyShape.Simple()
  }
)

const classifyExplicitKeyToken: {
  (c: CstNode | undefined, qCol: number, qLine: number, text: string): "terminate" | "inline" | "sibling" | "none"
  (qCol: number, qLine: number, text: string): (c: CstNode | undefined) => "terminate" | "inline" | "sibling" | "none"
} = dual(
  4,
  (c: CstNode | undefined, qCol: number, qLine: number, text: string): "terminate" | "inline" | "sibling" | "none" => {
    if (!CstNodeType.is.Whitespace(c?.type)) return "none"
    if (c.source === ":") return explicitKeyColonKind({ position: lineCol(text, c.offset), qCol, qLine })
    return c.source === "?" && lineCol(text, c.offset).column === qCol ? "sibling" : "none"
  }
)

const explicitKeyColonKind = ({
  position,
  qCol,
  qLine
}: {
  readonly position: { readonly line: number; readonly column: number }
  readonly qCol: number
  readonly qLine: number
}): "terminate" | "inline" | "none" => {
  if (position.column === qCol) return "terminate"
  return position.line === qLine ? "inline" : "none"
}

const wasIntroducedByExplicitKeyIndicator: {
  (text: string, offset: number): boolean
  (offset: number): (text: string) => boolean
} = dual(2, (text: string, offset: number): boolean => {
  const i = lastNonBlankBefore(text, offset, true)
  if (i < 0 || text[i] !== "?") return false
  if (i === 0) return true
  const prev = text[i - 1]
  return prev === " " || prev === "\t" || prev === "\n" || prev === "\r"
})

/**
 * Validate that implicit mapping keys do not span multiple lines.
 *
 * **Details**
 *
 * YAML 1.2 §7.4.2 requires implicit keys to fit on a single line.
 *
 * **Example** (Reject a multiline quoted key)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { checkMultilineImplicitKeys } from "./block.ts"
 * import { createState } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 * import { YamlPair, YamlScalar } from "@beep/yaml/YamlNode"
 *
 * const state = createState("'a\nb'", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const key = YamlScalar.make({ value: "a b", style: "single-quoted", offset: 0, length: 5 })
 * checkMultilineImplicitKeys([YamlPair.make({ key, value: null })], state)
 * state.errors.items()[0]?.message // => "Implicit mapping key must not span multiple lines"
 * ```
 *
 * @category programs
 */
export const checkMultilineImplicitKeys: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Reject a multiline quoted key in a pipe)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { checkMultilineImplicitKeys } from "./block.ts"
   * import { createState } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { YamlPair, YamlScalar } from "@beep/yaml/YamlNode"
   * import { pipe } from "effect/Function"
   *
   * const state = createState("'a\nb'", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const key = YamlScalar.make({ value: "a b", style: "single-quoted", offset: 0, length: 5 })
   * pipe([YamlPair.make({ key, value: null })], checkMultilineImplicitKeys(state, undefined))
   * state.errors.items()[0]?.message // => "Implicit mapping key must not span multiple lines"
   * ```
   */
  (state: ComposerState, items?: readonly SemanticItem[]): (pairs: readonly YamlPair[]) => void
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Reject a multiline quoted key)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { checkMultilineImplicitKeys } from "./block.ts"
   * import { createState } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { YamlPair, YamlScalar } from "@beep/yaml/YamlNode"
   *
   * const state = createState("'a\nb'", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const key = YamlScalar.make({ value: "a b", style: "single-quoted", offset: 0, length: 5 })
   * checkMultilineImplicitKeys([YamlPair.make({ key, value: null })], state, undefined)
   * state.errors.items()[0]?.message // => "Implicit mapping key must not span multiple lines"
   * ```
   */
  (pairs: readonly YamlPair[], state: ComposerState, items?: readonly SemanticItem[]): void
} = dual(
  (args) => A.isArray(args[0]),
  (pairs: readonly YamlPair[], state: ComposerState, items?: readonly SemanticItem[]): void => {
    for (const pair of pairs) checkImplicitKeySpan(pair.key, state)
    if (P.isUndefined(items)) return
    for (let i = 0; i < items.length; i++) checkImplicitKeySeparatorLine(items, i, state)
  }
)

const keySpanRevealsLineBreak = (key: YamlNode): boolean => {
  if (YamlNode.guards.YamlScalar(key)) return key.style === "single-quoted" || key.style === "double-quoted"
  return YamlNode.isAnyOf(["YamlMap", "YamlSeq"])(key) && key.style === "flow"
}

const checkImplicitKeySpan: {
  (key: YamlNode, state: ComposerState): void
  (state: ComposerState): (key: YamlNode) => void
} = dual(2, (key: YamlNode, state: ComposerState): void => {
  const isSyntheticNullKey = !hasWidth(key)
  if (isSyntheticNullKey) return
  if (wasIntroducedByExplicitKeyIndicator(state.text, key.offset)) return
  if (keySpanRevealsLineBreak(key)) reportMultilineImplicitKey(state, key)
})

const scalarKeyCandidate = (item: SemanticItem | undefined): YamlNode | undefined => {
  if (!SemanticItem.guards.Node(item) && !SemanticItem.guards.Key(item)) return undefined
  const node = item.node
  return YamlNode.guards.YamlScalar(node) && hasWidth(node) ? node : undefined
}

const nextNonCommentIndex: {
  (items: readonly SemanticItem[], from: number): number
  (from: number): (items: readonly SemanticItem[]) => number
} = dual(2, (items: readonly SemanticItem[], from: number): number => {
  let j = from
  while (j < items.length && SemanticItem.guards.Comment(items[j])) j++
  return j
})

const checkImplicitKeySeparatorLine: {
  (items: readonly SemanticItem[], i: number, state: ComposerState): void
  (i: number, state: ComposerState): (items: readonly SemanticItem[]) => void
} = dual(3, (items: readonly SemanticItem[], i: number, state: ComposerState): void => {
  const node = scalarKeyCandidate(items[i])
  if (P.isUndefined(node)) return
  const next = items[nextNonCommentIndex(items, i + 1)]
  if (!SemanticItem.guards.ValueSep(next)) return
  const keyEndLine = lineCol(state.text, node.offset + node.length - 1).line
  if (keyEndLine !== lineCol(state.text, next.offset).line) {
    reportSpan(state, "UnexpectedToken", "Implicit mapping key and value indicator must be on the same line", node)
  }
})

/**
 * Check for non-trivial CST content on the same line after a completed value node.
 *
 * **Details**
 *
 * Used to detect trailing content after quoted scalars and flow collections.
 * Skips if the next non-trivia content is a ":" (value-sep), since that means
 * this node is actually a key, not a value.
 *
 * **Example** (Detect text after a quoted value)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { checkTrailingContentOnSameLine } from "./block.ts"
 * import { createState } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 * import { CstNode } from "../cst.ts"
 *
 * const state = createState("'a' b", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const value: CstNode = CstNode.make({ type: "FlowScalar", source: "'a'", offset: 0, length: 3 })
 * const next: CstNode = CstNode.make({ type: "FlowScalar", source: "b", offset: 4, length: 1 })
 * checkTrailingContentOnSameLine([next], 0, value, state)
 * state.errors.items()[0]?.message // => "Trailing content after value on same line"
 * ```
 *
 * @category programs
 */
export const checkTrailingContentOnSameLine: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Detect text after a quoted value in a pipe)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { checkTrailingContentOnSameLine } from "./block.ts"
   * import { createState } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { CstNode } from "../cst.ts"
   * import { pipe } from "effect/Function"
   *
   * const state = createState("'a' b", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const value: CstNode = CstNode.make({ type: "FlowScalar", source: "'a'", offset: 0, length: 3 })
   * const next: CstNode = CstNode.make({ type: "FlowScalar", source: "b", offset: 4, length: 1 })
   * pipe([next], checkTrailingContentOnSameLine(0, value, state))
   * state.errors.items()[0]?.message // => "Trailing content after value on same line"
   * ```
   */
  (startIdx: number, valueNode: CstNode, state: ComposerState): (children: readonly CstNode[]) => void
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Detect text after a quoted value)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { checkTrailingContentOnSameLine } from "./block.ts"
   * import { createState } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { CstNode } from "../cst.ts"
   *
   * const state = createState("'a' b", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const value: CstNode = CstNode.make({ type: "FlowScalar", source: "'a'", offset: 0, length: 3 })
   * const next: CstNode = CstNode.make({ type: "FlowScalar", source: "b", offset: 4, length: 1 })
   * checkTrailingContentOnSameLine([next], 0, value, state)
   * state.errors.items()[0]?.message // => "Trailing content after value on same line"
   * ```
   */
  (children: readonly CstNode[], startIdx: number, valueNode: CstNode, state: ComposerState): void
} = dual(4, (children: readonly CstNode[], startIdx: number, valueNode: CstNode, state: ComposerState): void => {
  const valueEnd = valueNode.offset + valueNode.length
  for (let j = startIdx; j < children.length; j++) {
    const next = children[j]
    if (P.isUndefined(next) || isBlankWhitespaceToken(next)) continue
    if (!endsTrailingContentScan(next) && sameLine(state.text, valueEnd - 1, next.offset)) {
      reportSpan(state, "UnexpectedToken", "Trailing content after value on same line", next)
    }
    return
  }
})

const endsTrailingContentScan = (next: CstNode): boolean =>
  CstNodeType.is.Newline(next.type) || CstNodeType.is.Comment(next.type) || isPunctuationToken(next, ":")

const validateQuotedScalarContinuationIndent: {
  (scalar: CstNode, state: ComposerState, parentKeyColumn: number): void
  (state: ComposerState, parentKeyColumn: number): (scalar: CstNode) => void
} = dual(3, (scalar: CstNode, state: ComposerState, parentKeyColumn: number): void => {
  if (parentKeyColumn < 0) return
  const text = state.text
  const end = Math.min(scalar.offset + scalar.length, text.length)
  let nl = indexOfLineFeed(text, scalar.offset, end)
  while (nl < end) {
    const lineStart = nl + 1
    const contentStart = skipIndentChars(text, lineStart, end)
    if (contentStart >= end) return
    if (text[contentStart] !== "\n" && contentStart - lineStart <= parentKeyColumn) {
      reportSpan(
        state,
        "InvalidIndentation",
        "Multi-line quoted scalar continuation must be indented past the parent key",
        {
          offset: contentStart,
          length: 1
        }
      )
      return
    }
    nl = indexOfLineFeed(text, contentStart, end)
  }
})

const indexOfLineFeed = scanWhile((ch) => ch !== "\n")

const skipIndentChars = scanWhile((ch) => ch === " " || ch === "\t")

const validateNoDoubleAnchorOnScalar: {
  (
    scalar: CstNode,
    children: readonly CstNode[],
    idx: number,
    outerMeta: NodeMeta,
    pendingMeta: NodeMeta,
    state: ComposerState
  ): void
  (
    children: readonly CstNode[],
    idx: number,
    outerMeta: NodeMeta,
    pendingMeta: NodeMeta,
    state: ComposerState
  ): (scalar: CstNode) => void
} = dual(
  6,
  (
    scalar: CstNode,
    children: readonly CstNode[],
    idx: number,
    outerMeta: NodeMeta,
    pendingMeta: NodeMeta,
    state: ComposerState
  ): void => {
    const message = duplicateMetaMessage(outerMeta)(pendingMeta)
    if (P.isUndefined(message) || scalarStartsMapKey(children)(idx)) return
    state.errors.push(
      RawDiagnostic.make({
        code: "UnexpectedToken",
        message,
        offset: scalar.offset,
        length: scalar.length
      })
    )
  }
)

const duplicateMetaMessage =
  (outerMeta: NodeMeta) =>
  (pendingMeta: NodeMeta): string | undefined => {
    if (P.isNotUndefined(outerMeta.anchor) && P.isNotUndefined(pendingMeta.anchor)) {
      return "Scalar cannot have two anchor declarations"
    }
    if (P.isNotUndefined(outerMeta.tag) && P.isNotUndefined(pendingMeta.tag)) {
      return "Scalar cannot have two tag declarations"
    }
    return undefined
  }

const scalarStartsMapKey =
  (children: readonly CstNode[]) =>
  (idx: number): boolean => {
    if (hasValueSepAfterInList(children, idx + 1)) return true
    const nextContent = findNextContentInList(children, idx + 1)
    return CstNodeType.is.BlockMap(nextContent?.node.type) && !hasValueSepBetween(children, idx + 1, nextContent.idx)
  }

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-tabs-as-indentation.md
const validateNoTabAfterContinuationValueSep: {
  (colonChild: CstNode, children: readonly CstNode[], idx: number, state: ComposerState): void
  (children: readonly CstNode[], idx: number, state: ComposerState): (colonChild: CstNode) => void
} = dual(4, (colonChild: CstNode, children: readonly CstNode[], idx: number, state: ComposerState): void => {
  const col = lineCol(state.text, colonChild.offset).column
  if (col !== lineIndentColumn(state.text, colonChild.offset)) return
  let sawTab = false
  for (let j = idx + 1; j < children.length; j++) {
    const c = children[j]
    if (P.isUndefined(c)) continue
    if (!CstNodeType.is.Whitespace(c.type)) {
      reportTabBeforeValue(colonChild, c, sawTab, state)
      return
    }
    sawTab = sawTab || Str.includes("\t")(c.source)
  }
})

const reportTabBeforeValue: {
  (colonChild: CstNode, next: CstNode, sawTab: boolean, state: ComposerState): void
  (next: CstNode, sawTab: boolean, state: ComposerState): (colonChild: CstNode) => void
} = dual(4, (colonChild: CstNode, next: CstNode, sawTab: boolean, state: ComposerState): void => {
  if (CstNodeType.is.Newline(next.type) || !sawTab || !sameLine(state.text, colonChild.offset, next.offset)) return
  reportSpan(state, "TabIndentation", "Tab character cannot be used as indentation after a value indicator", colonChild)
})

const precededByExplicitKeyMarker: {
  (children: readonly CstNode[], idx: number): boolean
  (idx: number): (children: readonly CstNode[]) => boolean
} = dual(2, (children: readonly CstNode[], idx: number): boolean => {
  const c = precedingNonTriviaChild(children, idx)
  if (P.isUndefined(c)) return false
  return (
    (CstNodeType.is.BlockSeq(c.type) && !hasWidth(c)) ||
    (CstNodeType.is.BlockMap(c.type) && trimmedEnd(c.source) === "?")
  )
})

const precedingNonTriviaChild: {
  (children: readonly CstNode[], idx: number): CstNode | undefined
  (idx: number): (children: readonly CstNode[]) => CstNode | undefined
} = dual(2, (children: readonly CstNode[], idx: number): CstNode | undefined => {
  for (let j = idx - 1; j >= 0; j--) {
    const c = children[j]
    if (
      P.isNotUndefined(c) &&
      !CstNodeType.is.Whitespace(c.type) &&
      !CstNodeType.is.Newline(c.type) &&
      !CstNodeType.is.Comment(c.type)
    )
      return c
  }
  return undefined
})

const validatePropertyContinuationColumn: {
  (
    property: CstNode,
    state: ComposerState,
    afterValueSep: boolean,
    lastValueSepOffset: number,
    parentKeyColumn: number
  ): void
  (
    state: ComposerState,
    afterValueSep: boolean,
    lastValueSepOffset: number,
    parentKeyColumn: number
  ): (property: CstNode) => void
} = dual(
  5,
  (
    property: CstNode,
    state: ComposerState,
    afterValueSep: boolean,
    lastValueSepOffset: number,
    parentKeyColumn: number
  ): void => {
    if (!afterValueSep) return
    if (parentKeyColumn < 0) return
    if (lastValueSepOffset >= 0 && sameLine(state.text, lastValueSepOffset, property.offset)) {
      return
    }
    const col = lineCol(state.text, property.offset).column
    if (col <= parentKeyColumn) {
      state.errors.push(
        RawDiagnostic.make({
          code: "InvalidIndentation",
          message: "Property (anchor or tag) must be indented past the parent key",
          offset: property.offset,
          length: property.length
        })
      )
    }
  }
)

/**
 * Composes block sequence entries while retaining metadata, comments, and source spans.
 *
 * **Details**
 *
 * Empty entries become null scalars. Nested collections use the shared composer
 * state, and terminal comments belonging to an enclosing scope are passed back
 * through its escaped-comment queue.
 *
 * **Example** (Compose an empty tagged sequence)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { composeBlockSeq } from "./block.ts"
 * import { createState, NodeMeta } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 * import { CstNode } from "../cst.ts"
 *
 * const state = createState("", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const source: CstNode = CstNode.make({ type: "BlockSeq", source: "", offset: 0, length: 0 })
 * const seq = composeBlockSeq(source, state, NodeMeta.make({ tag: "!!seq" }))
 * const summary = `${seq.style}:${seq.items.length}:${seq.tag}` // => "block:0:!!seq"
 * ```
 *
 * @category converting
 */
export const composeBlockSeq: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Compose an empty tagged sequence in a pipe)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeBlockSeq } from "./block.ts"
   * import { createState, NodeMeta } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { CstNode } from "../cst.ts"
   * import { pipe } from "effect/Function"
   *
   * const state = createState("", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const source: CstNode = CstNode.make({ type: "BlockSeq", source: "", offset: 0, length: 0 })
   * const seq = pipe(source, composeBlockSeq(state, NodeMeta.make({ tag: "!!seq" })))
   * const summary = `${seq.style}:${seq.items.length}:${seq.tag}` // => "block:0:!!seq"
   * ```
   */
  (state: ComposerState, meta?: NodeMeta): (cst: CstNode) => YamlSeq
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Compose an empty tagged sequence)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeBlockSeq } from "./block.ts"
   * import { createState, NodeMeta } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { CstNode } from "../cst.ts"
   *
   * const state = createState("", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const source: CstNode = CstNode.make({ type: "BlockSeq", source: "", offset: 0, length: 0 })
   * const seq = composeBlockSeq(source, state, NodeMeta.make({ tag: "!!seq" }))
   * const summary = `${seq.style}:${seq.items.length}:${seq.tag}` // => "block:0:!!seq"
   * ```
   */
  (cst: CstNode, state: ComposerState, meta?: NodeMeta): YamlSeq
} = dual(
  (args) => P.hasProperty(args[0], "source"),
  (cst: CstNode, state: ComposerState, meta?: NodeMeta): YamlSeq => {
    if (!enterNesting(state, cst)) {
      return YamlSeq.make({
        items: [],
        style: "block",
        offset: cst.offset,
        length: cst.length
      })
    }
    const parsed = composeBlockSeqInner({ cst, state, meta })
    exitNesting(state)
    return parsed
  }
)

/**
 * The comment-attribution fields a sequence walk carries: own-line comments awaiting the next item, whether that item
 * gets `spaceBefore`, and where the last pushed item ended.
 *
 * **Example** (List the shared attribution fields)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as R from "effect/Record"
 * import { seqAttributionFields } from "./block.ts"
 *
 * A.join(R.keys(seqAttributionFields), ",") // => "pending,pendingSpace,lastItemEnd"
 * ```
 *
 * @category models
 */
export const seqAttributionFields = {
  pending: PendingCommentList.pipe(
    S.mutableKey,
    S.annotateKey({ description: "Own-line comments awaiting the next item." }),
    $I.annotate("Pending", { description: "Own-line comments awaiting the next item." })
  ),
  pendingSpace: S.mutableKey(S.Boolean).pipe(
    S.annotateKey({ description: "Whether the next item gets `spaceBefore`." }),
    $I.annotate("PendingSpace", { description: "Whether the next item gets `spaceBefore`." })
  ),
  lastItemEnd: S.mutableKey(S.Finite).pipe(
    S.annotateKey({ description: "End offset of the last pushed item, or -1." }),
    $I.annotate("LastItemEnd", { description: "End offset of the last pushed item, or -1." })
  )
}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-comments-on-nodes.md
class BlockSeqScan extends S.Opaque<BlockSeqScan, { readonly brand: unique symbol }>()(
  S.Struct({
    children: CstNodeList.pipe(S.annotateKey({ description: "Block-sequence CST children being composed." })),
    index: S.mutableKey(S.Finite).pipe(S.annotateKey({ description: "Cursor into the children." })),
    items: YamlNodeList.pipe(S.annotateKey({ description: "Sequence items composed so far." })),
    seqIndent: S.Finite.pipe(S.annotateKey({ description: "Indent column of the sequence's first line." })),
    pendingMeta: NodeMeta.pipe(
      S.mutableKey,
      S.annotateKey({ description: "Anchor and tag awaiting the upcoming entry content." })
    ),
    outerMeta: NodeMeta.pipe(
      S.mutableKey,
      S.annotateKey({ description: "Anchor and tag committed across a newline." })
    ),
    sawEntry: S.mutableKey(S.Boolean).pipe(
      S.annotateKey({ description: "Whether a `-` indicator still awaits its content." })
    ),
    sawNewlineSincePending: S.mutableKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether a newline followed the most recent pending property."
      })
    ),
    ...seqAttributionFields,
    lastItemNode: YamlNode.pipe(
      S.UndefinedOr,
      S.mutableKey,
      S.annotateKey({
        description:
          "The last pushed item node; a blank line inside a keep-chomped item's span is content, not spaceBefore."
      })
    )
  }).pipe(
    $I.annotate("BlockSeqScan", {
      description: "Structural state of the block-sequence composition walk, constructed directly."
    })
  )
) {}

type SeqPush = {
  (scan: BlockSeqScan, state: ComposerState, node: YamlNode): void
  (state: ComposerState, node: YamlNode): (scan: BlockSeqScan) => void
}

const seqPush = (body: (scan: BlockSeqScan, state: ComposerState, node: YamlNode) => void): SeqPush => dual(3, body)

const acceptSeqOwnLineComment: {
  (scan: BlockSeqScan, text: string, cText: string, cOff: number): void
  (text: string, cText: string, cOff: number): (scan: BlockSeqScan) => void
} = dual(4, (scan: BlockSeqScan, text: string, cText: string, cOff: number): void => {
  const blankAbove =
    cOff >= 0 && hasBlankLineAbove(text, cOff) && !blankAboveIsKeepChompContent(text, cOff, scan.lastItemNode)
  const firstOfRun = A.isReadonlyArrayEmpty(scan.pending)
  if (blankAbove && firstOfRun && scan.lastItemEnd >= 0) scan.pendingSpace = true
  scan.pending.push(
    PendingComment.make({
      text: cText,
      offset: cOff,
      blankAbove: blankAbove && !firstOfRun
    })
  )
})

const takeSeqCommentBefore: {
  (scan: BlockSeqScan, text: string, node: YamlNode): O.Option<string>
  (text: string, node: YamlNode): (scan: BlockSeqScan) => O.Option<string>
} = dual(3, (scan: BlockSeqScan, text: string, node: YamlNode): O.Option<string> => {
  const commentBefore = joinPendingComments(scan.pending)
  if (!hasWidth(node) || !hasBlankLineAbove(text, node.offset)) return commentBefore
  if (O.isSome(commentBefore)) return O.some(`${commentBefore.value}\n`)
  if (
    !scan.pendingSpace &&
    scan.lastItemEnd >= 0 &&
    !blankAboveIsKeepChompContent(text, node.offset, scan.lastItemNode)
  ) {
    scan.pendingSpace = true
  }
  return commentBefore
})

const pushSeqItem: SeqPush = seqPush((scan, state, node) => {
  const commentBefore = takeSeqCommentBefore(scan, state.text, node)
  const decorated =
    O.isSome(commentBefore) || scan.pendingSpace
      ? withCommentFields(node, leadingCommentFields(commentBefore, scan.pendingSpace))
      : node
  scan.pending = []
  scan.pendingSpace = false
  scan.items.push(decorated)
  scan.lastItemEnd = node.offset + node.length
  scan.lastItemNode = node
  for (const ec of state.escapedComments.items()) acceptSeqOwnLineComment(scan, state.text, ec.text, ec.offset)
  state.escapedComments.replace([])
})

const pushSeqValue: SeqPush = seqPush((scan, state, node) => {
  scan.pendingMeta = NodeMeta.make({})
  scan.outerMeta = NodeMeta.make({})
  scan.sawEntry = false
  pushSeqItem(scan, state, node)
})

const pushConsumedSeqItem: SeqPush = seqPush((scan, state, node) => {
  scan.sawNewlineSincePending = false
  pushSeqValue(scan, state, node)
})

const mergeSeqOuterMeta = (scan: BlockSeqScan): void => {
  scan.pendingMeta = NodeMeta.make(Struct.assign(scan.outerMeta, scan.pendingMeta))
}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-properties-split-at-newline.md
const commitSeqOuterIfNewlineSeen = (scan: BlockSeqScan): void => {
  if (scan.sawNewlineSincePending && hasMeta(scan.pendingMeta)) {
    scan.outerMeta = NodeMeta.make(Struct.assign(scan.outerMeta, scan.pendingMeta))
    scan.pendingMeta = NodeMeta.make({})
  }
  scan.sawNewlineSincePending = false
}

const acceptSeqComment = scanStep<BlockSeqScan, void>((scan, child, state) => {
  const cText = rawCommentText(child.source)
  if (A.isArrayNonEmpty(scan.items) && !isOwnLineAt(state.text, child.offset)) {
    const prev = A.lastNonEmpty(scan.items)
    scan.items[scan.items.length - 1] = withCommentFields(prev, CommentFields.make({ comment: cText }))
    return
  }
  acceptSeqOwnLineComment(scan, state.text, cText, child.offset)
})

const acceptSeqEntryIndicator = scanStep<BlockSeqScan, void>((scan, child, state) => {
  if (trimmed(child.source) !== "-") return
  if (scan.sawEntry) {
    const emptyScalar = scalarWithMeta(null, scan.pendingMeta, state, child.offset, 0)
    scan.pendingMeta = NodeMeta.make({})
    scan.outerMeta = NodeMeta.make({})
    pushSeqItem(scan, state, emptyScalar)
  }
  scan.sawEntry = true
})

const nextSignificantBlockMap = (scan: BlockSeqScan): { readonly idx: number; readonly node: CstNode } | undefined => {
  const nextSig = findNextSignificantChild(scan.children, scan.index + 1, true)
  const node = P.isNotNull(nextSig) ? scan.children[nextSig] : undefined
  if (P.isNull(nextSig) || P.isUndefined(node) || !CstNodeType.is.BlockMap(node.type)) return undefined
  return { idx: nextSig, node }
}

const seqImplicitMapMetas = (
  scan: BlockSeqScan
): { readonly keyMeta: NodeMeta | undefined; readonly mapMeta: NodeMeta | undefined } => {
  const detached = scan.sawNewlineSincePending && hasMeta(scan.pendingMeta)
  return detached
    ? { keyMeta: undefined, mapMeta: NodeMeta.make(Struct.assign(scan.outerMeta, scan.pendingMeta)) }
    : { keyMeta: metaOrUndefined(scan.pendingMeta), mapMeta: metaOrUndefined(scan.outerMeta) }
}

const composeSeqImplicitMap = scanStep<BlockSeqScan, boolean>((scan, child, state) => {
  const next = nextSignificantBlockMap(scan)
  if (P.isUndefined(next)) return false
  const { keyMeta, mapMeta } = seqImplicitMapMetas(scan)
  const keyScalar = makeScalar(child, state, keyMeta)
  pushConsumedSeqItem(scan, state, composeBlockMap(next.node, state, keyScalar, mapMeta))
  scan.index = next.idx
  return true
})

const pushMergedSeqScalar = scanStep<BlockSeqScan, boolean>((scan, child, state) => {
  const {
    value: merged,
    nextIdx: mergeEnd,
    partsCount,
    endOffset
  } = collectMultilinePlainScalar(scan.children, scan.index, undefined, state.text)
  if (partsCount <= 1) return false
  const meta = scan.pendingMeta
  const scalar = YamlScalar.make({
    value: resolveScalar(merged, ["plain", meta.tag, state, meta.tagSpan]),
    style: "plain",
    offset: child.offset,
    length: endOffset - child.offset,
    ...O.getSomesStruct({ tag: O.fromUndefinedOr(meta.tag) }),
    ...O.getSomesStruct({ anchor: O.fromUndefinedOr(meta.anchor) })
  })
  if (P.isNotUndefined(meta.anchor) && Str.isNonEmpty(meta.anchor))
    registerAnchor(scalar, meta.anchor, state, child.offset)
  pushSeqValue(scan, state, scalar)
  scan.index = mergeEnd - 1
  return true
})

const composeSeqScalar = scanStep<BlockSeqScan, void>((scan, child, state) => {
  if (composeSeqImplicitMap(scan, child, state)) return
  validateNoDoubleAnchorOnScalar(child, scan.children, scan.index, scan.outerMeta, scan.pendingMeta, state)
  mergeSeqOuterMeta(scan)
  scan.outerMeta = NodeMeta.make({})
  if (isPlainFlowScalarNode(child) && pushMergedSeqScalar(scan, child, state)) return
  pushConsumedSeqItem(scan, state, makeScalar(child, state, metaOrUndefined(scan.pendingMeta)))
})

const composeSeqBlockMap = scanStep<BlockSeqScan, void>((scan, child, state) => {
  if (hasMeta(scan.pendingMeta) && blockMapStartsWithValueSep(child)) {
    const emptyKey = scalarWithMeta(null, scan.pendingMeta, state, child.offset, 0)
    pushConsumedSeqItem(scan, state, composeBlockMap(child, state, emptyKey, metaOrUndefined(scan.outerMeta)))
    return
  }
  mergeSeqOuterMeta(scan)
  pushConsumedSeqItem(scan, state, composeBlockMap(child, state, undefined, metaOrUndefined(scan.pendingMeta)))
})

const composeSeqFlowCollection: {
  (scan: BlockSeqScan, child: CstNode, state: ComposerState, compose: ComposeFlowInBlock): void
  (child: CstNode, state: ComposerState, compose: ComposeFlowInBlock): (scan: BlockSeqScan) => void
} = dual(4, (scan: BlockSeqScan, child: CstNode, state: ComposerState, compose: ComposeFlowInBlock): void => {
  mergeSeqOuterMeta(scan)
  pushSeqValue(
    scan,
    state,
    compose({ child, state, meta: metaOrUndefined(scan.pendingMeta), parentBlockColumn: scan.seqIndent })
  )
  checkTrailingContentOnSameLine(scan.children, scan.index + 1, child, state)
})

interface BlockSeqStep {
  readonly scan: BlockSeqScan
  readonly child: CstNode
  readonly state: ComposerState
}

type BlockSeqHandler = (step: BlockSeqStep) => void

const BLOCK_SEQ_HANDLERS: Partial<Record<CstNodeType, BlockSeqHandler>> = {
  Newline: ({ scan }) => {
    if (hasMeta(scan.pendingMeta)) scan.sawNewlineSincePending = true
  },
  Comment: ({ scan, child, state }) => acceptSeqComment(scan, child, state),
  Whitespace: ({ scan, child, state }) => acceptSeqEntryIndicator(scan, child, state),
  Error: ({ child, state }) => reportUnexpectedContent(state, child),
  Anchor: ({ scan, child, state }) => {
    commitSeqOuterIfNewlineSeen(scan)
    validatePendingProperty(child, scan.pendingMeta, state)
    scan.pendingMeta = NodeMeta.make(Struct.assign(scan.pendingMeta, { anchor: getAnchorName(child, state.text) }))
  },
  Tag: ({ scan, child, state }) => {
    commitSeqOuterIfNewlineSeen(scan)
    validatePendingProperty(child, scan.pendingMeta, state)
    scan.pendingMeta = recordPendingTag(scan.pendingMeta, child, state)
  },
  FlowScalar: ({ scan, child, state }) => composeSeqScalar(scan, child, state),
  BlockScalar: ({ scan, child, state }) => composeSeqScalar(scan, child, state),
  Alias: ({ scan, child, state }) => {
    mergeSeqOuterMeta(scan)
    checkAnchorOnAlias(scan.pendingMeta, child, state)
    pushConsumedSeqItem(scan, state, makeAlias(child, state))
  },
  BlockMap: ({ scan, child, state }) => composeSeqBlockMap(scan, child, state),
  BlockSeq: ({ scan, child, state }) => {
    mergeSeqOuterMeta(scan)
    pushConsumedSeqItem(scan, state, composeBlockSeq(child, state, metaOrUndefined(scan.pendingMeta)))
  },
  FlowMap: ({ scan, child, state }) =>
    composeSeqFlowCollection(scan, child, state, (at) =>
      at.state.flow.composeFlowMap(at.child, at.state, at.meta, at.parentBlockColumn)
    ),
  FlowSeq: ({ scan, child, state }) =>
    composeSeqFlowCollection(scan, child, state, (at) =>
      at.state.flow.composeFlowSeq(at.child, at.state, at.meta, at.parentBlockColumn)
    )
}

const flushSeqTail: {
  (scan: BlockSeqScan, cst: CstNode, state: ComposerState): void
  (cst: CstNode, state: ComposerState): (scan: BlockSeqScan) => void
} = dual(3, (scan: BlockSeqScan, cst: CstNode, state: ComposerState): void => {
  if (scan.sawEntry && !hasMeta(scan.pendingMeta)) {
    pushSeqItem(
      scan,
      state,
      YamlScalar.make({
        value: null,
        style: "plain",
        offset: cst.offset + cst.length,
        length: 0
      })
    )
  }
  if (hasMeta(scan.pendingMeta)) pushSeqItem(scan, state, plainScalarWithMeta("", scan.pendingMeta, state, 0, 0))
})

const seqTrailingComment: {
  (scan: BlockSeqScan, state: ComposerState): string | undefined
  (state: ComposerState): (scan: BlockSeqScan) => string | undefined
} = dual(2, (scan: BlockSeqScan, state: ComposerState): string | undefined => {
  if (A.isReadonlyArrayEmpty(scan.pending)) return undefined
  const parts =
    scan.seqIndent > 0
      ? partitionEscapedComments(state.text, scan.pending, scan.seqIndent, state.escapedComments)
      : scan.pending
  return joinTerminalRun(state.text, scan.lastItemEnd, scan.lastItemNode, parts)
})

/**
 * Joins a collection's own comment from its properties with its trailing comment run, the properties' comment first.
 *
 * **Example** (Join a property comment and a trailing comment)
 *
 * ```ts
 * import { mergeMetaComment } from "./block.ts"
 * import { NodeMeta } from "./state.ts"
 *
 * mergeMetaComment(NodeMeta.make({ comment: "head" }), "tail") === "head\ntail" // => true
 * ```
 *
 * @category formatting
 */
export const mergeMetaComment: {
  /**
   * Data-first: the properties and the trailing comment in one call.
   *
   * **Example** (Join a property comment and a trailing comment)
   *
   * ```ts
   * import { mergeMetaComment } from "./block.ts"
   * import { NodeMeta } from "./state.ts"
   *
   * mergeMetaComment(NodeMeta.make({ comment: "head" }), undefined) // => "head"
   * ```
   */
  (meta: NodeMeta | undefined, trailing: string | undefined): string | undefined
  /**
   * Data-last: the trailing comment first, giving a function of the properties, for a pipe.
   *
   * **Example** (Join a property comment and a trailing comment in a pipe)
   *
   * ```ts
   * import { mergeMetaComment } from "./block.ts"
   * import { pipe } from "effect/Function"
   *
   * pipe(undefined, mergeMetaComment("tail")) // => "tail"
   * ```
   */
  (trailing: string | undefined): (meta: NodeMeta | undefined) => string | undefined
} = dual(2, (meta: NodeMeta | undefined, trailing: string | undefined): string | undefined => {
  const metaComment = meta?.comment
  if (P.isUndefined(metaComment)) return trailing
  return P.isUndefined(trailing) ? metaComment : `${metaComment}\n${trailing}`
})

const composeBlockSeqInner = ({
  cst,
  state,
  meta
}: {
  readonly cst: CstNode
  readonly state: ComposerState
  readonly meta: NodeMeta | undefined
}): YamlSeq => {
  const children = childrenOf(cst)
  const scan: BlockSeqScan = BlockSeqScan.make({
    children,
    index: 0,
    items: [],
    seqIndent: lineIndentColumn(state.text, cst.offset),
    pendingMeta: NodeMeta.make({}),
    outerMeta: NodeMeta.make({}),
    sawEntry: false,
    sawNewlineSincePending: false,
    pending: [],
    pendingSpace: false,
    lastItemEnd: -1,
    lastItemNode: undefined
  })
  for (scan.index = 0; scan.index < children.length; scan.index++) {
    const child = children[scan.index]
    if (P.isNotUndefined(child)) BLOCK_SEQ_HANDLERS[child.type]?.({ scan, child, state })
  }
  flushSeqTail(scan, cst, state)
  const seqComment = mergeMetaComment(meta, seqTrailingComment(scan, state))
  const seqEnd = trimDisownedTrailingComments(
    state.text,
    cst.offset,
    cst.offset + cst.length,
    state.escapedComments.items()
  )
  const seq = YamlSeq.make({
    items: scan.items,
    style: "block",
    offset: cst.offset,
    length: seqEnd - cst.offset,
    ...O.getSomesStruct({ tag: O.fromUndefinedOr(meta?.tag) }),
    ...O.getSomesStruct({ anchor: O.fromUndefinedOr(meta?.anchor) }),
    ...O.getSomesStruct({ comment: O.fromUndefinedOr(seqComment) })
  })

  registerMetaAnchor(seq, meta, state, cst.offset)
  return seq
}

/**
 * Compose a block map from flat document children (no block-map wrapper node).
 *
 * **Details**
 *
 * This happens in multi-document scenarios where the parser doesn't create a block-map node.
 *
 * **Example** (Compose an external key without a wrapper)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { composeFlatBlockMap } from "./block.ts"
 * import { createState } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 * import { CstNode } from "../cst.ts"
 * import { YamlScalar } from "@beep/yaml/YamlNode"
 *
 * const state = createState("name:", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const parent: CstNode = CstNode.make({ type: "Document", source: "name:", offset: 0, length: 5 })
 * const children: CstNode[] = [CstNode.make({ type: "Whitespace", source: ":", offset: 4, length: 1 })]
 * const key = YamlScalar.make({ value: "name", style: "plain", offset: 0, length: 4 })
 * const map = composeFlatBlockMap(children, 0, parent, state, key)
 * const summary = `${map.items.length}:${map.length}` // => "1:5"
 * ```
 *
 * @category converting
 */
export const composeFlatBlockMap: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Compose an external key without a wrapper in a pipe)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeFlatBlockMap } from "./block.ts"
   * import { createState } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { CstNode } from "../cst.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   * import { pipe } from "effect/Function"
   *
   * const state = createState("name:", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const parent: CstNode = CstNode.make({ type: "Document", source: "name:", offset: 0, length: 5 })
   * const children: CstNode[] = [CstNode.make({ type: "Whitespace", source: ":", offset: 4, length: 1 })]
   * const key = YamlScalar.make({ value: "name", style: "plain", offset: 0, length: 4 })
   * const map = pipe(children, composeFlatBlockMap(0, parent, state, key, undefined))
   * const summary = `${map.items.length}:${map.length}` // => "1:5"
   * ```
   */
  (
    startIdx: number,
    parentCst: CstNode,
    state: ComposerState,
    externalFirstKey: YamlNode,
    meta?: NodeMeta
  ): (children: readonly CstNode[]) => YamlMap
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Compose an external key without a wrapper)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeFlatBlockMap } from "./block.ts"
   * import { createState } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { CstNode } from "../cst.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   *
   * const state = createState("name:", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const parent: CstNode = CstNode.make({ type: "Document", source: "name:", offset: 0, length: 5 })
   * const children: CstNode[] = [CstNode.make({ type: "Whitespace", source: ":", offset: 4, length: 1 })]
   * const key = YamlScalar.make({ value: "name", style: "plain", offset: 0, length: 4 })
   * const map = composeFlatBlockMap(children, 0, parent, state, key, undefined)
   * const summary = `${map.items.length}:${map.length}` // => "1:5"
   * ```
   */
  (
    children: readonly CstNode[],
    startIdx: number,
    parentCst: CstNode,
    state: ComposerState,
    externalFirstKey: YamlNode,
    meta?: NodeMeta
  ): YamlMap
} = dual(
  (args) => A.isArray(args[0]),
  (
    children: readonly CstNode[],
    startIdx: number,
    parentCst: CstNode,
    state: ComposerState,
    externalFirstKey: YamlNode,
    meta?: NodeMeta
  ): YamlMap => {
    const remainingChildren = A.drop(children, startIdx)
    const items = flattenBlockMapChildren(remainingChildren, state)
    items.unshift(SemanticKey.make({ kind: "Key", node: externalFirstKey }))

    const pairs = A.empty<YamlPair>()
    const trailingComment = buildPairs(items, pairs, state.text, state.escapedComments)

    if (state.options.uniqueKeys) checkDuplicateKeys(pairs, state)
    checkMultilineImplicitKeys(pairs, state)

    const offset = externalFirstKey.offset
    const end = trimDisownedTrailingComments(
      state.text,
      offset,
      parentCst.offset + parentCst.length,
      state.escapedComments.items()
    )

    return finishBlockMap(pairs, trailingComment, meta, state, offset, end - offset)
  }
)
