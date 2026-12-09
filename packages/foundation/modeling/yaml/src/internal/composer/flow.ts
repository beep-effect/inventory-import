/**
 * Composes flow mappings and flow sequences (`{ }` and `[ ]`) from the CST into YAML AST nodes. A flow collection keeps the source span of each item, so a comment between items is attributed to the right one.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import * as O from "@beep/utils/Option"

import type { YamlPair } from "../../YamlNode.ts"
import { CollectionStyle, YamlMap, YamlNode, YamlSeq } from "../../YamlNode.ts"
import { RawDiagnostic } from "../../YamlRawDocument.schema.ts"
import { childrenOf, hasWidth } from "../cst.ts"
import { CstNode } from "../cst.ts"
import { CstNodeType } from "../cst.ts"
import { $I } from "../identity.ts"
import { isBlank } from "../text.ts"
import { checkAnchorOnAlias, getAnchorName, makeAlias, registerMetaAnchor } from "./anchors.ts"
import {
  SemanticItem,
  SemanticKey,
  SemanticNode,
  SemanticValueSep,
  buildPairs,
  checkDuplicateKeys,
  checkMultilineImplicitKeys,
  commentItem,
  validatePendingProperty
} from "./block.ts"
import {
  CommentFields,
  PendingComment,
  blankLineAboveStart,
  hasBlankLineAbove,
  isOwnLineAt,
  joinPendingComments,
  leadingCommentFields,
  withCommentFields
} from "./comments.ts"
import {
  collectMultilineKey,
  collectMultilinePlainScalar,
  getScalarStyle,
  hasValueSepThroughPlainScalars,
  makeScalar,
  plainScalarWithMeta
} from "./scalars.ts"
import type { ComposerState } from "./state.ts"
import { NodeMeta, enterNesting, exitNesting, hasMeta, recordPendingTag, reportUnexpectedContent } from "./state.ts"

const isPunctuation: {
  (node: CstNode | undefined, source: string): boolean
  (source: string): (node: CstNode | undefined) => boolean
} = dual(
  2,
  (node: CstNode | undefined, source: string): boolean =>
    CstNodeType.is.Whitespace(node?.type) && node.source === source
)

const isBlankWhitespace = (node: CstNode | undefined): boolean =>
  CstNodeType.is.Whitespace(node?.type) && isBlank(node.source)

const isPlainFlowScalar = (node: CstNode): boolean =>
  CstNodeType.is.FlowScalar(node.type) && getScalarStyle(node) === "plain"

const isFlowContent = (node: CstNode): boolean =>
  CstNodeType.is.FlowScalar(node.type) ||
  CstNodeType.is.BlockScalar(node.type) ||
  CstNodeType.is.FlowMap(node.type) ||
  CstNodeType.is.FlowSeq(node.type) ||
  CstNodeType.is.Alias(node.type)

const CstNodeList = S.declare((u: unknown): u is ReadonlyArray<CstNode> => A.isArray(u)).pipe(
  $I.annotate("FlowCstNodeList", { description: "CST nodes, held by reference." })
)
const CstNodeBuffer = S.declare((u: unknown): u is Array<CstNode> => A.isArray(u)).pipe(
  $I.annotate("FlowCstNodeBuffer", { description: "CST nodes a walk fills, held by reference." })
)
const CstSegmentList = S.declare((u: unknown): u is Array<Array<CstNode>> => A.isArray(u)).pipe(
  $I.annotate("FlowCstSegmentList", { description: "Comma-delimited segments a walk fills, held by reference." })
)
const SemanticItemList = S.declare((u: unknown): u is Array<SemanticItem> => A.isArray(u)).pipe(
  $I.annotate("FlowSemanticItemList", { description: "Semantic items a walk fills, held by reference." })
)
const YamlNodeList = S.declare((u: unknown): u is Array<YamlNode> => A.isArray(u)).pipe(
  $I.annotate("FlowYamlNodeList", { description: "Nodes a walk fills, held by reference." })
)
const PendingCommentList = S.declare((u: unknown): u is Array<PendingComment> => A.isArray(u)).pipe(
  $I.annotate("FlowPendingCommentList", { description: "Comments awaiting attribution, held by reference." })
)

class FlowSeparatorScan extends S.Opaque<FlowSeparatorScan, { readonly brand: unique symbol }>()(
  S.Struct({
    index: S.mutableKey(S.Finite).pipe(S.annotateKey({ description: "Cursor into the flow collection's children." })),
    colonCount: S.mutableKey(S.Finite).pipe(S.annotateKey({ description: "Colons seen since the last comma." })),
    contentAfterColon: S.mutableKey(S.Finite).pipe(
      S.annotateKey({
        description: "Content tokens seen after the most recent colon."
      })
    ),
    sawContent: S.mutableKey(S.Boolean).pipe(
      S.annotateKey({ description: "Whether content followed the last separator." })
    ),
    separatorRequired: S.mutableKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether a comment ended a scalar, so following content needs a comma."
      })
    ),
    segmentStart: S.mutableKey(S.Finite).pipe(
      S.annotateKey({ description: "Start index of the cached comma segment." })
    ),
    segmentEnd: S.mutableKey(S.Finite).pipe(S.annotateKey({ description: "End index of the cached comma segment." })),
    segment: CstNodeList.pipe(
      S.mutableKey,
      S.annotateKey({ description: "Cached children of the current comma segment." })
    )
  }).pipe(
    $I.annotate("FlowSeparatorScan", {
      description: "Structural state of the flow-separator validation walk, constructed directly."
    })
  )
) {}

const reportMissingComma: {
  (state: ComposerState, node: CstNode): void
  (node: CstNode): (state: ComposerState) => void
} = dual(2, (state: ComposerState, node: CstNode): void => {
  state.errors.push(
    RawDiagnostic.make({
      code: "MalformedFlowCollection",
      message: "Missing comma between flow collection entries",
      offset: node.offset,
      length: node.length
    })
  )
})

const isSeparatorNoise: {
  (child: CstNode, openBracket: string, closeBracket: string): boolean
  (openBracket: string, closeBracket: string): (child: CstNode) => boolean
} = dual(
  3,
  (child: CstNode, openBracket: string, closeBracket: string): boolean =>
    CstNodeType.is.Newline(child.type) ||
    isPunctuation(child, openBracket) ||
    isPunctuation(child, closeBracket) ||
    isBlankWhitespace(child)
)

const resetSeparatorEntry: {
  (scan: FlowSeparatorScan, colonCount: number): void
  (colonCount: number): (scan: FlowSeparatorScan) => void
} = dual(2, (scan: FlowSeparatorScan, colonCount: number): void => {
  scan.colonCount = colonCount
  scan.contentAfterColon = 0
  scan.sawContent = false
  scan.separatorRequired = false
})

const scanSeparatorPunctuation: {
  (scan: FlowSeparatorScan, child: CstNode, state: ComposerState): void
  (child: CstNode, state: ComposerState): (scan: FlowSeparatorScan) => void
} = dual(3, (scan: FlowSeparatorScan, child: CstNode, state: ComposerState): void => {
  if (child.source === ",") {
    resetSeparatorEntry(scan, 0)
    return
  }
  if (child.source !== ":") return
  if (scan.colonCount > 0) reportMissingComma(state, child)
  resetSeparatorEntry(scan, scan.colonCount + 1)
})

const findSegmentEnd: {
  (children: readonly CstNode[], from: number, closeBracket: string): number
  (from: number, closeBracket: string): (children: readonly CstNode[]) => number
} = dual(3, (children: readonly CstNode[], from: number, closeBracket: string): number => {
  let end = from
  while (end < children.length) {
    const next = children[end]
    if (isPunctuation(next, ",") || isPunctuation(next, closeBracket)) break
    end++
  }
  return end
})

const ensureSeparatorSegment: {
  (scan: FlowSeparatorScan, children: readonly CstNode[], closeBracket: string): void
  (children: readonly CstNode[], closeBracket: string): (scan: FlowSeparatorScan) => void
} = dual(3, (scan: FlowSeparatorScan, children: readonly CstNode[], closeBracket: string): void => {
  if (scan.index < scan.segmentEnd) return
  const segmentStart = scan.index
  scan.segmentStart = segmentStart
  scan.segmentEnd = findSegmentEnd(children, segmentStart + 1, closeBracket)
  scan.segment = A.makeBy(scan.segmentEnd - segmentStart, (offset) => A.getUnsafe(children, segmentStart + offset))
})

const consumeSeparatorPlainRun: {
  (scan: FlowSeparatorScan, children: readonly CstNode[], closeBracket: string, state: ComposerState): boolean
  (children: readonly CstNode[], closeBracket: string, state: ComposerState): (scan: FlowSeparatorScan) => boolean
} = dual(
  4,
  (scan: FlowSeparatorScan, children: readonly CstNode[], closeBracket: string, state: ComposerState): boolean => {
    ensureSeparatorSegment(scan, children, closeBracket)
    const cursor = scan.index - scan.segmentStart
    const isNextKey = hasValueSepThroughPlainScalars(scan.segment, cursor + 1)
    const collected = isNextKey
      ? collectMultilineKey(scan.segment, cursor)
      : collectMultilinePlainScalar(scan.segment, cursor, undefined, state.text)
    scan.index = scan.segmentStart + collected.nextIdx - 1
    return isNextKey
  }
)

const scanSeparatorContent: {
  (
    scan: FlowSeparatorScan,
    children: readonly CstNode[],
    child: CstNode,
    closeBracket: string,
    state: ComposerState
  ): void
  (
    children: readonly CstNode[],
    child: CstNode,
    closeBracket: string,
    state: ComposerState
  ): (scan: FlowSeparatorScan) => void
} = dual(
  5,
  (
    scan: FlowSeparatorScan,
    children: readonly CstNode[],
    child: CstNode,
    closeBracket: string,
    state: ComposerState
  ): void => {
    const isNextKey = isPlainFlowScalar(child) && consumeSeparatorPlainRun(scan, children, closeBracket, state)
    if (!isNextKey) scan.contentAfterColon++
    const valueOverflow = scan.colonCount > 0 && scan.contentAfterColon > 1 && !isNextKey
    if (scan.separatorRequired || valueOverflow) reportMissingComma(state, child)
    scan.separatorRequired = false
    scan.sawContent = true
  }
)

const scanSeparatorToken: {
  (
    scan: FlowSeparatorScan,
    children: readonly CstNode[],
    child: CstNode,
    closeBracket: string,
    state: ComposerState
  ): void
  (
    children: readonly CstNode[],
    child: CstNode,
    closeBracket: string,
    state: ComposerState
  ): (scan: FlowSeparatorScan) => void
} = dual(
  5,
  (
    scan: FlowSeparatorScan,
    children: readonly CstNode[],
    child: CstNode,
    closeBracket: string,
    state: ComposerState
  ): void => {
    if (CstNodeType.is.Comment(child.type)) {
      if (scan.sawContent) scan.separatorRequired = true
      return
    }
    if (CstNodeType.is.Whitespace(child.type)) {
      scanSeparatorPunctuation(scan, child, state)
      return
    }
    if (isFlowContent(child)) scanSeparatorContent(scan, children, child, closeBracket, state)
  }
)

const validateFlowSeparators: {
  (children: readonly CstNode[], state: ComposerState, openBracket: string, closeBracket: string): void
  (state: ComposerState, openBracket: string, closeBracket: string): (children: readonly CstNode[]) => void
} = dual(4, (children: readonly CstNode[], state: ComposerState, openBracket: string, closeBracket: string): void => {
  const scan: FlowSeparatorScan = FlowSeparatorScan.make({
    index: 0,
    colonCount: 0,
    contentAfterColon: 0,
    sawContent: false,
    separatorRequired: false,
    segmentStart: 0,
    segmentEnd: 0,
    segment: []
  })
  for (scan.index = 0; scan.index < children.length; scan.index++) {
    const child = children[scan.index]
    if (P.isUndefined(child) || isSeparatorNoise(child, openBracket, closeBracket)) continue
    scanSeparatorToken(scan, children, child, closeBracket, state)
  }
})

const isLineBreakChar = (ch: string | undefined): boolean => ch === "\n" || ch === "\r"

const isIndentChar = (ch: string | undefined): boolean => ch === " " || ch === "\t"

const skipLineBreak: {
  (text: string, i: number): number
  (i: number): (text: string) => number
} = dual(2, (text: string, i: number): number => (text[i] === "\r" && text[i + 1] === "\n" ? i + 2 : i + 1))

const skipIndent: {
  (text: string, from: number, end: number): number
  (from: number, end: number): (text: string) => number
} = dual(3, (text: string, from: number, end: number): number => {
  let i = from
  while (i < end && isIndentChar(text[i])) i++
  return i
})

const findLineBreak: {
  (text: string, from: number, end: number): number
  (from: number, end: number): (text: string) => number
} = dual(3, (text: string, from: number, end: number): number => {
  let i = from
  while (i < end && !isLineBreakChar(text[i])) i++
  return i
})

const validateFlowContentIndent: {
  (state: ComposerState, parentBlockColumn?: number): (cst: CstNode) => void
  (cst: CstNode, state: ComposerState, parentBlockColumn?: number): void
} = dual(
  (args) => P.hasProperty(args[0], "source"),
  (cst: CstNode, state: ComposerState, parentBlockColumn?: number): void => {
    if (P.isUndefined(parentBlockColumn) || parentBlockColumn < 0) return
    const text = state.text
    const end = Math.min(cst.offset + cst.length, text.length)
    let i = findLineBreak(text, cst.offset, end)
    while (i < end) {
      const lineStart = skipLineBreak(text, i)
      const contentStart = skipIndent(text, lineStart, end)
      if (contentStart >= end) return
      if (isUnderIndentedFlowLine(text, contentStart, lineStart, parentBlockColumn, end)) {
        state.errors.push(
          RawDiagnostic.make({
            code: "InvalidIndentation",
            message: "Flow content continuation line must be indented past the parent block",
            offset: contentStart,
            length: 1
          })
        )
        return
      }
      i = findLineBreak(text, contentStart, end)
    }
  }
)

const isUnderIndentedFlowLine: {
  (text: string, contentStart: number, lineStart: number, parentBlockColumn: number, end: number): boolean
  (contentStart: number, lineStart: number, parentBlockColumn: number, end: number): (text: string) => boolean
} = dual(
  5,
  (text: string, contentStart: number, lineStart: number, parentBlockColumn: number, end: number): boolean =>
    !isLineBreakChar(text[contentStart]) &&
    contentStart - lineStart <= parentBlockColumn &&
    !isClosersOnly(text, contentStart, end)
)

const closerLineCharKind = (ch: string | undefined): "break" | "closer" | "filler" | "content" => {
  if (isLineBreakChar(ch)) return "break"
  if (ch === "}" || ch === "]") return "closer"
  return ch === "," || isIndentChar(ch) ? "filler" : "content"
}

const isClosersOnly: {
  (text: string, start: number, end: number): boolean
  (start: number, end: number): (text: string) => boolean
} = dual(3, (text: string, start: number, end: number): boolean => {
  let sawCloser = false
  const limit = Math.min(end, text.length)
  for (let i = start; i < limit; i++) {
    const kind = closerLineCharKind(text[i])
    if (kind === "break") break
    if (kind === "content") return false
    sawCloser = sawCloser || kind === "closer"
  }
  return sawCloser
})

/**
 * Composes a flow mapping CST into YAML nodes with metadata and recovery diagnostics.
 *
 * **Details**
 *
 * Collection nesting is bounded; exceeding the limit records a diagnostic
 * and returns an empty flow collection. Supply the parent block column to
 * validate the indentation of continuation lines. Document-root callers
 * omit that column.
 *
 * **Example** (Compose a flow mapping)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 * import { parseCSTAll } from "../cstParser.ts"
 * import * as O from "effect/Option"
 * import { createState } from "./state.ts"
 *
 * const text = "{answer: 42}"
 * const cst = O.getOrThrow(O.fromUndefinedOr(parseCSTAll(text)[0]?.children?.find(child => child.type === "FlowMap")))
 * const state = createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const collection = composeFlowMap(cst, state)
 * console.log(collection.items.length) // 1
 * ```
 *
 * @category parsing
 */
export const composeFlowMap: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Compose a flow mapping in a pipe)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { parseCSTAll } from "../cstParser.ts"
   * import * as O from "effect/Option"
   * import { createState } from "./state.ts"
   * import { pipe } from "effect/Function"
   *
   * const text = "{answer: 42}"
   * const cst = O.getOrThrow(O.fromUndefinedOr(parseCSTAll(text)[0]?.children?.find(child => child.type === "FlowMap")))
   * const state = createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const collection = pipe(cst, composeFlowMap(state, undefined, undefined))
   * console.log(collection.items.length) // 1
   * ```
   */
  (state: ComposerState, meta?: NodeMeta, parentBlockColumn?: number): (cst: CstNode) => YamlMap
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Compose a flow mapping)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { parseCSTAll } from "../cstParser.ts"
   * import * as O from "effect/Option"
   * import { createState } from "./state.ts"
   *
   * const text = "{answer: 42}"
   * const cst = O.getOrThrow(O.fromUndefinedOr(parseCSTAll(text)[0]?.children?.find(child => child.type === "FlowMap")))
   * const state = createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const collection = composeFlowMap(cst, state, undefined, undefined)
   * console.log(collection.items.length) // 1
   * ```
   */
  (cst: CstNode, state: ComposerState, meta?: NodeMeta, parentBlockColumn?: number): YamlMap
} = dual(
  (args) => P.hasProperty(args[0], "source"),
  (cst: CstNode, state: ComposerState, meta?: NodeMeta, parentBlockColumn?: number): YamlMap => {
    if (!enterNesting(state, cst)) {
      return YamlMap.make({ items: [], style: "flow", offset: cst.offset, length: cst.length })
    }
    const parsed = composeFlowMapInner(cst, state, meta, parentBlockColumn)
    exitNesting(state)
    return parsed
  }
)

const reportUnclosedFlow: {
  (
    cst: CstNode,
    children: readonly CstNode[],
    state: ComposerState,
    brackets: readonly [open: string, close: string],
    message: string
  ): void
  (
    children: readonly CstNode[],
    state: ComposerState,
    brackets: readonly [open: string, close: string],
    message: string
  ): (cst: CstNode) => void
} = dual(
  5,
  (
    cst: CstNode,
    children: readonly CstNode[],
    state: ComposerState,
    brackets: readonly [open: string, close: string],
    message: string
  ): void => {
    const [openBracket, closeBracket] = brackets
    const hasOpen = A.some(children, (c) => isPunctuation(c, openBracket))
    if (!hasOpen || A.some(children, (c) => isPunctuation(c, closeBracket))) return
    state.errors.push(
      RawDiagnostic.make({ code: "MalformedFlowCollection", message, offset: cst.offset, length: cst.length })
    )
  }
)

const mergeMetaComment: {
  (meta: NodeMeta | undefined, trailing: string | undefined): string | undefined
  (trailing: string | undefined): (meta: NodeMeta | undefined) => string | undefined
} = dual(2, (meta: NodeMeta | undefined, trailing: string | undefined): string | undefined => {
  const metaComment = meta?.comment
  if (P.isUndefined(metaComment)) return trailing
  return P.isUndefined(trailing) ? metaComment : `${metaComment}\n${trailing}`
})

const flowCollectionProps = ({
  meta,
  comment
}: {
  readonly meta: NodeMeta | undefined
  readonly comment: string | undefined
}) =>
  O.getSomesStruct({
    tag: O.fromUndefinedOr(meta?.tag),
    anchor: O.fromUndefinedOr(meta?.anchor),
    comment: O.fromUndefinedOr(comment)
  })

const isFlowMapContent = (c: CstNode | undefined): c is CstNode =>
  P.isNotUndefined(c) && !isPunctuation(c, "{") && !isBlankWhitespace(c)

const composeFlowMapInner: {
  (state: ComposerState, meta?: NodeMeta, parentBlockColumn?: number): (cst: CstNode) => YamlMap
  (cst: CstNode, state: ComposerState, meta?: NodeMeta, parentBlockColumn?: number): YamlMap
} = dual(
  (args) => P.hasProperty(args[0], "source"),
  (cst: CstNode, state: ComposerState, meta?: NodeMeta, parentBlockColumn?: number): YamlMap => {
    const children = childrenOf(cst)
    const pairs: YamlPair[] = []

    reportUnclosedFlow(cst, children, state, ["{", "}"], "Unclosed flow mapping (missing `}`)")

    validateFlowContentIndent(cst, state, parentBlockColumn)

    validateFlowSeparators(children, state, "{", "}")

    const contentWithSegmentBoundaries = A.filter(children, isFlowMapContent)

    const items = flattenFlowChildren(contentWithSegmentBoundaries, state)
    const trailingComment = buildPairs(items, pairs, state.text)

    if (state.options.uniqueKeys) checkDuplicateKeys(pairs, state)

    const map = YamlMap.make({
      items: pairs,
      style: "flow",
      offset: cst.offset,
      length: cst.length,
      ...flowCollectionProps({ meta, comment: mergeMetaComment(meta, trailingComment) })
    })

    registerMetaAnchor(map, meta, state, cst.offset)
    return map
  }
)

class FlattenScan extends S.Opaque<FlattenScan, { readonly brand: unique symbol }>()(
  S.Struct({
    items: SemanticItemList.pipe(S.annotateKey({ description: "Semantic items emitted so far." })),
    pendingMeta: NodeMeta.pipe(
      S.mutableKey,
      S.annotateKey({ description: "Anchor and tag awaiting the following node." })
    ),
    explicitKeyOffset: S.mutableKey(S.Finite).pipe(
      S.annotateKey({ description: "Offset of the latest explicit-key indicator." })
    ),
    index: S.mutableKey(S.Finite).pipe(S.annotateKey({ description: "Cursor into the flow children being flattened." }))
  }).pipe(
    $I.annotate("FlattenScan", {
      description: "Structural state of the flow-children flattening walk, constructed directly."
    })
  )
) {}

const pushFlowNode: {
  (scan: FlattenScan, node: YamlNode): void
  (node: YamlNode): (scan: FlattenScan) => void
} = dual(2, (scan: FlattenScan, node: YamlNode): void => {
  scan.pendingMeta = NodeMeta.make({})
  scan.items.push(SemanticNode.make({ kind: "Node", node }))
})

const pendingMetaOrUndefined = (scan: FlattenScan): NodeMeta | undefined =>
  hasMeta(scan.pendingMeta) ? scan.pendingMeta : undefined

const flushPendingFlowMeta: {
  (scan: FlattenScan, state: ComposerState, offset: number): void
  (state: ComposerState, offset: number): (scan: FlattenScan) => void
} = dual(3, (scan: FlattenScan, state: ComposerState, offset: number): void => {
  if (hasMeta(scan.pendingMeta)) pushFlowNode(scan, plainScalarWithMeta("", scan.pendingMeta, state, offset, 0))
})

const lastNonCommentIndex = (items: readonly SemanticItem[]): number => {
  let keyIndex = items.length - 1
  while (keyIndex >= 0 && SemanticItem.guards.Comment(items[keyIndex])) keyIndex--
  return keyIndex
}

const materializeEmptyExplicitKey: {
  (scan: FlattenScan, state: ComposerState): void
  (state: ComposerState): (scan: FlattenScan) => void
} = dual(2, (scan: FlattenScan, state: ComposerState): void => {
  const keyIndex = lastNonCommentIndex(scan.items)
  const last = scan.items[keyIndex]
  if (!SemanticItem.guards.Key(last) || P.isNotUndefined(last.node)) return
  const scalar = plainScalarWithMeta("", scan.pendingMeta, state, scan.explicitKeyOffset, 0)
  scan.pendingMeta = NodeMeta.make({})
  scan.items[keyIndex] = SemanticKey.make({ kind: "Key", node: scalar })
})

const pushExplicitKeyMarker: {
  (scan: FlattenScan, offset: number): void
  (offset: number): (scan: FlattenScan) => void
} = dual(2, (scan: FlattenScan, offset: number): void => {
  scan.explicitKeyOffset = offset
  scan.items.push(SemanticKey.make({ kind: "Key" }))
})

const closeEmptyFlowValue = (scan: FlattenScan): void => {
  const index = lastNonCommentIndex(scan.items)
  const last = scan.items[index]
  if (SemanticItem.guards.ValueSep(last))
    scan.items[index] = SemanticValueSep.make(Struct.assign(last, { closed: true }))
}

const flattenComma: {
  (scan: FlattenScan, child: CstNode, state: ComposerState): void
  (child: CstNode, state: ComposerState): (scan: FlattenScan) => void
} = dual(3, (scan: FlattenScan, child: CstNode, state: ComposerState): void => {
  materializeEmptyExplicitKey(scan, state)
  flushPendingFlowMeta(scan, state, child.offset)
  closeEmptyFlowValue(scan)
})

const flattenValueSep: {
  (scan: FlattenScan, child: CstNode, state: ComposerState): void
  (child: CstNode, state: ComposerState): (scan: FlattenScan) => void
} = dual(3, (scan: FlattenScan, child: CstNode, state: ComposerState): void => {
  if (!hasMeta(scan.pendingMeta)) materializeEmptyExplicitKey(scan, state)
  flushPendingFlowMeta(scan, state, child.offset)
  scan.items.push(SemanticValueSep.make({ kind: "ValueSep", offset: child.offset }))
})

const flattenPunctuation: {
  (scan: FlattenScan, child: CstNode, state: ComposerState): void
  (child: CstNode, state: ComposerState): (scan: FlattenScan) => void
} = dual(3, (scan: FlattenScan, child: CstNode, state: ComposerState): void => {
  if (child.source === ",") {
    flattenComma(scan, child, state)
    return
  }
  if (child.source === ":") {
    flattenValueSep(scan, child, state)
    return
  }
  if (child.source === "?") pushExplicitKeyMarker(scan, child.offset)
})

const isFlowTrivia = (node: CstNode | undefined): boolean =>
  CstNodeType.is.Newline(node?.type) || CstNodeType.is.Comment(node?.type) || isBlankWhitespace(node)

const isTerminalExplicitKeyScalar: {
  (children: readonly CstNode[], index: number, child: CstNode): boolean
  (index: number, child: CstNode): (children: readonly CstNode[]) => boolean
} = dual(3, (children: readonly CstNode[], index: number, child: CstNode): boolean => {
  if (!CstNodeType.is.FlowScalar(child.type) || child.source !== "?") return false
  let next = index + 1
  while (isFlowTrivia(children[next])) next++
  return isPunctuation(children[next], "}")
})

const reportUnspacedCommentIndicator: {
  (child: CstNode, state: ComposerState): void
  (state: ComposerState): (child: CstNode) => void
} = dual(2, (child: CstNode, state: ComposerState): void => {
  if (!Str.startsWith("#")(child.source) || child.offset <= 0) return
  const prev = state.text[child.offset - 1]
  if (prev === " " || prev === "\t" || prev === "\n" || prev === "\r") return
  state.errors.push(
    RawDiagnostic.make({
      code: "UnexpectedToken",
      message: "Comment must be preceded by whitespace",
      offset: child.offset,
      length: child.length
    })
  )
})

const reportBareBlockIndicator: {
  (child: CstNode, state: ComposerState): void
  (state: ComposerState): (child: CstNode) => void
} = dual(2, (child: CstNode, state: ComposerState): void => {
  if (child.source !== "-" && child.source !== "?") return
  state.errors.push(
    RawDiagnostic.make({
      code: "UnexpectedToken",
      message: `Invalid plain scalar '${child.source}' in flow context`,
      offset: child.offset,
      length: child.length
    })
  )
})

const flattenPlainScalar: {
  (scan: FlattenScan, children: readonly CstNode[], child: CstNode, state: ComposerState): void
  (children: readonly CstNode[], child: CstNode, state: ComposerState): (scan: FlattenScan) => void
} = dual(4, (scan: FlattenScan, children: readonly CstNode[], child: CstNode, state: ComposerState): void => {
  reportUnspacedCommentIndicator(child, state)
  reportBareBlockIndicator(child, state)
  if (hasValueSepThroughPlainScalars(children, scan.index + 1)) {
    const { value, nextIdx } = collectMultilineKey(children, scan.index)
    pushFlowNode(scan, plainScalarWithMeta(value, scan.pendingMeta, state, child.offset, child.length))
    scan.index = nextIdx - 1
    return
  }
  const { value, nextIdx, partsCount, endOffset } = collectMultilinePlainScalar(
    children,
    scan.index,
    undefined,
    state.text
  )
  const wholeFoldedSpanLength = partsCount > 1 ? endOffset - child.offset : child.length
  pushFlowNode(scan, plainScalarWithMeta(value, scan.pendingMeta, state, child.offset, wholeFoldedSpanLength))
  scan.index = nextIdx - 1
})

const flattenScalar: {
  (scan: FlattenScan, children: readonly CstNode[], child: CstNode, state: ComposerState): void
  (children: readonly CstNode[], child: CstNode, state: ComposerState): (scan: FlattenScan) => void
} = dual(4, (scan: FlattenScan, children: readonly CstNode[], child: CstNode, state: ComposerState): void => {
  if (isTerminalExplicitKeyScalar(children, scan.index, child)) {
    pushExplicitKeyMarker(scan, child.offset)
    return
  }
  if (isPlainFlowScalar(child)) {
    flattenPlainScalar(scan, children, child, state)
    return
  }
  pushFlowNode(scan, makeScalar(child, state, pendingMetaOrUndefined(scan)))
})

interface FlattenStep {
  readonly scan: FlattenScan
  readonly children: readonly CstNode[]
  readonly child: CstNode
  readonly state: ComposerState
}

type FlattenHandler = (step: FlattenStep) => void

const FLATTEN_HANDLERS: Partial<Record<CstNodeType, FlattenHandler>> = {
  Whitespace: ({ scan, child, state }) => flattenPunctuation(scan, child, state),
  Comment: ({ scan, child }) => {
    scan.items.push(commentItem(child))
  },
  Error: ({ child, state }) => reportUnexpectedContent(state, child),
  Anchor: ({ scan, child, state }) => {
    validatePendingProperty(child, scan.pendingMeta, state)
    scan.pendingMeta = NodeMeta.make(Struct.assign(scan.pendingMeta, { anchor: getAnchorName(child, state.text) }))
  },
  Tag: ({ scan, child, state }) => {
    validatePendingProperty(child, scan.pendingMeta, state)
    scan.pendingMeta = recordPendingTag(scan.pendingMeta, child, state)
  },
  FlowScalar: ({ scan, children, child, state }) => flattenScalar(scan, children, child, state),
  BlockScalar: ({ scan, children, child, state }) => flattenScalar(scan, children, child, state),
  Alias: ({ scan, child, state }) => {
    checkAnchorOnAlias(scan.pendingMeta, child, state)
    pushFlowNode(scan, makeAlias(child, state))
  },
  FlowMap: ({ scan, child, state }) => pushFlowNode(scan, composeFlowMap(child, state, pendingMetaOrUndefined(scan))),
  FlowSeq: ({ scan, child, state }) => pushFlowNode(scan, composeFlowSeq(child, state, pendingMetaOrUndefined(scan)))
}

/**
 * Transforms flow CST children into semantic nodes, keys, value separators, and comments.
 *
 * **Details**
 *
 * Anchors and tags are carried to the following node. At a comma, pending
 * metadata becomes an empty scalar and a node-less explicit key becomes a
 * null key, keeping each entry's metadata within its own boundary.
 *
 * **Example** (Flatten a mapping entry into semantic items)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { childrenOf, hasWidth } from "../cst.ts"
 * import { composeFlowMap, composeFlowSeq, flattenFlowChildren } from "./flow.ts"
 * import { parseCSTAll } from "../cstParser.ts"
 * import * as O from "effect/Option"
 * import { createState } from "./state.ts"
 *
 * const text = "{answer: 42}"
 * const cst = O.getOrThrow(O.fromUndefinedOr(parseCSTAll(text)[0]?.children?.find(child => child.type === "FlowMap")))
 * const state = createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const items = flattenFlowChildren(childrenOf(cst), state)
 * console.log(items.map(item => item.kind).join(",")) // Node,ValueSep,Node
 * ```
 *
 * @category parsing
 */
export const flattenFlowChildren: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Flatten a mapping entry into semantic items in a pipe)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { childrenOf, hasWidth } from "../cst.ts"
   * import { composeFlowMap, composeFlowSeq, flattenFlowChildren } from "./flow.ts"
   * import { parseCSTAll } from "../cstParser.ts"
   * import * as O from "effect/Option"
   * import { createState } from "./state.ts"
   * import { pipe } from "effect/Function"
   *
   * const text = "{answer: 42}"
   * const cst = O.getOrThrow(O.fromUndefinedOr(parseCSTAll(text)[0]?.children?.find(child => child.type === "FlowMap")))
   * const state = createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const items = pipe(childrenOf(cst), flattenFlowChildren(state))
   * console.log(items.map(item => item.kind).join(",")) // Node,ValueSep,Node
   * ```
   */
  (state: ComposerState): (children: readonly CstNode[]) => SemanticItem[]
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Flatten a mapping entry into semantic items)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { childrenOf, hasWidth } from "../cst.ts"
   * import { composeFlowMap, composeFlowSeq, flattenFlowChildren } from "./flow.ts"
   * import { parseCSTAll } from "../cstParser.ts"
   * import * as O from "effect/Option"
   * import { createState } from "./state.ts"
   *
   * const text = "{answer: 42}"
   * const cst = O.getOrThrow(O.fromUndefinedOr(parseCSTAll(text)[0]?.children?.find(child => child.type === "FlowMap")))
   * const state = createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const items = flattenFlowChildren(childrenOf(cst), state)
   * console.log(items.map(item => item.kind).join(",")) // Node,ValueSep,Node
   * ```
   */
  (children: readonly CstNode[], state: ComposerState): SemanticItem[]
} = dual(2, (children: readonly CstNode[], state: ComposerState): SemanticItem[] => {
  const scan: FlattenScan = FlattenScan.make({
    items: [],
    pendingMeta: NodeMeta.make({}),
    explicitKeyOffset: 0,
    index: 0
  })
  for (scan.index = 0; scan.index < children.length; scan.index++) {
    const child = children[scan.index]
    if (P.isNotUndefined(child)) FLATTEN_HANDLERS[child.type]?.({ scan, children, child, state })
  }
  materializeEmptyExplicitKey(scan, state)
  flushPendingFlowMeta(scan, state, 0)
  return scan.items
})

/**
 * Composes a flow sequence CST into YAML nodes with metadata and recovery diagnostics.
 *
 * **Details**
 *
 * Collection nesting is bounded; exceeding the limit records a diagnostic
 * and returns an empty flow collection. Supply the parent block column to
 * validate the indentation of continuation lines. Document-root callers
 * omit that column.
 *
 * **Example** (Compose a flow sequence)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 * import { parseCSTAll } from "../cstParser.ts"
 * import * as O from "effect/Option"
 * import { createState } from "./state.ts"
 *
 * const text = "[1, 2]"
 * const cst = O.getOrThrow(O.fromUndefinedOr(parseCSTAll(text)[0]?.children?.find(child => child.type === "FlowSeq")))
 * const state = createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const collection = composeFlowSeq(cst, state)
 * console.log(collection.items.length) // 2
 * ```
 *
 * @category parsing
 */
export const composeFlowSeq: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Compose a flow sequence in a pipe)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { parseCSTAll } from "../cstParser.ts"
   * import * as O from "effect/Option"
   * import { createState } from "./state.ts"
   * import { pipe } from "effect/Function"
   *
   * const text = "[1, 2]"
   * const cst = O.getOrThrow(O.fromUndefinedOr(parseCSTAll(text)[0]?.children?.find(child => child.type === "FlowSeq")))
   * const state = createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const collection = pipe(cst, composeFlowSeq(state, undefined, undefined))
   * console.log(collection.items.length) // 2
   * ```
   */
  (state: ComposerState, meta?: NodeMeta, parentBlockColumn?: number): (cst: CstNode) => YamlSeq
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Compose a flow sequence)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { parseCSTAll } from "../cstParser.ts"
   * import * as O from "effect/Option"
   * import { createState } from "./state.ts"
   *
   * const text = "[1, 2]"
   * const cst = O.getOrThrow(O.fromUndefinedOr(parseCSTAll(text)[0]?.children?.find(child => child.type === "FlowSeq")))
   * const state = createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const collection = composeFlowSeq(cst, state, undefined, undefined)
   * console.log(collection.items.length) // 2
   * ```
   */
  (cst: CstNode, state: ComposerState, meta?: NodeMeta, parentBlockColumn?: number): YamlSeq
} = dual(
  (args) => P.hasProperty(args[0], "source"),
  (cst: CstNode, state: ComposerState, meta?: NodeMeta, parentBlockColumn?: number): YamlSeq => {
    if (!enterNesting(state, cst)) {
      return YamlSeq.make({ items: [], style: "flow", offset: cst.offset, length: cst.length })
    }
    const parsed = composeFlowSeqInner(cst, state, meta, parentBlockColumn)
    exitNesting(state)
    return parsed
  }
)

const isFlowSeqContent = (c: CstNode): boolean =>
  !CstNodeType.is.Whitespace(c.type) && !CstNodeType.is.Newline(c.type) && !CstNodeType.is.Comment(c.type)

class FlowSeqSegmenter extends S.Opaque<FlowSeqSegmenter, { readonly brand: unique symbol }>()(
  S.Struct({
    segments: CstSegmentList.pipe(S.annotateKey({ description: "Completed comma-delimited segments." })),
    current: CstNodeBuffer.pipe(S.mutableKey, S.annotateKey({ description: "Segment under construction." })),
    seenContent: S.mutableKey(S.Boolean).pipe(
      S.annotateKey({ description: "Whether any entry content has been seen." })
    ),
    lastWasComma: S.mutableKey(S.Boolean).pipe(
      S.annotateKey({ description: "Whether the latest significant token was a comma." })
    )
  }).pipe(
    $I.annotate("FlowSeqSegmenter", {
      description: "Structural state of the flow-sequence comma split, constructed directly."
    })
  )
) {}

const splitFlowSeqAtComma: {
  (seg: FlowSeqSegmenter, comma: CstNode, state: ComposerState): void
  (comma: CstNode, state: ComposerState): (seg: FlowSeqSegmenter) => void
} = dual(3, (seg: FlowSeqSegmenter, comma: CstNode, state: ComposerState): void => {
  const hasContentInSegment = A.some(seg.current, isFlowSeqContent)
  if (!hasContentInSegment && (seg.lastWasComma || !seg.seenContent)) {
    state.errors.push(
      RawDiagnostic.make({
        code: "MalformedFlowCollection",
        message: "Empty entry in flow sequence",
        offset: comma.offset,
        length: 1
      })
    )
  }
  if (A.isReadonlyArrayNonEmpty(seg.current)) seg.segments.push(seg.current)
  seg.current = []
  seg.lastWasComma = true
})

const acceptFlowSeqChild: {
  (seg: FlowSeqSegmenter, child: CstNode, state: ComposerState): void
  (child: CstNode, state: ComposerState): (seg: FlowSeqSegmenter) => void
} = dual(3, (seg: FlowSeqSegmenter, child: CstNode, state: ComposerState): void => {
  if (isPunctuation(child, "[") || isPunctuation(child, "]")) return
  if (isPunctuation(child, ",")) {
    splitFlowSeqAtComma(seg, child, state)
    return
  }
  if (isFlowSeqContent(child)) {
    seg.seenContent = true
    seg.lastWasComma = false
  }
  seg.current.push(child)
})

const splitFlowSeqSegments: {
  (children: readonly CstNode[], state: ComposerState): CstNode[][]
  (state: ComposerState): (children: readonly CstNode[]) => CstNode[][]
} = dual(2, (children: readonly CstNode[], state: ComposerState): CstNode[][] => {
  const seg: FlowSeqSegmenter = FlowSeqSegmenter.make({
    segments: [],
    current: [],
    seenContent: false,
    lastWasComma: false
  })
  for (const child of children) acceptFlowSeqChild(seg, child, state)
  if (A.isReadonlyArrayNonEmpty(seg.current)) seg.segments.push(seg.current)
  return seg.segments
})

// decision: comments-on-nodes
class FlowSeqAttribution extends S.Opaque<FlowSeqAttribution, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "Source text of the document." })),
    items: YamlNodeList.pipe(S.annotateKey({ description: "Sequence items composed so far." })),
    pending: PendingCommentList.pipe(
      S.mutableKey,
      S.annotateKey({ description: "Own-line comments awaiting the next item." })
    ),
    pendingSpace: S.mutableKey(S.Boolean).pipe(
      S.annotateKey({ description: "Whether the next item gets `spaceBefore`." })
    ),
    lastItemEnd: S.mutableKey(S.Finite).pipe(
      S.annotateKey({ description: "End offset of the last pushed item, or -1." })
    ),
    pushedIdx: S.mutableKey(S.Finite).pipe(S.annotateKey({ description: "Index of the last pushed item, or -1." }))
  }).pipe(
    $I.annotate("FlowSeqAttribution", {
      description: "Comment-attribution state of the flow-sequence walk, constructed directly."
    })
  )
) {}

const isBlankBetweenItems: {
  (attr: FlowSeqAttribution, anchorOffset: number): boolean
  (anchorOffset: number): (attr: FlowSeqAttribution) => boolean
} = dual(2, (attr: FlowSeqAttribution, anchorOffset: number): boolean =>
  Num.between(attr.lastItemEnd, { minimum: 0, maximum: blankLineAboveStart(attr.text, anchorOffset) })
)

const acceptOwnLineComment: {
  (attr: FlowSeqAttribution, cText: string, cOff: number): void
  (cText: string, cOff: number): (attr: FlowSeqAttribution) => void
} = dual(3, (attr: FlowSeqAttribution, cText: string, cOff: number): void => {
  const blankAbove = cOff >= 0 && hasBlankLineAbove(attr.text, cOff)
  const firstOfRun = A.isReadonlyArrayEmpty(attr.pending)
  if (blankAbove && firstOfRun && isBlankBetweenItems(attr, cOff)) attr.pendingSpace = true
  attr.pending.push(PendingComment.make({ text: cText, offset: cOff, blankAbove: blankAbove && !firstOfRun }))
})

const takePendingFields: {
  (attr: FlowSeqAttribution, anchorOffset: number): CommentFields
  (anchorOffset: number): (attr: FlowSeqAttribution) => CommentFields
} = dual(2, (attr: FlowSeqAttribution, anchorOffset: number): CommentFields => {
  const joined = joinPendingComments(attr.pending)
  const blankAbove = anchorOffset >= 0 && hasBlankLineAbove(attr.text, anchorOffset)
  if (blankAbove && O.isNone(joined) && !attr.pendingSpace && isBlankBetweenItems(attr, anchorOffset)) {
    attr.pendingSpace = true
  }
  const commentBefore = blankAbove ? O.map(joined, (comment) => `${comment}\n`) : joined
  const fields = leadingCommentFields(commentBefore, attr.pendingSpace)
  attr.pending = []
  attr.pendingSpace = false
  return fields
})

const hasPendingFields = (fields: CommentFields): boolean =>
  P.isNotUndefined(fields.commentBefore) || fields.spaceBefore === true

const pushFlowSeqItem: {
  (attr: FlowSeqAttribution, node: YamlNode, end: number): void
  (node: YamlNode, end: number): (attr: FlowSeqAttribution) => void
} = dual(3, (attr: FlowSeqAttribution, node: YamlNode, end: number): void => {
  attr.items.push(node)
  attr.pushedIdx = attr.items.length - 1
  attr.lastItemEnd = end
})

const segmentContentKeepingNewlines = (segment: readonly CstNode[]): CstNode[] =>
  A.filter(segment, (c) => !isBlankWhitespace(c))

const composeImplicitPairSegment: {
  (attr: FlowSeqAttribution, segment: readonly CstNode[], state: ComposerState): void
  (segment: readonly CstNode[], state: ComposerState): (attr: FlowSeqAttribution) => void
} = dual(3, (attr: FlowSeqAttribution, segment: readonly CstNode[], state: ComposerState): void => {
  const content = segmentContentKeepingNewlines(segment)
  const semItems = flattenFlowChildren(content, state)
  const pairs: YamlPair[] = []
  const segTrailing = buildPairs(semItems, pairs, state.text)
  const hasExplicitKeyIndicator = A.some(segment, (c) => isPunctuation(c, "?"))
  if (!hasExplicitKeyIndicator) checkMultilineImplicitKeys(pairs, state, semItems)
  const firstPair = pairs[0]
  const segFirst = content[0]
  if (P.isUndefined(firstPair) || P.isUndefined(segFirst)) return
  const fields = takePendingFields(attr, segFirst.offset)
  const map = YamlMap.make(
    Struct.assign(
      { items: pairs, style: CollectionStyle.Enum.flow, offset: firstPair.key.offset, length: 0 },
      Struct.assign(fields, O.getSomesStruct({ comment: O.fromUndefinedOr(segTrailing) }))
    )
  )
  pushFlowSeqItem(attr, map, map.offset + map.length)
})

const attributeFlowSeqComment: {
  (attr: FlowSeqAttribution, cText: string, offset: number): void
  (cText: string, offset: number): (attr: FlowSeqAttribution) => void
} = dual(3, (attr: FlowSeqAttribution, cText: string, offset: number): void => {
  if (isOwnLineAt(attr.text, offset) || attr.pushedIdx < 0) {
    acceptOwnLineComment(attr, cText, offset)
    return
  }
  const prev = attr.items[attr.pushedIdx]
  if (P.isNotUndefined(prev))
    attr.items[attr.pushedIdx] = withCommentFields(prev, CommentFields.make({ comment: cText }))
})

const acceptFlowSeqSemanticItem: {
  (attr: FlowSeqAttribution, si: SemanticItem): void
  (si: SemanticItem): (attr: FlowSeqAttribution) => void
} = dual(2, (attr: FlowSeqAttribution, si: SemanticItem): void => {
  if (SemanticItem.guards.Comment(si)) {
    attributeFlowSeqComment(attr, si.comment, si.offset)
    return
  }
  if (!SemanticItem.guards.Node(si)) return
  const fields = takePendingFields(attr, hasWidth(si.node) ? si.node.offset : -1)
  const node = hasPendingFields(fields) ? withCommentFields(si.node, fields) : si.node
  pushFlowSeqItem(attr, node, si.node.offset + si.node.length)
})

const composePlainItemsSegment: {
  (attr: FlowSeqAttribution, segment: readonly CstNode[], state: ComposerState): void
  (segment: readonly CstNode[], state: ComposerState): (attr: FlowSeqAttribution) => void
} = dual(3, (attr: FlowSeqAttribution, segment: readonly CstNode[], state: ComposerState): void => {
  const semItems = flattenFlowChildren(segmentContentKeepingNewlines(segment), state)
  for (const si of semItems) acceptFlowSeqSemanticItem(attr, si)
})

const flowSeqTrailingComment = (attr: FlowSeqAttribution): string | undefined => {
  const [first, ...rest] = attr.pending
  if (P.isUndefined(first)) return undefined
  const joined =
    first.text +
    pipe(
      rest,
      A.map((part) => (part.blankAbove ? `\n\n${part.text}` : `\n${part.text}`)),
      A.join("")
    )
  const leadBlank = attr.lastItemEnd >= 0 && first.offset >= 0 && hasBlankLineAbove(attr.text, first.offset)
  return leadBlank ? `\n${joined}` : joined
}

const composeFlowSeqInner: {
  (state: ComposerState, meta?: NodeMeta, parentBlockColumn?: number): (cst: CstNode) => YamlSeq
  (cst: CstNode, state: ComposerState, meta?: NodeMeta, parentBlockColumn?: number): YamlSeq
} = dual(
  (args) => P.hasProperty(args[0], "source"),
  (cst: CstNode, state: ComposerState, meta?: NodeMeta, parentBlockColumn?: number): YamlSeq => {
    const children = childrenOf(cst)

    validateFlowContentIndent(cst, state, parentBlockColumn)

    validateFlowSeparators(children, state, "[", "]")

    reportUnclosedFlow(cst, children, state, ["[", "]"], "Unclosed flow sequence (missing `]`)")

    const attr: FlowSeqAttribution = FlowSeqAttribution.make({
      text: state.text,
      items: [],
      pending: [],
      pendingSpace: false,
      lastItemEnd: -1,
      pushedIdx: -1
    })
    for (const segment of splitFlowSeqSegments(children, state)) {
      if (A.some(segment, (c) => isPunctuation(c, ":"))) composeImplicitPairSegment(attr, segment, state)
      else composePlainItemsSegment(attr, segment, state)
    }

    const seq = YamlSeq.make({
      items: attr.items,
      style: "flow",
      offset: cst.offset,
      length: cst.length,
      ...flowCollectionProps({ meta, comment: mergeMetaComment(meta, flowSeqTrailingComment(attr)) })
    })

    registerMetaAnchor(seq, meta, state, cst.offset)
    return seq
  }
)
