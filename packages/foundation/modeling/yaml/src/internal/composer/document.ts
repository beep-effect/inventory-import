/**
 * Composes one YAML document from the CST: its directives, its framing markers, its contents and its diagnostics. A document that fails still returns its diagnostics as data, never a thrown error.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import * as O from "@beep/utils/Option"

import type { YamlNode } from "../../YamlNode.ts"
import { YamlAlias, YamlMap, YamlPair, YamlScalar, YamlSeq } from "../../YamlNode.ts"
import type { RawDirective } from "../../YamlRawDocument.schema.ts"
import { RawDiagnostic, RawYamlDocument } from "../../YamlRawDocument.schema.ts"
import { CstNode } from "../cst.ts"
import { childrenOf, hasWidth } from "../cst.ts"
import { CstNodeType } from "../cst.ts"
import { parseCSTAll } from "../cstParser.ts"
import type { ParseOptionsInput } from "../options.ts"
import { capitals, isBlank, trimmed, trimmedEnd } from "../text.ts"
import { checkAnchorOnAlias, getAnchorName, makeAlias } from "./anchors.ts"
import { composeBlockMap, composeBlockSeq, composeFlatBlockMap, validatePendingProperty } from "./block.ts"
import type { EscapedComment } from "./comments.ts"
import { CommentFields, hasBlankLineAbove, hasBlankLineBelow, rawCommentText, withCommentFields } from "./comments.ts"
import { composeFlowMap, composeFlowSeq } from "./flow.ts"
import {
  collectMultilinePlainScalar,
  findNextContentChild,
  getScalarStyle,
  hasBlockMapAfterInList,
  hasValueSepAfter,
  indexOfChild,
  makeScalar,
  plainScalarWithMeta
} from "./scalars.ts"
import type { ComposerState, FlowComposers } from "./state.ts"
import {
  NodeMeta,
  clearMeta,
  collectionProps,
  createState,
  hasMeta,
  recordPendingTag,
  reportUnexpectedContent,
  sameLine
} from "./state.ts"
import { parseDirective, validateTagHandlesInDocument } from "./tags.ts"

const FLOW: FlowComposers = { composeFlowMap, composeFlowSeq }

const isYamlAlias = S.is(YamlAlias)
const isYamlMap = S.is(YamlMap)
const isYamlScalar = S.is(YamlScalar)
const isYamlSeq = S.is(YamlSeq)

const isDocStartMarker = (c: CstNode): boolean => CstNodeType.is.Whitespace(c.type) && c.source === "---"

const isDocEndMarker = (c: CstNode): boolean => CstNodeType.is.Whitespace(c.type) && c.source === "..."

const isBlankWhitespace = (c: CstNode): boolean => CstNodeType.is.Whitespace(c.type) && isBlank(c.source)

const isDirectiveChild = (c: CstNode): boolean => CstNodeType.is.Directive(c.type)

const pushUnexpectedToken: {
  (state: ComposerState, node: CstNode, message: string): void
  (node: CstNode, message: string): (state: ComposerState) => void
} = dual(3, (state: ComposerState, node: CstNode, message: string): void => {
  state.errors.push(
    RawDiagnostic.make({
      code: "UnexpectedToken",
      message,
      offset: node.offset,
      length: node.length
    })
  )
})

const isSameLineSeqDash: {
  (state: ComposerState, meta: CstNode, c: CstNode): boolean
  (meta: CstNode, c: CstNode): (state: ComposerState) => boolean
} = dual(
  3,
  (state: ComposerState, meta: CstNode, c: CstNode): boolean =>
    CstNodeType.is.Whitespace(c.type) && c.source === "-" && sameLine(state.text, meta.offset, c.offset)
)

const isSkippedAfterProperty = (c: CstNode): boolean =>
  CstNodeType.is.Whitespace(c.type) || (CstNodeType.is.BlockSeq(c.type) && !hasWidth(c))

const validateAnchorTagNotFollowedBySeqDashOnSameLine: {
  (meta: CstNode, children: readonly CstNode[], idx: number, state: ComposerState): void
  (children: readonly CstNode[], idx: number, state: ComposerState): (meta: CstNode) => void
} = dual(4, (meta: CstNode, children: readonly CstNode[], idx: number, state: ComposerState): void => {
  for (let j = idx + 1; j < children.length; j++) {
    const c = A.getUnsafe(children, j)
    if (isSameLineSeqDash(state, meta, c)) {
      pushUnexpectedToken(
        state,
        c,
        "Block sequence entry indicator '-' cannot follow an anchor or tag on the same line"
      )
      return
    }
    if (!isSkippedAfterProperty(c)) return
  }
})

const reportSameLineAsDocEnd: {
  (state: ComposerState, marker: CstNode, next: CstNode): void
  (marker: CstNode, next: CstNode): (state: ComposerState) => void
} = dual(3, (state: ComposerState, marker: CstNode, next: CstNode): void => {
  if (sameLine(state.text, marker.offset, next.offset)) {
    pushUnexpectedToken(state, next, "Content on same line as document-end marker")
  }
})

const checkContentAfterDocEnd: {
  (marker: CstNode, children: readonly CstNode[], start: number): (state: ComposerState) => boolean
  (state: ComposerState, marker: CstNode, children: readonly CstNode[], start: number): boolean
} = dual(4, (state: ComposerState, marker: CstNode, children: readonly CstNode[], start: number): boolean => {
  for (let j = start; j < children.length; j++) {
    const next = A.getUnsafe(children, j)
    if (CstNodeType.is.Newline(next.type) || CstNodeType.is.Comment(next.type)) return false
    if (isBlankWhitespace(next)) continue
    reportSameLineAsDocEnd(state, marker, next)
    return true
  }
  return false
})

const checkNextDocumentAfterDocEnd: {
  (state: ComposerState, marker: CstNode, nextDocChildren: readonly CstNode[]): void
  (marker: CstNode, nextDocChildren: readonly CstNode[]): (state: ComposerState) => void
} = dual(3, (state: ComposerState, marker: CstNode, nextDocChildren: readonly CstNode[]): void => {
  for (const next of nextDocChildren) {
    if (CstNodeType.is.Newline(next.type)) return
    if (isBlankWhitespace(next)) continue
    reportSameLineAsDocEnd(state, marker, next)
    return
  }
})

const checkDocumentEndMarkerSameLine: {
  (state: ComposerState, nextDocChildren?: readonly CstNode[]): (children: readonly CstNode[]) => void
  (children: readonly CstNode[], state: ComposerState, nextDocChildren?: readonly CstNode[]): void
} = dual(
  (args) => A.isArray(args[0]),
  (children: readonly CstNode[], state: ComposerState, nextDocChildren?: readonly CstNode[]): void => {
    for (let i = 0; i < children.length; i++) {
      const child = A.getUnsafe(children, i)
      if (!isDocEndMarker(child)) continue
      const found = checkContentAfterDocEnd(state, child, children, i + 1)
      if (!found && P.isNotUndefined(nextDocChildren)) checkNextDocumentAfterDocEnd(state, child, nextDocChildren)
    }
  }
)

const TRAILING_CONTENT_TYPES: ReadonlyArray<CstNodeType> = [
  "FlowScalar",
  "BlockScalar",
  "BlockMap",
  "BlockSeq",
  "FlowMap",
  "FlowSeq",
  "Anchor",
  "Tag",
  "Alias"
]

const MAPPING_KEY_TYPES: ReadonlyArray<CstNodeType> = ["FlowScalar", "BlockScalar", "FlowMap", "FlowSeq"]

const isDocValueBoundary = (c: CstNode): boolean =>
  CstNodeType.is.Whitespace(c.type) && (c.source === "---" || c.source === "..." || c.source === ":")

const isTrailingTrivia = (c: CstNode): boolean =>
  CstNodeType.is.Newline(c.type) || CstNodeType.is.Comment(c.type) || isBlankWhitespace(c)

const findTrailingCandidate: {
  (children: readonly CstNode[], startIdx: number): number
  (startIdx: number): (children: readonly CstNode[]) => number
} = dual(2, (children: readonly CstNode[], startIdx: number): number => {
  for (let j = startIdx; j < children.length; j++) {
    const next = A.getUnsafe(children, j)
    if (isTrailingTrivia(next)) continue
    return isDocValueBoundary(next) ? -1 : j
  }
  return -1
})

const isSiblingMappingKey: {
  (children: readonly CstNode[], j: number, next: CstNode): boolean
  (j: number, next: CstNode): (children: readonly CstNode[]) => boolean
} = dual(3, (children: readonly CstNode[], j: number, next: CstNode): boolean => {
  if (!A.contains(MAPPING_KEY_TYPES, next.type)) return false
  return hasValueSepAfter(children, j + 1) || CstNodeType.is.BlockMap(findNextContentChild(children, j + 1)?.type)
})

const checkTrailingContentAfterDocValue: {
  (startIdx: number, state: ComposerState, allowMappingKey?: boolean): (children: readonly CstNode[]) => void
  (children: readonly CstNode[], startIdx: number, state: ComposerState, allowMappingKey?: boolean): void
} = dual(
  (args) => A.isArray(args[0]),
  (children: readonly CstNode[], startIdx: number, state: ComposerState, allowMappingKey?: boolean): void => {
    const j = findTrailingCandidate(children, startIdx)
    if (j < 0) return
    const next = A.getUnsafe(children, j)
    if (allowMappingKey !== false && isSiblingMappingKey(children, j, next)) return
    if (A.contains(TRAILING_CONTENT_TYPES, next.type)) {
      pushUnexpectedToken(state, next, "Trailing content after document value")
    }
  }
)

const appendCommentLine: {
  (text: string, source: string, offset: number): (block: string | undefined) => string
  (block: string | undefined, text: string, source: string, offset: number): string
} = dual(4, (block: string | undefined, text: string, source: string, offset: number): string => {
  if (P.isUndefined(block)) return text
  return hasBlankLineAbove(source, offset) ? `${block}\n\n${text}` : `${block}\n${text}`
})

const unescapedNonPrintableC0 = /[\x00-\x08\x0b\x0c\x0e-\x1f]/

const reportFirstControlCharacter: {
  (cst: CstNode, state: ComposerState): void
  (state: ComposerState): (cst: CstNode) => void
} = dual(2, (cst: CstNode, state: ComposerState): void => {
  const spanEnd = Math.min(cst.offset + cst.length, state.text.length)
  for (let ci = cst.offset; ci < spanEnd; ci++) {
    const ch = Str.slice(ci, ci + 1)(state.text)
    const control = O.filter(Str.charCodeAt(0)(ch), () => unescapedNonPrintableC0.test(ch))
    if (O.isSome(control)) {
      const cc = control.value
      state.errors.push(
        RawDiagnostic.make({
          code: "UnexpectedCharacter",
          message: `Unescaped control character U+${Str.padStart(4, "0")(capitals(cc.toString(16)))}`,
          offset: ci,
          length: 1
        })
      )
      return
    }
  }
})

/**
 * One document's walk over its CST children: what it has read so far and where it stands.
 *
 * @category models
 */
interface DocumentWalk {
  readonly cst: CstNode
  readonly state: ComposerState
  readonly children: ReadonlyArray<CstNode>
  readonly hasDocStartAnywhere: boolean
  readonly directives: MutableRef.MutableRef<ReadonlyArray<RawDirective>>
  readonly meta: MutableRef.MutableRef<NodeMeta>
  readonly outerMeta: MutableRef.MutableRef<NodeMeta>
  readonly i: MutableRef.MutableRef<number>
  readonly done: MutableRef.MutableRef<boolean>
  readonly contents: MutableRef.MutableRef<YamlNode | null>
  readonly sawNewlineSinceMeta: MutableRef.MutableRef<boolean>
  readonly sawDocStartMarker: MutableRef.MutableRef<boolean>
  readonly sawDocEndMarker: MutableRef.MutableRef<boolean>
  readonly documentComment: MutableRef.MutableRef<string | undefined>
  readonly afterMarkerComment: MutableRef.MutableRef<string | undefined>
  readonly documentCommentAfter: MutableRef.MutableRef<string | undefined>
  readonly firstCommentAfterOffset: MutableRef.MutableRef<number>
  readonly lastLeadingCommentOffset: MutableRef.MutableRef<number>
  readonly lastAfterMarkerCommentOffset: MutableRef.MutableRef<number>
}

const makeDocumentWalk: {
  (state: ComposerState): (cst: CstNode) => DocumentWalk
  (cst: CstNode, state: ComposerState): DocumentWalk
} = dual(2, (cst: CstNode, state: ComposerState): DocumentWalk => {
  const children = childrenOf(cst)
  return {
    cst,
    state,
    children,
    hasDocStartAnywhere: A.some(children, isDocStartMarker),
    directives: MutableRef.make([]),
    meta: MutableRef.make(NodeMeta.make({})),
    outerMeta: MutableRef.make(NodeMeta.make({})),
    i: MutableRef.make(0),
    done: MutableRef.make(false),
    contents: MutableRef.make(null),
    sawNewlineSinceMeta: MutableRef.make(false),
    sawDocStartMarker: MutableRef.make(false),
    sawDocEndMarker: MutableRef.make(false),
    documentComment: MutableRef.make(undefined),
    afterMarkerComment: MutableRef.make(undefined),
    documentCommentAfter: MutableRef.make(undefined),
    firstCommentAfterOffset: MutableRef.make(-1),
    lastLeadingCommentOffset: MutableRef.make(-1),
    lastAfterMarkerCommentOffset: MutableRef.make(-1)
  }
})

const validateMetaMerge: {
  (walk: DocumentWalk, child: CstNode): void
  (child: CstNode): (walk: DocumentWalk) => void
} = dual(2, (walk: DocumentWalk, child: CstNode): void => {
  const { state } = walk
  const meta = MutableRef.get(walk.meta)
  const outerMeta = MutableRef.get(walk.outerMeta)
  if (P.isNotUndefined(meta.anchor))
    validatePendingProperty(CstNode.make(Struct.assign(child, { type: "Anchor" as const })), outerMeta, state)
  if (P.isNotUndefined(meta.tag))
    validatePendingProperty(
      CstNode.make(
        pipe(Struct.assign(child, { type: "Tag" as const }), (tag) =>
          P.isNotUndefined(meta.tagSpan) ? Struct.assign(tag, meta.tagSpan) : tag
        )
      ),
      outerMeta,
      state
    )
})

const copyPendingProperties: {
  (meta: NodeMeta, target: NodeMeta): NodeMeta
  (target: NodeMeta): (meta: NodeMeta) => NodeMeta
} = dual(2, (meta: NodeMeta, target: NodeMeta): NodeMeta =>
  NodeMeta.make(
    Struct.assign(target, {
      ...(P.isNotUndefined(meta.tag) ? { tag: meta.tag } : {}),
      ...(P.isNotUndefined(meta.tagSpan) ? { tagSpan: meta.tagSpan } : {}),
      ...(P.isNotUndefined(meta.anchor) ? { anchor: meta.anchor } : {})
    })
  )
)

// decision: properties-split-at-newline
const commitMetaAcrossNewline: {
  (walk: DocumentWalk, child: CstNode): void
  (child: CstNode): (walk: DocumentWalk) => void
} = dual(2, (walk: DocumentWalk, child: CstNode): void => {
  const meta = MutableRef.get(walk.meta)
  if (MutableRef.get(walk.sawNewlineSinceMeta) && hasMeta(meta)) {
    validateMetaMerge(walk, child)
    MutableRef.set(walk.outerMeta, copyPendingProperties(meta, MutableRef.get(walk.outerMeta)))
    clearMeta(walk.meta)
  }
  MutableRef.set(walk.sawNewlineSinceMeta, false)
})

const consumeMeta = (walk: DocumentWalk): void => {
  clearMeta(walk.meta)
  clearMeta(walk.outerMeta)
  MutableRef.set(walk.sawNewlineSinceMeta, false)
}

const combinedMeta = (walk: DocumentWalk): NodeMeta =>
  copyPendingProperties(MutableRef.get(walk.meta), MutableRef.get(walk.outerMeta))

const metaIfPresent = (meta: NodeMeta): NodeMeta | undefined => (hasMeta(meta) ? meta : undefined)

// decision: properties-split-at-newline
const splitKeyMeta = (
  walk: DocumentWalk
): { readonly mapMeta: NodeMeta | undefined; readonly keyMeta: NodeMeta | undefined } => {
  const meta = MutableRef.get(walk.meta)
  const outerMeta = MutableRef.get(walk.outerMeta)
  if (hasMeta(outerMeta)) return { mapMeta: outerMeta, keyMeta: meta }
  if (walk.hasDocStartAnywhere && hasMeta(meta)) return { mapMeta: meta, keyMeta: undefined }
  return { mapMeta: undefined, keyMeta: hasMeta(meta) ? meta : undefined }
}

const splitFlowMeta: {
  (
    walk: DocumentWalk,
    child: CstNode,
    flowIsKey: boolean
  ): { readonly flowMeta: NodeMeta | undefined; readonly mapMeta: NodeMeta | undefined }
  (
    child: CstNode,
    flowIsKey: boolean
  ): (walk: DocumentWalk) => { readonly flowMeta: NodeMeta | undefined; readonly mapMeta: NodeMeta | undefined }
} = dual(
  3,
  (
    walk: DocumentWalk,
    child: CstNode,
    flowIsKey: boolean
  ): { readonly flowMeta: NodeMeta | undefined; readonly mapMeta: NodeMeta | undefined } => {
    const outerMeta = MutableRef.get(walk.outerMeta)
    if (flowIsKey && hasMeta(outerMeta)) return { flowMeta: MutableRef.get(walk.meta), mapMeta: outerMeta }
    validateMetaMerge(walk, child)
    return { flowMeta: metaIfPresent(combinedMeta(walk)), mapMeta: undefined }
  }
)

const composeDirectiveChild: {
  (walk: DocumentWalk, child: CstNode): void
  (child: CstNode): (walk: DocumentWalk) => void
} = dual(2, (walk: DocumentWalk, child: CstNode): void => {
  const parsed = parseDirective(child.source)
  if (O.isSome(parsed)) {
    const directive = parsed.value
    MutableRef.update(walk.directives, A.append(directive))
    if (directive.name === "TAG" && directive.parameters.length === 2) {
      MutableHashMap.set(walk.state.tagMap, A.getUnsafe(directive.parameters, 0), A.getUnsafe(directive.parameters, 1))
    }
  }
  MutableRef.increment(walk.i)
})

const composeNewlineChild = (walk: DocumentWalk): void => {
  const meta = MutableRef.get(walk.meta)
  if (hasMeta(meta)) MutableRef.set(walk.sawNewlineSinceMeta, true)
  MutableRef.increment(walk.i)
}

const composeWhitespaceChild: {
  (walk: DocumentWalk, child: CstNode): void
  (child: CstNode): (walk: DocumentWalk) => void
} = dual(2, (walk: DocumentWalk, child: CstNode): void => {
  const src = child.source
  if (src === "...") MutableRef.set(walk.sawDocEndMarker, true)
  if (src === "---") MutableRef.set(walk.sawDocStartMarker, true)
  if (src === "]" || src === "}") {
    walk.state.errors.push(
      RawDiagnostic.make({
        code: "MalformedFlowCollection",
        message: `Unexpected flow indicator '${src}' at document level`,
        offset: child.offset,
        length: child.length
      })
    )
  }
  MutableRef.increment(walk.i)
})

// decision: document-comment-scopes
const composeCommentChild: {
  (walk: DocumentWalk, child: CstNode): void
  (child: CstNode): (walk: DocumentWalk) => void
} = dual(2, (walk: DocumentWalk, child: CstNode): void => {
  const text = rawCommentText(child.source)
  const source = walk.state.text
  if (walk.contents.pipe(MutableRef.get, P.isNotNull) || MutableRef.get(walk.sawDocEndMarker)) {
    if (walk.documentCommentAfter.pipe(MutableRef.get, P.isUndefined))
      MutableRef.set(walk.firstCommentAfterOffset, child.offset)
    MutableRef.update(walk.documentCommentAfter, appendCommentLine(text, source, child.offset))
  } else if (MutableRef.get(walk.sawDocStartMarker)) {
    MutableRef.update(walk.afterMarkerComment, appendCommentLine(text, source, child.offset))
    MutableRef.set(walk.lastAfterMarkerCommentOffset, child.offset)
  } else {
    MutableRef.update(walk.documentComment, appendCommentLine(text, source, child.offset))
    MutableRef.set(walk.lastLeadingCommentOffset, child.offset)
  }
  MutableRef.increment(walk.i)
})

const composeErrorChild: {
  (walk: DocumentWalk, child: CstNode): void
  (child: CstNode): (walk: DocumentWalk) => void
} = dual(2, (walk: DocumentWalk, child: CstNode): void => {
  reportUnexpectedContent(walk.state, child)
  MutableRef.increment(walk.i)
})

const composePropertyChild: {
  (walk: DocumentWalk, child: CstNode): void
  (child: CstNode): (walk: DocumentWalk) => void
} = dual(2, (walk: DocumentWalk, child: CstNode): void => {
  validateAnchorTagNotFollowedBySeqDashOnSameLine(child, walk.children, MutableRef.get(walk.i), walk.state)
  commitMetaAcrossNewline(walk, child)
  validatePendingProperty(child, MutableRef.get(walk.meta), walk.state)
  const meta = MutableRef.get(walk.meta)
  MutableRef.set(
    walk.meta,
    CstNodeType.is.Anchor(child.type)
      ? NodeMeta.make(Struct.assign(meta, { anchor: getAnchorName(child, walk.state.text) }))
      : recordPendingTag(meta, child, walk.state)
  )
  MutableRef.increment(walk.i)
})

const reportMappingOnDocStartLine: {
  (walk: DocumentWalk, child: CstNode): void
  (child: CstNode): (walk: DocumentWalk) => void
} = dual(2, (walk: DocumentWalk, child: CstNode): void => {
  if (!walk.hasDocStartAnywhere) return
  const docStartChild = A.findFirst(walk.children, isDocStartMarker)
  if (O.isSome(docStartChild) && sameLine(walk.state.text, docStartChild.value.offset, child.offset)) {
    pushUnexpectedToken(walk.state, child, "Mapping cannot start on document-start (---) line")
  }
})

const composeScalarKeyedBlockMap: {
  (walk: DocumentWalk, child: CstNode, blockMap: CstNode): void
  (child: CstNode, blockMap: CstNode): (walk: DocumentWalk) => void
} = dual(3, (walk: DocumentWalk, child: CstNode, blockMap: CstNode): void => {
  reportMappingOnDocStartLine(walk, child)
  const { mapMeta, keyMeta } = splitKeyMeta(walk)
  const key = makeScalar(child, walk.state, keyMeta)
  consumeMeta(walk)
  MutableRef.set(walk.contents, composeBlockMap(blockMap, walk.state, key, mapMeta))
  MutableRef.set(walk.i, indexOfChild(walk.children, blockMap) + 1)
})

const composeScalarKeyedFlatMap: {
  (walk: DocumentWalk, child: CstNode): void
  (child: CstNode): (walk: DocumentWalk) => void
} = dual(2, (walk: DocumentWalk, child: CstNode): void => {
  const { mapMeta, keyMeta } = splitKeyMeta(walk)
  const key = makeScalar(child, walk.state, keyMeta)
  consumeMeta(walk)
  MutableRef.set(
    walk.contents,
    composeFlatBlockMap(walk.children, MutableRef.get(walk.i) + 1, walk.cst, walk.state, key, mapMeta)
  )
  MutableRef.set(walk.done, true)
})

const isTrailingMapping: {
  (children: readonly CstNode[], next: CstNode): boolean
  (next: CstNode): (children: readonly CstNode[]) => boolean
} = dual(2, (children: readonly CstNode[], next: CstNode): boolean => {
  if (CstNodeType.is.BlockMap(next.type)) return true
  if (!CstNodeType.is.FlowScalar(next.type)) return false
  const after = indexOfChild(children, next) + 1
  return hasValueSepAfter(children, after) || hasBlockMapAfterInList(children, after)
})

const composeRootPlainScalar: {
  (walk: DocumentWalk, child: CstNode): void
  (child: CstNode): (walk: DocumentWalk) => void
} = dual(2, (walk: DocumentWalk, child: CstNode): void => {
  const { children, state } = walk
  const { value, nextIdx, partsCount, endOffset } = collectMultilinePlainScalar(
    children,
    MutableRef.get(walk.i),
    undefined,
    state.text
  )
  const scalarLength = partsCount > 1 ? endOffset - child.offset : child.length
  MutableRef.set(walk.contents, plainScalarWithMeta(value, combinedMeta(walk), state, child.offset, scalarLength))
  consumeMeta(walk)
  if (partsCount > 1) {
    const next = findNextContentChild(children, nextIdx)
    if (P.isNotNull(next) && isTrailingMapping(children, next)) {
      pushUnexpectedToken(state, next, "Trailing content after document value")
    }
  } else {
    checkTrailingContentAfterDocValue(children, nextIdx, state, false)
  }
  MutableRef.set(walk.i, nextIdx)
})

const composeScalarChild: {
  (walk: DocumentWalk, child: CstNode): void
  (child: CstNode): (walk: DocumentWalk) => void
} = dual(2, (walk: DocumentWalk, child: CstNode): void => {
  const nextContent = findNextContentChild(walk.children, MutableRef.get(walk.i) + 1)
  if (P.isNotNull(nextContent) && CstNodeType.is.BlockMap(nextContent.type)) {
    composeScalarKeyedBlockMap(walk, child, nextContent)
    return
  }
  if (hasValueSepAfter(walk.children, MutableRef.get(walk.i) + 1)) {
    composeScalarKeyedFlatMap(walk, child)
    return
  }
  validateMetaMerge(walk, child)
  if (CstNodeType.is.FlowScalar(child.type) && getScalarStyle(child) === "plain") {
    composeRootPlainScalar(walk, child)
    return
  }
  MutableRef.set(walk.contents, makeScalar(child, walk.state, metaIfPresent(combinedMeta(walk))))
  consumeMeta(walk)
  MutableRef.increment(walk.i)
})

const composeBlockMapChild: {
  (walk: DocumentWalk, child: CstNode): void
  (child: CstNode): (walk: DocumentWalk) => void
} = dual(2, (walk: DocumentWalk, child: CstNode): void => {
  validateMetaMerge(walk, child)
  MutableRef.set(walk.contents, composeBlockMap(child, walk.state, undefined, metaIfPresent(combinedMeta(walk))))
  consumeMeta(walk)
  MutableRef.increment(walk.i)
})

const composeBlockSeqChild: {
  (walk: DocumentWalk, child: CstNode): void
  (child: CstNode): (walk: DocumentWalk) => void
} = dual(2, (walk: DocumentWalk, child: CstNode): void => {
  validateMetaMerge(walk, child)
  const isRootSeq = walk.contents.pipe(MutableRef.get, P.isNull)
  MutableRef.set(walk.contents, composeBlockSeq(child, walk.state, metaIfPresent(combinedMeta(walk))))
  consumeMeta(walk)
  MutableRef.increment(walk.i)
  if (isRootSeq) checkTrailingContentAfterDocValue(walk.children, MutableRef.get(walk.i), walk.state, false)
})

const composeFlowCollectionChild =
  (compose: (cst: CstNode, state: ComposerState, meta: NodeMeta | undefined) => YamlNode) =>
  (walk: DocumentWalk, child: CstNode): void => {
    const next = findNextContentChild(walk.children, MutableRef.get(walk.i) + 1)
    const keyedMap = P.isNotNull(next) && CstNodeType.is.BlockMap(next.type) ? next : null
    const { flowMeta, mapMeta } = splitFlowMeta(walk, child, P.isNotNull(keyedMap))
    const flow = compose(child, walk.state, flowMeta)
    consumeMeta(walk)
    MutableRef.increment(walk.i)
    if (P.isNull(keyedMap)) {
      MutableRef.set(walk.contents, flow)
      checkTrailingContentAfterDocValue(walk.children, MutableRef.get(walk.i), walk.state)
      return
    }
    MutableRef.set(walk.contents, composeBlockMap(keyedMap, walk.state, flow, mapMeta))
    MutableRef.set(walk.i, indexOfChild(walk.children, keyedMap) + 1)
  }

const DOCUMENT_CHILD_COMPOSERS: {
  readonly [type: string]: (walk: DocumentWalk, child: CstNode) => void
} = {
  Directive: composeDirectiveChild,
  Newline: composeNewlineChild,
  Whitespace: composeWhitespaceChild,
  Comment: composeCommentChild,
  Error: composeErrorChild,
  Anchor: composePropertyChild,
  Tag: composePropertyChild,
  FlowScalar: composeScalarChild,
  BlockScalar: composeScalarChild,
  BlockMap: composeBlockMapChild,
  BlockSeq: composeBlockSeqChild,
  FlowMap: composeFlowCollectionChild((cst, state, meta) => composeFlowMap(cst, state, meta)),
  FlowSeq: composeFlowCollectionChild((cst, state, meta) => composeFlowSeq(cst, state, meta))
}

const composeAliasChild: {
  (walk: DocumentWalk, child: CstNode): void
  (child: CstNode): (walk: DocumentWalk) => void
} = dual(2, (walk: DocumentWalk, child: CstNode): void => {
  checkAnchorOnAlias(MutableRef.get(walk.meta), child, walk.state)
  MutableRef.set(walk.contents, makeAlias(child, walk.state))
  MutableRef.increment(walk.i)
})

const hasDocStartTab: {
  (children: readonly CstNode[], text: string): boolean
  (text: string): (children: readonly CstNode[]) => boolean
} = dual(2, (children: readonly CstNode[], text: string): boolean =>
  O.exists(A.findFirst(children, isDocStartMarker), (c) => text[c.offset + c.length] === "\t")
)

const withBlankLineBelow: {
  (walk: DocumentWalk, comment: string | undefined, lastOffset: number): string | undefined
  (comment: string | undefined, lastOffset: number): (walk: DocumentWalk) => string | undefined
} = dual(3, (walk: DocumentWalk, comment: string | undefined, lastOffset: number): string | undefined =>
  P.isNotUndefined(comment) &&
  walk.contents.pipe(MutableRef.get, P.isNotNull) &&
  hasBlankLineBelow(walk.state.text, lastOffset)
    ? `${comment}\n`
    : comment
)

const isBlockCollection = (node: YamlNode): node is YamlMap | YamlSeq =>
  (isYamlMap(node) || isYamlSeq(node)) && node.style !== "flow"

// decision: document-comment-scopes
const escapeRootTerminalComment = (walk: DocumentWalk): void => {
  const contents = MutableRef.get(walk.contents)
  if (
    walk.documentCommentAfter.pipe(MutableRef.get, P.isNotUndefined) ||
    P.isNull(contents) ||
    P.isUndefined(contents.comment)
  )
    return
  if (!isBlockCollection(contents)) return
  MutableRef.set(walk.documentCommentAfter, contents.comment)
  MutableRef.set(walk.contents, stripOwnComment(contents))
}

const byEscapedOffset = Order.mapInput(Order.Number, (ec: EscapedComment) => ec.offset)

const takeEscapedComments = (walk: DocumentWalk): void => {
  const { state } = walk
  const escaped = A.sort(state.escapedComments.items(), byEscapedOffset)
  state.escapedComments.replace([])
  if (!A.isReadonlyArrayNonEmpty(escaped)) return
  const block = A.reduce(A.tailNonEmpty(escaped), A.headNonEmpty(escaped).text, (acc, ec) =>
    appendCommentLine(acc, ec.text, state.text, ec.offset)
  )
  const after = MutableRef.get(walk.documentCommentAfter)
  MutableRef.set(
    walk.documentCommentAfter,
    P.isUndefined(after)
      ? block
      : appendCommentLine(block, after, state.text, MutableRef.get(walk.firstCommentAfterOffset))
  )
}

const placeLeadingHeader = (
  walk: DocumentWalk
): { readonly header: string | undefined; readonly contents: YamlNode | null } => {
  const documentComment = MutableRef.get(walk.documentComment)
  const contents = MutableRef.get(walk.contents)
  if (P.isUndefined(documentComment)) return { header: undefined, contents }
  if (walk.hasDocStartAnywhere || P.isNull(contents)) return { header: documentComment, contents }
  return { header: undefined, contents: attachHeaderToFirstEntry(contents, documentComment) }
}

const placeAfterMarkerComment: {
  (
    walk: DocumentWalk,
    placed: { readonly header: string | undefined; readonly contents: YamlNode | null }
  ): { readonly header: string | undefined; readonly contents: YamlNode | null }
  (placed: {
    readonly header: string | undefined
    readonly contents: YamlNode | null
  }): (walk: DocumentWalk) => { readonly header: string | undefined; readonly contents: YamlNode | null }
} = dual(
  2,
  (
    walk: DocumentWalk,
    placed: { readonly header: string | undefined; readonly contents: YamlNode | null }
  ): { readonly header: string | undefined; readonly contents: YamlNode | null } => {
    const after = MutableRef.get(walk.afterMarkerComment)
    if (P.isUndefined(after)) return placed
    if (P.isNotNull(placed.contents)) {
      return {
        header: placed.header,
        contents: withCommentFields(placed.contents, CommentFields.make({ commentBefore: after }))
      }
    }
    return { header: P.isUndefined(placed.header) ? after : `${placed.header}\n${after}`, contents: null }
  }
)

const finishDocument = (walk: DocumentWalk): RawYamlDocument => {
  const { children, state } = walk
  const hasDocEnd = A.some(children, isDocEndMarker)
  const docStartTab = hasDocStartTab(children, state.text)
  MutableRef.set(
    walk.documentComment,
    withBlankLineBelow(walk, MutableRef.get(walk.documentComment), MutableRef.get(walk.lastLeadingCommentOffset))
  )
  MutableRef.set(
    walk.afterMarkerComment,
    withBlankLineBelow(walk, MutableRef.get(walk.afterMarkerComment), MutableRef.get(walk.lastAfterMarkerCommentOffset))
  )
  takeEscapedComments(walk)
  escapeRootTerminalComment(walk)
  const { header, contents } = placeAfterMarkerComment(walk, placeLeadingHeader(walk))
  validateTagHandlesInDocument(walk.cst, state, "properties")
  return RawYamlDocument.make({
    contents,
    errors: [...state.errors.items()],
    warnings: [...state.warnings.items()],
    directives: MutableRef.get(walk.directives),
    hasDocumentStart: walk.hasDocStartAnywhere,
    hasDocumentEnd: hasDocEnd,
    hasDocumentStartTab: docStartTab,
    ...O.getSomesStruct({
      commentBefore: O.fromUndefinedOr(header),
      comment: walk.documentCommentAfter.pipe(MutableRef.get, O.fromUndefinedOr)
    })
  })
}

/**
 * Composes a document CST into YAML nodes, directives, comments, and recovery diagnostics.
 *
 * **Details**
 *
 * The supplied state collects anchors, tag handles, errors, and warnings during
 * the walk. Pass the following document CST when document-end validation must
 * check content across the document boundary.
 *
 * **Example** (Compose a parsed scalar document)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { composeDocument } from "./document.ts"
 * import { YamlScalar } from "@beep/yaml/YamlNode"
 * import * as S from "effect/Schema"
 * import { parseCSTAll } from "../cstParser.ts"
 * import * as O from "effect/Option"
 * import { createState } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 *
 * const text = "hello"
 * const cst = O.getOrThrow(O.fromUndefinedOr(parseCSTAll(text)[0]))
 * const state = createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const document = composeDocument(cst, state, false)
 * console.log(S.is(YamlScalar)(document.contents)) // true
 * ```
 *
 * @category parsing
 */
export const composeDocument: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Compose a parsed scalar document in a pipe)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeDocument } from "./document.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   * import * as S from "effect/Schema"
   * import { parseCSTAll } from "../cstParser.ts"
   * import * as O from "effect/Option"
   * import { createState } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { pipe } from "effect/Function"
   *
   * const text = "hello"
   * const cst = O.getOrThrow(O.fromUndefinedOr(parseCSTAll(text)[0]))
   * const state = createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const document = pipe(cst, composeDocument(state, false, undefined))
   * console.log(S.is(YamlScalar)(document.contents)) // true
   * ```
   */
  (state: ComposerState, hasSubsequentDocuments: boolean, nextDocCst?: CstNode): (cst: CstNode) => RawYamlDocument
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Compose a parsed scalar document)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeDocument } from "./document.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   * import * as S from "effect/Schema"
   * import { parseCSTAll } from "../cstParser.ts"
   * import * as O from "effect/Option"
   * import { createState } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   *
   * const text = "hello"
   * const cst = O.getOrThrow(O.fromUndefinedOr(parseCSTAll(text)[0]))
   * const state = createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const document = composeDocument(cst, state, false, undefined)
   * console.log(S.is(YamlScalar)(document.contents)) // true
   * ```
   */
  (cst: CstNode, state: ComposerState, hasSubsequentDocuments: boolean, nextDocCst?: CstNode): RawYamlDocument
} = dual(
  (args) => P.hasProperty(args[0], "source"),
  (cst: CstNode, state: ComposerState, hasSubsequentDocuments: boolean, nextDocCst?: CstNode): RawYamlDocument => {
    reportFirstControlCharacter(cst, state)
    const walk = makeDocumentWalk(cst, state)
    while (!MutableRef.get(walk.done) && MutableRef.get(walk.i) < walk.children.length) {
      const child = A.getUnsafe(walk.children, MutableRef.get(walk.i))
      O.match(R.get(DOCUMENT_CHILD_COMPOSERS, child.type), {
        onNone: () => composeAliasChild(walk, child),
        onSome: (compose) => compose(walk, child)
      })
    }
    walk.directives.pipe(MutableRef.get, validateDirectives(cst, state, hasSubsequentDocuments))
    checkDocumentEndMarkerSameLine(walk.children, state, nextDocCst?.children)
    return finishDocument(walk)
  }
)

const pushInvalidDirective: {
  (state: ComposerState, node: CstNode, message: string): void
  (node: CstNode, message: string): (state: ComposerState) => void
} = dual(3, (state: ComposerState, node: CstNode, message: string): void => {
  state.errors.push(
    RawDiagnostic.make({
      code: "InvalidDirective",
      message,
      offset: node.offset,
      length: node.length
    })
  )
})

const reportDuplicateYamlDirective: {
  (directives: readonly RawDirective[], children: readonly CstNode[], state: ComposerState): void
  (children: readonly CstNode[], state: ComposerState): (directives: readonly RawDirective[]) => void
} = dual(3, (directives: readonly RawDirective[], children: readonly CstNode[], state: ComposerState): void => {
  if (A.filter(directives, (d) => d.name === "YAML").length <= 1) return
  const yamlChildren = A.filter(children, (c) => isDirectiveChild(c) && Str.startsWith("%YAML")(trimmed(c.source)))
  const second = yamlChildren[1]
  if (P.isNotUndefined(second)) pushInvalidDirective(state, second, "Duplicate %YAML directive")
})

const directiveParameterError: {
  (directiveName: string, params: readonly string[]): string | undefined
  (params: readonly string[]): (directiveName: string) => string | undefined
} = dual(2, (directiveName: string, params: readonly string[]): string | undefined => {
  if (directiveName === "%TAG")
    return params.length === 2 ? undefined : "%TAG directive requires exactly two parameters"
  if (A.isReadonlyArrayEmpty(params)) return "%YAML directive requires a version parameter"
  if (params.length > 1) return `%YAML directive has extra parameters: ${A.join(A.drop(params, 1), " ")}`
  return /^\d+\.\d+$/.test(A.getUnsafe(params, 0))
    ? undefined
    : "%YAML version must contain decimal major and minor numbers"
})

/** Where a directive's comment starts, none when it carries no comment past its first character. */
const directiveCommentIndex: {
  (directiveName: string, src: string): O.Option<number>
  (src: string): (directiveName: string) => O.Option<number>
} = dual(2, (directiveName: string, src: string): O.Option<number> =>
  O.filter(
    directiveName === "%TAG" ? O.map(Str.search(/[ \t]#/)(src), Num.increment) : Str.indexOf("#")(src),
    (at) => at > 0
  )
)

const validateDirectiveSyntax: {
  (child: CstNode, state: ComposerState): void
  (state: ComposerState): (child: CstNode) => void
} = dual(2, (child: CstNode, state: ComposerState): void => {
  const src = trimmed(child.source)
  const directiveName = /^\S*/.exec(src)?.[0]
  if (directiveName !== "%YAML" && directiveName !== "%TAG") return
  const hashIdx = directiveCommentIndex(directiveName, src)
  if (O.exists(hashIdx, (at) => src[at - 1] !== " " && src[at - 1] !== "\t")) {
    pushInvalidDirective(state, child, "Comment in directive requires preceding whitespace")
    return
  }
  const withoutComment = O.match(hashIdx, { onNone: () => src, onSome: (at) => trimmedEnd(Str.slice(0, at)(src)) })
  const params = A.drop(Str.split(/\s+/)(Str.slice(1)(withoutComment)), 1)
  const message = directiveParameterError(directiveName, params)
  if (P.isNotUndefined(message)) pushInvalidDirective(state, child, message)
})

const reportDirectiveWithoutDocStart: {
  (children: readonly CstNode[], state: ComposerState): void
  (state: ComposerState): (children: readonly CstNode[]) => void
} = dual(2, (children: readonly CstNode[], state: ComposerState): void => {
  const firstDirective = A.findFirst(children, isDirectiveChild)
  if (O.isSome(firstDirective) && !A.some(children, isDocStartMarker)) {
    pushInvalidDirective(state, firstDirective.value, "Directive must be followed by a document-start marker (---)")
  }
})

const DIRECTIVE_CONTENT_TYPES: ReadonlyArray<CstNodeType> = [
  "FlowScalar",
  "BlockScalar",
  "BlockMap",
  "BlockSeq",
  "FlowMap",
  "FlowSeq",
  "Alias",
  "Anchor",
  "Tag"
]

const reportDirectiveInContent: {
  (child: CstNode, state: ComposerState): void
  (state: ComposerState): (child: CstNode) => void
} = dual(2, (child: CstNode, state: ComposerState): void => {
  const message = "Directive after content requires a document-end marker (...) first"
  if (isDirectiveChild(child)) pushInvalidDirective(state, child, message)
  if (P.isUndefined(child.children)) return
  const nested = findNestedDirective(child)
  if (P.isNotNull(nested)) pushInvalidDirective(state, nested, message)
})

const reportDirectivesAfterContent: {
  (children: readonly CstNode[], state: ComposerState): void
  (state: ComposerState): (children: readonly CstNode[]) => void
} = dual(2, (children: readonly CstNode[], state: ComposerState): void => {
  let hasContent = false
  for (const child of children) {
    if (A.contains(DIRECTIVE_CONTENT_TYPES, child.type)) hasContent = true
    if (hasContent) reportDirectiveInContent(child, state)
  }
})

const validateDirectives: {
  (
    cst: CstNode,
    state: ComposerState,
    hasSubsequentDocuments?: boolean
  ): (directives: ReadonlyArray<RawDirective>) => void
  (directives: ReadonlyArray<RawDirective>, cst: CstNode, state: ComposerState, hasSubsequentDocuments?: boolean): void
} = dual(
  (args) => A.isArray(args[0]),
  (
    directives: ReadonlyArray<RawDirective>,
    cst: CstNode,
    state: ComposerState,
    hasSubsequentDocuments?: boolean
  ): void => {
    const children = childrenOf(cst)
    reportDuplicateYamlDirective(directives, children, state)
    for (const child of children) {
      if (isDirectiveChild(child)) validateDirectiveSyntax(child, state)
    }
    reportDirectiveWithoutDocStart(children, state)
    const laterDocumentDisambiguatesDirective = hasSubsequentDocuments === true
    if (laterDocumentDisambiguatesDirective) reportDirectivesAfterContent(children, state)
  }
)

function findNestedDirective(node: CstNode): CstNode | null {
  if (CstNodeType.is.Directive(node.type)) return node
  if (P.isNotUndefined(node.children)) {
    for (const child of node.children) {
      const found = findNestedDirective(child)
      if (P.isNotNull(found)) return found
    }
  }
  return null
}

const endsWithDocEnd = (cst: CstNode): boolean => {
  const children = childrenOf(cst)
  for (let i = children.length - 1; i >= 0; i--) {
    const c = A.getUnsafe(children, i)
    if (c.source === "...") return true
    if (!CstNodeType.is.Newline(c.type) && !CstNodeType.is.Whitespace(c.type) && !CstNodeType.is.Comment(c.type))
      return false
  }
  return false
}

/**
 * Validates directive placement across a multi-document CST stream.
 *
 * **Details**
 *
 * YAML 1.2 requires that directives appearing between documents must be
 * preceded by a document-end marker (`...`). This function checks each
 * CST document node after the first: if it contains directives, the
 * preceding document must have ended with `...`.
 *
 * **Example** (Report a directive without a preceding end marker)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { validateCrossDocumentDirectives } from "./document.ts"
 * import type { CstNode } from "../cst.ts"
 * import { createState } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 *
 * const text = "first\n%YAML 1.2\n---\nsecond\n"
 * const documents: ReadonlyArray<CstNode> = [
 *   { type: "Document", source: "first\n", offset: 0, length: 6, children: [] },
 *   {
 *     type: "Document", source: text.slice(6), offset: 6, length: text.length - 6,
 *     children: [{ type: "Directive", source: "%YAML 1.2", offset: 6, length: 9 }]
 *   }
 * ]
 * const state = createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * validateCrossDocumentDirectives(documents, state)
 * console.log(state.errors.some(error => error.code === "InvalidDirective")) // true
 * ```
 *
 * @category validation
 */
export const validateCrossDocumentDirectives: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Report a directive without a preceding end marker in a pipe)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { validateCrossDocumentDirectives } from "./document.ts"
   * import type { CstNode } from "../cst.ts"
   * import { createState } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { pipe } from "effect/Function"
   *
   * const text = "first\n%YAML 1.2\n---\nsecond\n"
   * const documents: ReadonlyArray<CstNode> = [
   *   { type: "Document", source: "first\n", offset: 0, length: 6, children: [] },
   *   {
   *     type: "Document", source: text.slice(6), offset: 6, length: text.length - 6,
   *     children: [{ type: "Directive", source: "%YAML 1.2", offset: 6, length: 9 }]
   *   }
   * ]
   * const state = createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * pipe(documents, validateCrossDocumentDirectives(state))
   * console.log(state.errors.some(error => error.code === "InvalidDirective")) // true
   * ```
   */
  (state: ComposerState): (cstNodes: readonly CstNode[]) => void
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Report a directive without a preceding end marker)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { validateCrossDocumentDirectives } from "./document.ts"
   * import type { CstNode } from "../cst.ts"
   * import { createState } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   *
   * const text = "first\n%YAML 1.2\n---\nsecond\n"
   * const documents: ReadonlyArray<CstNode> = [
   *   { type: "Document", source: "first\n", offset: 0, length: 6, children: [] },
   *   {
   *     type: "Document", source: text.slice(6), offset: 6, length: text.length - 6,
   *     children: [{ type: "Directive", source: "%YAML 1.2", offset: 6, length: 9 }]
   *   }
   * ]
   * const state = createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * validateCrossDocumentDirectives(documents, state)
   * console.log(state.errors.some(error => error.code === "InvalidDirective")) // true
   * ```
   */
  (cstNodes: readonly CstNode[], state: ComposerState): void
} = dual(2, (cstNodes: readonly CstNode[], state: ComposerState): void => {
  for (let docIdx = 1; docIdx < cstNodes.length; docIdx++) {
    const firstDirective = A.findFirst(childrenOf(A.getUnsafe(cstNodes, docIdx)), isDirectiveChild)
    if (O.isSome(firstDirective) && !endsWithDocEnd(A.getUnsafe(cstNodes, docIdx - 1))) {
      pushInvalidDirective(
        state,
        firstDirective.value,
        "Directive between documents requires a document-end marker (...) after the previous document"
      )
    }
  }
})

const isSourceMultiline: {
  (text: string, offset: number, length: number): boolean
  (offset: number, length: number): (text: string) => boolean
} = dual(3, (text: string, offset: number, length: number): boolean => {
  if (length <= 0) return false
  const end = Math.min(offset + length, text.length)
  for (let i = offset; i < end; i++) {
    const ch = text[i]
    if (ch === "\n" || ch === "\r") return true
  }
  return false
})

// decision: source-multiline-post-pass
const decorateSourceMultiline: {
  (node: YamlNode, text: string): YamlNode
  (node: YamlNode | null, text: string): YamlNode | null
  (text: string): { (node: YamlNode): YamlNode; (node: YamlNode | null): YamlNode | null }
} = dual(2, (node: YamlNode | null, text: string): YamlNode | null => {
  if (P.isNull(node) || isYamlAlias(node)) return node
  if (isYamlScalar(node)) return decorateScalarSourceMultiline(node, text)
  if (isYamlMap(node)) return decorateMapSourceMultiline(node, text)
  return decorateSeqSourceMultiline(node, text)
})

const decorateScalarSourceMultiline: {
  (node: YamlScalar, text: string): YamlNode
  (text: string): (node: YamlScalar) => YamlNode
} = dual(2, (node: YamlScalar, text: string): YamlNode => {
  if (!isSourceMultiline(text, node.offset, node.length)) return node
  return YamlScalar.make({
    value: node.value,
    style: node.style,
    ...O.getSomesStruct({
      tag: O.fromUndefinedOr(node.tag),
      anchor: O.fromUndefinedOr(node.anchor),
      commentBefore: O.fromUndefinedOr(node.commentBefore),
      comment: O.fromUndefinedOr(node.comment),
      spaceBefore: O.fromUndefinedOr(node.spaceBefore),
      chomp: O.fromUndefinedOr(node.chomp),
      blockIndent: O.fromUndefinedOr(node.blockIndent),
      raw: O.fromUndefinedOr(node.raw)
    }),

    sourceMultiline: true,
    offset: node.offset,
    length: node.length
  })
})

const decorateMapSourceMultiline: {
  (node: YamlMap, text: string): YamlNode
  (text: string): (node: YamlMap) => YamlNode
} = dual(2, (node: YamlMap, text: string): YamlNode => {
  const newItems = A.map(node.items, (pair) =>
    YamlPair.make({
      key: decorateSourceMultiline(pair.key, text),
      value: P.isNull(pair.value) ? null : decorateSourceMultiline(pair.value, text)
    })
  )
  const multiline = isSourceMultiline(text, node.offset, node.length)
  return YamlMap.make({
    items: newItems,
    style: node.style,
    ...collectionProps(node),

    ...(multiline ? { sourceMultiline: true } : {}),
    offset: node.offset,
    length: node.length
  })
})

const decorateSeqSourceMultiline: {
  (node: YamlSeq, text: string): YamlNode
  (text: string): (node: YamlSeq) => YamlNode
} = dual(2, (node: YamlSeq, text: string): YamlNode => {
  const newItems = A.map(node.items, decorateSourceMultiline(text))
  const multiline = isSourceMultiline(text, node.offset, node.length)
  return YamlSeq.make({
    items: newItems,
    style: node.style,
    ...collectionProps(node),

    ...(multiline ? { sourceMultiline: true } : {}),
    offset: node.offset,
    length: node.length
  })
})

const decorateDocumentSourceMultiline: {
  (doc: RawYamlDocument, text: string): RawYamlDocument
  (text: string): (doc: RawYamlDocument) => RawYamlDocument
} = dual(2, (doc: RawYamlDocument, text: string): RawYamlDocument => {
  const decorated = decorateSourceMultiline(doc.contents, text)
  if (decorated === doc.contents) return doc
  return RawYamlDocument.make({
    contents: decorated,
    errors: doc.errors,
    warnings: doc.warnings,
    directives: doc.directives,
    ...O.getSomesStruct({
      commentBefore: O.fromUndefinedOr(doc.commentBefore),
      comment: O.fromUndefinedOr(doc.comment)
    }),

    hasDocumentStart: doc.hasDocumentStart,
    hasDocumentEnd: doc.hasDocumentEnd,
    hasDocumentStartTab: doc.hasDocumentStartTab
  })
})

/**
 * Provides the empty document result when parsing finds no document CST.
 *
 * **Example** (Inspect an empty document result)
 *
 * ```ts
 * import { EMPTY_DOCUMENT } from "./document.ts"
 *
 * console.log(EMPTY_DOCUMENT.contents) // null
 * console.log(EMPTY_DOCUMENT.errors.length) // 0
 * ```
 *
 * @category constants
 */
export const EMPTY_DOCUMENT: RawYamlDocument = RawYamlDocument.make({
  contents: null,
  errors: [],
  warnings: [],
  directives: [],
  hasDocumentStart: false,
  hasDocumentEnd: false,
  hasDocumentStartTab: false
})

/**
 * Composes the first document of `text` with full error recovery.
 *
 * **Details**
 *
 * There is no fatal-code filtering (the facade applies `isFatalCode` to the
 * returned diagnostics). Cross-document directive-placement errors are
 * validated into the same state and therefore appear in the returned
 * document's `errors`.
 *
 * **Example** (Compose the first value in a stream)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { composeFirstDocument } from "./document.ts"
 * import { YamlScalar } from "@beep/yaml/YamlNode"
 * import * as S from "effect/Schema"
 *
 * const document = composeFirstDocument("---\nfirst\n---\nsecond\n", ParseOptionsInput.make({}))
 * console.log(S.is(YamlScalar)(document.contents)) // true
 * console.log(document.errors.length) // 0
 * ```
 *
 * @category parsing
 */
export const composeFirstDocument: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Compose the first value in a stream in a pipe)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeFirstDocument } from "./document.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   * import * as S from "effect/Schema"
   * import { pipe } from "effect/Function"
   *
   * const document = pipe("---\nfirst\n---\nsecond\n", composeFirstDocument(ParseOptionsInput.make({})))
   * console.log(S.is(YamlScalar)(document.contents)) // true
   * console.log(document.errors.length) // 0
   * ```
   */
  (options: ParseOptionsInput): (text: string) => RawYamlDocument
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Compose the first value in a stream)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeFirstDocument } from "./document.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   * import * as S from "effect/Schema"
   *
   * const document = composeFirstDocument("---\nfirst\n---\nsecond\n", ParseOptionsInput.make({}))
   * console.log(S.is(YamlScalar)(document.contents)) // true
   * console.log(document.errors.length) // 0
   * ```
   */
  (text: string, options: ParseOptionsInput): RawYamlDocument
} = dual(
  2,
  (text: string, options: ParseOptionsInput): RawYamlDocument => composeFirstDocumentCounted(text, options).document
)

/**
 * Composes the first document and reports the CST-level document count of the whole stream.
 *
 * **Details**
 *
 * Uses the single CST parse that {@link composeFirstDocument} already
 * performs — no second walk, and correct where a regex on `---` is not (a
 * `---` inside a block scalar or quoted string is content, not a document
 * marker). Callers that must refuse multi-document input (the `YamlFormat`
 * single-document contract) read `documentCount` instead of re-parsing.
 *
 * **Example** (Count documents without counting scalar content)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { composeFirstDocumentCounted } from "./document.ts"
 *
 * const result = composeFirstDocumentCounted("---\n|\n  ---\n---\nsecond\n", ParseOptionsInput.make({}))
 * console.log(result.documentCount) // 2
 * ```
 *
 * @category parsing
 */
export const composeFirstDocumentCounted: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Count documents without counting scalar content in a pipe)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeFirstDocumentCounted } from "./document.ts"
   * import { pipe } from "effect/Function"
   *
   * const result = pipe("---\n|\n  ---\n---\nsecond\n", composeFirstDocumentCounted(ParseOptionsInput.make({})))
   * console.log(result.documentCount) // 2
   * ```
   */
  (options: ParseOptionsInput): (text: string) => { readonly document: RawYamlDocument; readonly documentCount: number }
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Count documents without counting scalar content)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeFirstDocumentCounted } from "./document.ts"
   *
   * const result = composeFirstDocumentCounted("---\n|\n  ---\n---\nsecond\n", ParseOptionsInput.make({}))
   * console.log(result.documentCount) // 2
   * ```
   */
  (text: string, options: ParseOptionsInput): { readonly document: RawYamlDocument; readonly documentCount: number }
} = dual(
  2,
  (
    text: string,
    options: ParseOptionsInput
  ): { readonly document: RawYamlDocument; readonly documentCount: number } => {
    const cstNodes = parseCSTAll(text)
    const state = createState(text, FLOW, options)

    validateCrossDocumentDirectives(cstNodes, state)

    const firstOrEmptyDocument = A.getUnsafe(cstNodes, 0)

    const result = composeDocument(firstOrEmptyDocument, state, cstNodes.length > 1, cstNodes[1])
    const laterHandleErrors: RawDiagnostic[] = []
    for (let i = 1; i < cstNodes.length; i++) {
      const later = composeDocument(
        A.getUnsafe(cstNodes, i),
        createState(text, FLOW, options),
        i < cstNodes.length - 1,
        cstNodes[i + 1]
      )
      for (const error of later.errors) {
        if (error.code === "UnresolvedTag" && Str.startsWith("Tag handle ")(error.message))
          laterHandleErrors.push(error)
      }
    }
    return {
      document: decorateDocumentSourceMultiline(
        RawYamlDocument.make(Struct.assign(result, { errors: A.appendAll(result.errors, laterHandleErrors) })),
        text
      ),
      documentCount: cstNodes.length
    }
  }
)

/**
 * Composes every document of `text` with full error recovery.
 *
 * **Details**
 *
 * There is no fatal-code filtering. Each document is composed with a fresh
 * state; the cross-document directive validation runs in its own state whose
 * errors are returned unfiltered as `streamErrors` (the facade applies its
 * filter).
 *
 * **Example** (Compose all values in a stream)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { composeAllDocuments } from "./document.ts"
 *
 * const result = composeAllDocuments("---\nfirst\n---\nsecond\n", ParseOptionsInput.make({}))
 * console.log(result.documents.length) // 2
 * console.log(result.streamErrors.length) // 0
 * ```
 *
 * @category parsing
 */
export const composeAllDocuments: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Compose all values in a stream in a pipe)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeAllDocuments } from "./document.ts"
   * import { pipe } from "effect/Function"
   *
   * const result = pipe("---\nfirst\n---\nsecond\n", composeAllDocuments(ParseOptionsInput.make({})))
   * console.log(result.documents.length) // 2
   * console.log(result.streamErrors.length) // 0
   * ```
   */
  (options: ParseOptionsInput): (text: string) => {
    readonly documents: ReadonlyArray<RawYamlDocument>
    readonly streamErrors: ReadonlyArray<RawDiagnostic>
  }
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Compose all values in a stream)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { composeAllDocuments } from "./document.ts"
   *
   * const result = composeAllDocuments("---\nfirst\n---\nsecond\n", ParseOptionsInput.make({}))
   * console.log(result.documents.length) // 2
   * console.log(result.streamErrors.length) // 0
   * ```
   */
  (
    text: string,
    options: ParseOptionsInput
  ): { readonly documents: ReadonlyArray<RawYamlDocument>; readonly streamErrors: ReadonlyArray<RawDiagnostic> }
} = dual(
  2,
  (
    text: string,
    options: ParseOptionsInput
  ): { readonly documents: ReadonlyArray<RawYamlDocument>; readonly streamErrors: ReadonlyArray<RawDiagnostic> } => {
    const cstNodes = parseCSTAll(text)
    const documents: RawYamlDocument[] = []

    const crossDocState = createState(text, FLOW, options)
    validateCrossDocumentDirectives(cstNodes, crossDocState)

    for (let i = 0; i < cstNodes.length; i++) {
      const cst = A.getUnsafe(cstNodes, i)
      const state = createState(text, FLOW, options)
      const doc = composeDocument(cst, state, i < cstNodes.length - 1, cstNodes[i + 1])
      documents.push(decorateDocumentSourceMultiline(doc, text))
    }

    return { documents, streamErrors: crossDocState.errors.items() }
  }
)

const attachHeaderToFirstEntry: {
  (contents: YamlNode, header: string): YamlNode
  (header: string): (contents: YamlNode) => YamlNode
} = dual(2, (contents: YamlNode, header: string): YamlNode => {
  if (isYamlMap(contents) && A.isReadonlyArrayNonEmpty(contents.items)) {
    const first = A.getUnsafe(contents.items, 0)
    const items = [...contents.items]
    items[0] = YamlPair.make({
      key: withCommentFields(first.key, CommentFields.make({ commentBefore: header })),
      value: first.value
    })
    return YamlMap.make({
      items,
      style: contents.style,
      ...collectionProps(contents),
      ...O.getSomesStruct({ sourceMultiline: O.fromUndefinedOr(contents.sourceMultiline) }),

      offset: contents.offset,
      length: contents.length
    })
  }
  if (isYamlSeq(contents) && A.isReadonlyArrayNonEmpty(contents.items)) {
    const items = [...contents.items]
    const first = A.getUnsafe(items, 0)
    items[0] = withCommentFields(first, CommentFields.make({ commentBefore: header }))
    return YamlSeq.make({
      items,
      style: contents.style,
      ...collectionProps(contents),
      ...O.getSomesStruct({ sourceMultiline: O.fromUndefinedOr(contents.sourceMultiline) }),

      offset: contents.offset,
      length: contents.length
    })
  }
  return withCommentFields(contents, CommentFields.make({ commentBefore: header }))
})

function stripOwnComment(node: YamlMap | YamlSeq): YamlNode {
  const shared = {
    style: node.style,
    ...O.getSomesStruct({
      tag: O.fromUndefinedOr(node.tag),
      anchor: O.fromUndefinedOr(node.anchor),
      commentBefore: O.fromUndefinedOr(node.commentBefore),
      spaceBefore: O.fromUndefinedOr(node.spaceBefore),
      sourceMultiline: O.fromUndefinedOr(node.sourceMultiline)
    }),

    offset: node.offset,
    length: node.length
  }
  return isYamlMap(node)
    ? YamlMap.make({ items: node.items, ...shared })
    : YamlSeq.make({ items: node.items, ...shared })
}
