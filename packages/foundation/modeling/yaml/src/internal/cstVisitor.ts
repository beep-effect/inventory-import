/**
 * Walks the concrete syntax tree in source order, for the token-level tools. The walk visits nodes in source order, so the offsets it reports never go backwards.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { CstNode } from "./cst.ts"
import { childrenOf } from "./cst.ts"
import { CstNodeType } from "./cst.ts"
import { parseCSTAll } from "./cstParser.ts"
import { $I } from "./identity.ts"

const Path = S.Array(S.Union([S.String, S.Finite])).pipe(
  $I.annotate("Path", {
    description: "Ordered mapping names and sequence indices locating a CST event."
  })
)
type Path = typeof Path.Type

const eventFields = {
  path: Path.pipe(S.annotateKey({ description: "Location of the event in document traversal." })),
  depth: S.Finite.pipe(S.annotateKey({ description: "Nesting depth, with the document at zero." }))
}
const sourceEventFields = {
  ...eventFields,
  source: S.String.pipe(S.annotateKey({ description: "Raw source content associated with the event." }))
}
/**
 * Thirteen tagged SAX event payloads emitted in raw document order.
 *
 * **Details**
 *
 * The thirteen CST visitor events as one tagged union, each case built with `CstVisitorEvent.cases.<Case>.make`
 * and told apart with `CstVisitorEvent.guards`.
 *
 * @see {@link CstVisitorEvent.Encoded} for the input alternatives including `CstDocumentStartEvent.Encoded` and `CstDocumentEndEvent.Encoded`
 * @category models
 */
export const CstVisitorEvent = S.TaggedUnion({
  CstDocumentStartEvent: eventFields,
  CstDocumentEndEvent: eventFields,
  CstMapStartEvent: sourceEventFields,
  CstMapEndEvent: eventFields,
  CstSeqStartEvent: sourceEventFields,
  CstSeqEndEvent: eventFields,
  CstKeyEvent: sourceEventFields,
  CstValueEvent: sourceEventFields,
  CstScalarEvent: sourceEventFields,
  CstAliasEvent: sourceEventFields,
  CstCommentEvent: sourceEventFields,
  CstDirectiveEvent: sourceEventFields,
  CstErrorEvent: sourceEventFields
}).pipe(
  $I.annotate("CstVisitorEvent", {
    description: "Thirteen tagged SAX event payloads emitted in raw document order."
  })
)

/**
 * Emitted when the CST visitor encounters an alias reference node (including the leading `*`).
 *
 * @category models
 */
export type CstAliasEvent = Extract<CstVisitorEvent, { readonly _tag: "CstAliasEvent" }>

/**
 * Emitted when the CST visitor encounters a comment node (including the leading `#`).
 *
 * @category models
 */
export type CstCommentEvent = Extract<CstVisitorEvent, { readonly _tag: "CstCommentEvent" }>

/**
 * Emitted when the CST visitor encounters a directive node (e.g., `%YAML 1.2`).
 *
 * @category models
 */
export type CstDirectiveEvent = Extract<CstVisitorEvent, { readonly _tag: "CstDirectiveEvent" }>

/**
 * Emitted when the CST visitor encounters an error node in the CST.
 *
 * @category models
 */
export type CstErrorEvent = Extract<CstVisitorEvent, { readonly _tag: "CstErrorEvent" }>

export type CstVisitorEvent = typeof CstVisitorEvent.Type

export declare namespace CstVisitorEvent {
  /**
   * The `CstDocumentStartEvent` case.
   *
   * @category models
   */
  export type CstDocumentStartEvent = Extract<CstVisitorEvent, { readonly _tag: "CstDocumentStartEvent" }>
  /**
   * Encoded representation of the document start event.
   *
   * @category models
   */
  export namespace CstDocumentStartEvent {
    /**
     * `CstDocumentStartEvent` as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CstDocumentStartEvent"
      readonly path: ReadonlyArray<string | number>
      readonly depth: number
    }
  }
  /**
   * The `CstDocumentEndEvent` case.
   *
   * @category models
   */
  export type CstDocumentEndEvent = Extract<CstVisitorEvent, { readonly _tag: "CstDocumentEndEvent" }>
  /**
   * Encoded representation of the document end event.
   *
   * @category models
   */
  export namespace CstDocumentEndEvent {
    /**
     * `CstDocumentEndEvent` as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CstDocumentEndEvent"
      readonly path: ReadonlyArray<string | number>
      readonly depth: number
    }
  }
  /**
   * The `CstMapStartEvent` case.
   *
   * @category models
   */
  export type CstMapStartEvent = Extract<CstVisitorEvent, { readonly _tag: "CstMapStartEvent" }>
  /**
   * Encoded representation of the map start event.
   *
   * @category models
   */
  export namespace CstMapStartEvent {
    /**
     * `CstMapStartEvent` as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CstMapStartEvent"
      readonly path: ReadonlyArray<string | number>
      readonly depth: number
      readonly source: string
    }
  }
  /**
   * The `CstMapEndEvent` case.
   *
   * @category models
   */
  export type CstMapEndEvent = Extract<CstVisitorEvent, { readonly _tag: "CstMapEndEvent" }>
  /**
   * Encoded representation of the map end event.
   *
   * @category models
   */
  export namespace CstMapEndEvent {
    /**
     * `CstMapEndEvent` as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CstMapEndEvent"
      readonly path: ReadonlyArray<string | number>
      readonly depth: number
    }
  }
  /**
   * The `CstSeqStartEvent` case.
   *
   * @category models
   */
  export type CstSeqStartEvent = Extract<CstVisitorEvent, { readonly _tag: "CstSeqStartEvent" }>
  /**
   * Encoded representation of the seq start event.
   *
   * @category models
   */
  export namespace CstSeqStartEvent {
    /**
     * `CstSeqStartEvent` as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CstSeqStartEvent"
      readonly path: ReadonlyArray<string | number>
      readonly depth: number
      readonly source: string
    }
  }
  /**
   * The `CstSeqEndEvent` case.
   *
   * @category models
   */
  export type CstSeqEndEvent = Extract<CstVisitorEvent, { readonly _tag: "CstSeqEndEvent" }>
  /**
   * Encoded representation of the seq end event.
   *
   * @category models
   */
  export namespace CstSeqEndEvent {
    /**
     * `CstSeqEndEvent` as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CstSeqEndEvent"
      readonly path: ReadonlyArray<string | number>
      readonly depth: number
    }
  }
  /**
   * The `CstKeyEvent` case.
   *
   * @category models
   */
  export type CstKeyEvent = Extract<CstVisitorEvent, { readonly _tag: "CstKeyEvent" }>
  /**
   * Encoded representation of the key event.
   *
   * @category models
   */
  export namespace CstKeyEvent {
    /**
     * `CstKeyEvent` as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CstKeyEvent"
      readonly path: ReadonlyArray<string | number>
      readonly depth: number
      readonly source: string
    }
  }
  /**
   * The `CstValueEvent` case.
   *
   * @category models
   */
  export type CstValueEvent = Extract<CstVisitorEvent, { readonly _tag: "CstValueEvent" }>
  /**
   * Encoded representation of the value event.
   *
   * @category models
   */
  export namespace CstValueEvent {
    /**
     * `CstValueEvent` as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CstValueEvent"
      readonly path: ReadonlyArray<string | number>
      readonly depth: number
      readonly source: string
    }
  }
  /**
   * The `CstScalarEvent` case.
   *
   * @category models
   */
  export type CstScalarEvent = Extract<CstVisitorEvent, { readonly _tag: "CstScalarEvent" }>
  /**
   * Encoded representation of the scalar event.
   *
   * @category models
   */
  export namespace CstScalarEvent {
    /**
     * `CstScalarEvent` as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CstScalarEvent"
      readonly path: ReadonlyArray<string | number>
      readonly depth: number
      readonly source: string
    }
  }
  /**
   * The `CstAliasEvent` case.
   *
   * @category models
   */
  export type CstAliasEvent = Extract<CstVisitorEvent, { readonly _tag: "CstAliasEvent" }>
  /**
   * Encoded representation of the alias event.
   *
   * @category models
   */
  export namespace CstAliasEvent {
    /**
     * `CstAliasEvent` as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CstAliasEvent"
      readonly path: ReadonlyArray<string | number>
      readonly depth: number
      readonly source: string
    }
  }
  /**
   * The `CstCommentEvent` case.
   *
   * @category models
   */
  export type CstCommentEvent = Extract<CstVisitorEvent, { readonly _tag: "CstCommentEvent" }>
  /**
   * Encoded representation of the comment event.
   *
   * @category models
   */
  export namespace CstCommentEvent {
    /**
     * `CstCommentEvent` as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CstCommentEvent"
      readonly path: ReadonlyArray<string | number>
      readonly depth: number
      readonly source: string
    }
  }
  /**
   * The `CstDirectiveEvent` case.
   *
   * @category models
   */
  export type CstDirectiveEvent = Extract<CstVisitorEvent, { readonly _tag: "CstDirectiveEvent" }>
  /**
   * Encoded representation of the directive event.
   *
   * @category models
   */
  export namespace CstDirectiveEvent {
    /**
     * `CstDirectiveEvent` as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CstDirectiveEvent"
      readonly path: ReadonlyArray<string | number>
      readonly depth: number
      readonly source: string
    }
  }
  /**
   * The `CstErrorEvent` case.
   *
   * @category models
   */
  export type CstErrorEvent = Extract<CstVisitorEvent, { readonly _tag: "CstErrorEvent" }>
  /**
   * Encoded representation of the error event.
   *
   * @category models
   */
  export namespace CstErrorEvent {
    /**
     * `CstErrorEvent` as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CstErrorEvent"
      readonly path: ReadonlyArray<string | number>
      readonly depth: number
      readonly source: string
    }
  }
  /**
   * `CstVisitorEvent` as it is encoded.
   *
   * @see {@link CstVisitorEvent} for the schema that distinguishes the cases including `CstDocumentStartEvent.Encoded` and `CstDocumentEndEvent.Encoded`
   * @category models
   */
  export type Encoded =
    | CstDocumentStartEvent.Encoded
    | CstDocumentEndEvent.Encoded
    | CstMapStartEvent.Encoded
    | CstMapEndEvent.Encoded
    | CstSeqStartEvent.Encoded
    | CstSeqEndEvent.Encoded
    | CstKeyEvent.Encoded
    | CstValueEvent.Encoded
    | CstScalarEvent.Encoded
    | CstAliasEvent.Encoded
    | CstCommentEvent.Encoded
    | CstDirectiveEvent.Encoded
    | CstErrorEvent.Encoded
}

function isTriviaCstNode(node: CstNode): boolean {
  return (
    CstNodeType.is.Whitespace(node.type) ||
    CstNodeType.is.Newline(node.type) ||
    CstNodeType.is.Anchor(node.type) ||
    CstNodeType.is.Tag(node.type)
  )
}

function isScalarCstNode(node: CstNode): boolean {
  return CstNodeType.is.FlowScalar(node.type) || CstNodeType.is.BlockScalar(node.type)
}

function isBlockMapCstNode(node: CstNode): boolean {
  return CstNodeType.is.BlockMap(node.type)
}

function isMapCstNode(node: CstNode): boolean {
  return CstNodeType.is.BlockMap(node.type) || CstNodeType.is.FlowMap(node.type)
}

function isSeqCstNode(node: CstNode): boolean {
  return CstNodeType.is.BlockSeq(node.type) || CstNodeType.is.FlowSeq(node.type)
}

function hasLineBreak(source: string): boolean {
  return Str.includes("\n")(source) || Str.includes("\r")(source)
}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-punctuation-leaves-as-whitespace.md
const isIndicatorNode: {
  (node: CstNode, indicator: string): boolean
  (indicator: string): (node: CstNode) => boolean
} = dual(
  2,
  (node: CstNode, indicator: string): boolean => CstNodeType.is.Whitespace(node.type) && node.source === indicator
)

type LeafEventTag = (CstCommentEvent | CstDirectiveEvent | CstErrorEvent | CstAliasEvent)["_tag"]

const siblingLeafTags: Partial<R.ReadonlyRecord<CstNode["type"], LeafEventTag>> = {
  Comment: "CstCommentEvent",
  Directive: "CstDirectiveEvent",
  Error: "CstErrorEvent",
  Alias: "CstAliasEvent"
}

const blockMapLeafTags: Partial<R.ReadonlyRecord<CstNode["type"], LeafEventTag>> = {
  Directive: "CstDirectiveEvent",
  Error: "CstErrorEvent"
}

const leafEvent: {
  (tag: LeafEventTag, node: CstNode, path: Path, depth: number): CstVisitorEvent
  (node: CstNode, path: Path, depth: number): (tag: LeafEventTag) => CstVisitorEvent
} = dual(4, (tag: LeafEventTag, node: CstNode, path: Path, depth: number): CstVisitorEvent =>
  CstVisitorEvent.cases[tag].make({ path, depth, source: node.source })
)

class MapWalkState extends S.Opaque<MapWalkState, { readonly brand: unique symbol }>()(
  S.Struct({
    expectingKey: S.mutableKey(S.Boolean).pipe(S.annotateKey({ description: "Whether the next scalar is a key." })),
    keyHasContent: S.mutableKey(S.Boolean).pipe(
      S.annotateKey({ description: "Whether the open key already has content." })
    ),
    crossedNewline: S.mutableKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether a physical entry boundary was crossed since the last value indicator."
      })
    )
  }).pipe(
    $I.annotate("MapWalkState", {
      description: "Writable key/value alternation state of a mapping walk, constructed without per-step validation."
    })
  )
) {}

function openKey(walk: MapWalkState): void {
  walk.expectingKey = true
  walk.keyHasContent = false
}

function markKeyContent(walk: MapWalkState): void {
  if (walk.expectingKey) walk.keyHasContent = true
}

function closeKey(walk: MapWalkState): boolean {
  const emptyKey = walk.expectingKey && !walk.keyHasContent
  walk.expectingKey = false
  walk.keyHasContent = false
  return emptyKey
}

type NodeWalk = {
  (path: Path, depth: number, inFlow: boolean): (node: CstNode) => Generator<CstVisitorEvent>
  (node: CstNode, path: Path, depth: number, inFlow: boolean): Generator<CstVisitorEvent>
}

const nodeWalk = (
  body: (node: CstNode, path: Path, depth: number, inFlow: boolean) => Generator<CstVisitorEvent>
): NodeWalk => dual(4, body)

type ChildrenWalk = {
  (path: Path, depth: number): (nodes: ReadonlyArray<CstNode>) => Generator<CstVisitorEvent>
  (nodes: ReadonlyArray<CstNode>, path: Path, depth: number): Generator<CstVisitorEvent>
}

const childrenWalk = (
  body: (nodes: ReadonlyArray<CstNode>, path: Path, depth: number) => Generator<CstVisitorEvent>
): ChildrenWalk => dual(3, body)

const scalarRoleEvent: {
  (node: CstNode, path: Path, depth: number, walk: MapWalkState): (isKey: boolean) => CstVisitorEvent
  (isKey: boolean, node: CstNode, path: Path, depth: number, walk: MapWalkState): CstVisitorEvent
} = dual(5, (isKey: boolean, node: CstNode, path: Path, depth: number, walk: MapWalkState): CstVisitorEvent => {
  if (!isKey) return CstVisitorEvent.cases.CstValueEvent.make({ path, depth, source: node.source })
  walk.keyHasContent = true
  return CstVisitorEvent.cases.CstKeyEvent.make({ path, depth, source: node.source })
})

const walkCollection: NodeWalk = nodeWalk(function* (node, path, depth, inFlow) {
  if (!isMapCstNode(node)) {
    yield CstVisitorEvent.cases.CstSeqStartEvent.make({ path, depth, source: node.source })
    yield* walkSiblings(childrenOf(node), path, depth + 1)
    yield CstVisitorEvent.cases.CstSeqEndEvent.make({ path, depth })
    return
  }
  yield CstVisitorEvent.cases.CstMapStartEvent.make({ path, depth, source: node.source })
  const walkChildren = !inFlow && isBlockMapCstNode(node) ? walkBlockMapChildren : walkFlowMapChildren
  yield* walkChildren(childrenOf(node), path, depth + 1)
  yield CstVisitorEvent.cases.CstMapEndEvent.make({ path, depth })
})

const walkCollectionOrAlias: NodeWalk = nodeWalk(function* (node, path, depth, inFlow) {
  if (isMapCstNode(node) || isSeqCstNode(node)) yield* walkCollection(node, path, depth, inFlow)
  else yield CstVisitorEvent.cases.CstAliasEvent.make({ path, depth, source: node.source })
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-first-key-outside-block-map.md
const walkSiblings: ChildrenWalk = childrenWalk(function* (nodes, path, depth) {
  for (const [i, node] of nodes.entries()) {
    if (!isTriviaCstNode(node)) yield* walkSibling(nodes, i, path, depth)
  }
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-first-key-outside-block-map.md
const walkSibling: {
  (i: number, path: Path, depth: number): (nodes: ReadonlyArray<CstNode>) => Generator<CstVisitorEvent>
  (nodes: ReadonlyArray<CstNode>, i: number, path: Path, depth: number): Generator<CstVisitorEvent>
} = dual(
  4,
  function* (nodes: ReadonlyArray<CstNode>, i: number, path: Path, depth: number): Generator<CstVisitorEvent> {
    const node = A.getUnsafe(nodes, i)
    const leafTag = siblingLeafTags[node.type]
    if (P.isNotUndefined(leafTag)) {
      yield leafEvent(leafTag, node, path, depth)
      return
    }
    if (isScalarCstNode(node)) {
      const nextContent = findNextContent(nodes, i + 1)
      const isKey = P.isNotUndefined(nextContent) && isBlockMapCstNode(nextContent)
      yield (isKey ? CstVisitorEvent.cases.CstKeyEvent : CstVisitorEvent.cases.CstScalarEvent).make({
        path,
        depth,
        source: node.source
      })
      return
    }
    yield* walkCollection(node, path, depth, false)
  }
)

const findNextContent: {
  (nodes: ReadonlyArray<CstNode>, startIdx: number): CstNode | undefined
  (startIdx: number): (nodes: ReadonlyArray<CstNode>) => CstNode | undefined
} = dual(2, (nodes: ReadonlyArray<CstNode>, startIdx: number): CstNode | undefined => {
  for (let i = startIdx; i < nodes.length; i++) {
    const node = A.getUnsafe(nodes, i)
    if (!isTriviaCstNode(node) && !CstNodeType.is.Comment(node.type)) {
      return node
    }
  }
  return undefined
})

function isLineBreakTrivia(node: CstNode): boolean {
  return isTriviaCstNode(node) && hasLineBreak(node.source)
}

function endsMapContentScan(node: CstNode): boolean {
  if (isLineBreakTrivia(node) || isIndicatorNode(node, ":") || isIndicatorNode(node, "?")) return true
  return !isTriviaCstNode(node) && !CstNodeType.is.Comment(node.type)
}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-first-key-outside-block-map.md
const findMapContent: {
  (nodes: ReadonlyArray<CstNode>, startIdx: number): CstNode | undefined
  (startIdx: number): (nodes: ReadonlyArray<CstNode>) => CstNode | undefined
} = dual(2, (nodes: ReadonlyArray<CstNode>, startIdx: number): CstNode | undefined => {
  if (startIdx > 0 && hasLineBreak(A.getUnsafe(nodes, startIdx - 1).source)) return undefined
  for (let i = startIdx; i < nodes.length; i++) {
    const node = A.getUnsafe(nodes, i)
    if (endsMapContentScan(node)) return isLineBreakTrivia(node) ? undefined : node
  }
  return undefined
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-first-key-outside-block-map.md
const applyBlockMapIndicator: {
  (child: CstNode, walk: MapWalkState): boolean
  (walk: MapWalkState): (child: CstNode) => boolean
} = dual(2, (child: CstNode, walk: MapWalkState): boolean => {
  if (CstNodeType.is.Newline(child.type)) walk.crossedNewline = true
  if (isIndicatorNode(child, "?")) openKey(walk)
  if (!isIndicatorNode(child, ":")) return false
  if (walk.crossedNewline && !walk.expectingKey) openKey(walk)
  walk.crossedNewline = false
  return closeKey(walk)
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-first-key-outside-block-map.md
const blockMapScalarEvent: {
  (i: number, path: Path, depth: number, walk: MapWalkState): (children: ReadonlyArray<CstNode>) => CstVisitorEvent
  (children: ReadonlyArray<CstNode>, i: number, path: Path, depth: number, walk: MapWalkState): CstVisitorEvent
} = dual(
  5,
  (children: ReadonlyArray<CstNode>, i: number, path: Path, depth: number, walk: MapWalkState): CstVisitorEvent => {
    const child = A.getUnsafe(children, i)
    const nextContent = findMapContent(children, i + 1)
    if (!walk.expectingKey && nextContent?.source === ":") openKey(walk)
    walk.crossedNewline = false
    const isKey = walk.expectingKey || (P.isNotUndefined(nextContent) && isBlockMapCstNode(nextContent))
    return scalarRoleEvent(isKey, child, path, depth, walk)
  }
)

const walkBlockMapChild: {
  (
    i: number,
    path: Path,
    depth: number,
    walk: MapWalkState
  ): (children: ReadonlyArray<CstNode>) => Generator<CstVisitorEvent>
  (
    children: ReadonlyArray<CstNode>,
    i: number,
    path: Path,
    depth: number,
    walk: MapWalkState
  ): Generator<CstVisitorEvent>
} = dual(
  5,
  function* (
    children: ReadonlyArray<CstNode>,
    i: number,
    path: Path,
    depth: number,
    walk: MapWalkState
  ): Generator<CstVisitorEvent> {
    const child = A.getUnsafe(children, i)
    if (CstNodeType.is.Comment(child.type)) {
      yield CstVisitorEvent.cases.CstCommentEvent.make({ path, depth, source: child.source })
      return
    }
    if (applyBlockMapIndicator(child, walk)) yield CstVisitorEvent.cases.CstKeyEvent.make({ path, depth, source: "" })
    if (isTriviaCstNode(child)) return
    const leafTag = blockMapLeafTags[child.type]
    if (P.isNotUndefined(leafTag)) {
      yield leafEvent(leafTag, child, path, depth)
      return
    }
    if (isScalarCstNode(child)) {
      yield blockMapScalarEvent(children, i, path, depth, walk)
      return
    }
    yield* walkCollectionOrAlias(child, path, depth, false)
    markKeyContent(walk)
  }
)

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-first-key-outside-block-map.md
const walkBlockMapChildren: ChildrenWalk = childrenWalk(function* (children, path, depth) {
  const firstKeyExternal = findMapContent(children, 0)?.source === ":"
  const walk: MapWalkState = MapWalkState.make({
    expectingKey: !firstKeyExternal,
    keyHasContent: false,
    crossedNewline: false
  })

  for (let i = 0; i < children.length; i++) {
    if (i > 0 && hasLineBreak(A.getUnsafe(children, i - 1).source)) walk.crossedNewline = true
    yield* walkBlockMapChild(children, i, path, depth, walk)
  }
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-first-key-outside-block-map.md
const applyFlowMapIndicator: {
  (child: CstNode, walk: MapWalkState): boolean
  (walk: MapWalkState): (child: CstNode) => boolean
} = dual(2, (child: CstNode, walk: MapWalkState): boolean => {
  if (isIndicatorNode(child, ",") || isIndicatorNode(child, "?")) openKey(walk)
  return isIndicatorNode(child, ":") && closeKey(walk)
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-punctuation-leaves-as-whitespace.md
const walkFlowMapChild: {
  (path: Path, depth: number, walk: MapWalkState): (child: CstNode) => Generator<CstVisitorEvent>
  (child: CstNode, path: Path, depth: number, walk: MapWalkState): Generator<CstVisitorEvent>
} = dual(4, function* (child: CstNode, path: Path, depth: number, walk: MapWalkState): Generator<CstVisitorEvent> {
  if (CstNodeType.is.Comment(child.type)) {
    yield CstVisitorEvent.cases.CstCommentEvent.make({ path, depth, source: child.source })
    return
  }
  if (applyFlowMapIndicator(child, walk)) yield CstVisitorEvent.cases.CstKeyEvent.make({ path, depth, source: "" })
  if (isTriviaCstNode(child)) return
  if (CstNodeType.is.Error(child.type)) {
    yield CstVisitorEvent.cases.CstErrorEvent.make({ path, depth, source: child.source })
    return
  }
  if (isScalarCstNode(child)) {
    yield scalarRoleEvent(walk.expectingKey, child, path, depth, walk)
    return
  }
  yield* walkCollectionOrAlias(child, path, depth, true)
  markKeyContent(walk)
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-first-key-outside-block-map.md
const walkFlowMapChildren: ChildrenWalk = childrenWalk(function* (children, path, depth) {
  const walk: MapWalkState = MapWalkState.make({ expectingKey: true, keyHasContent: false, crossedNewline: false })
  for (const child of children) {
    yield* walkFlowMapChild(child, path, depth, walk)
  }
})

function* walkDocument(doc: CstNode): Generator<CstVisitorEvent> {
  const path: Path = []
  const depth = 0

  yield CstVisitorEvent.cases.CstDocumentStartEvent.make({ path, depth })
  yield* walkSiblings(childrenOf(doc), path, depth + 1)
  yield CstVisitorEvent.cases.CstDocumentEndEvent.make({ path, depth })
}

/**
 * Walks YAML source text at the CST level and yields {@link CstVisitorEvent}
 * values in document order.
 *
 * **Details**
 *
 * Events are emitted for every CST node encountered during traversal,
 * including `CstDocumentStartEvent`/`CstDocumentEndEvent` pairs, collection
 * open/close events, and leaf-node events for scalars, aliases, comments, and
 * directives.
 *
 * All content is delivered as raw source strings — `true` is still the string
 * `"true"`. CST-level errors are surfaced as {@link CstErrorEvent} records;
 * the generator never throws.
 *
 * **Example** (Observe document boundaries around a scalar)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { cstEvents } from "./cstVisitor.ts"
 *
 * const tags = Array.from(cstEvents("true"), event => event._tag)
 * A.join(tags, ",") // => "CstDocumentStartEvent,CstScalarEvent,CstDocumentEndEvent"
 * ```
 *
 * @category converting
 */
export function* cstEvents(text: string): IterableIterator<CstVisitorEvent> {
  for (const doc of parseCSTAll(text)) {
    yield* walkDocument(doc)
  }
}
