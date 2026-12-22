/**
 * The mutable state one composition carries: the source text, the anchors, the tag handles and the diagnostics found so far. One state belongs to one composition and is never shared between two.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import * as O from "@beep/utils/Option"

import type { YamlMap, YamlNode, YamlSeq } from "../../YamlNode.ts"
import { RawDiagnostic } from "../../YamlRawDocument.schema.ts"
import type { Buffer } from "../buffer.ts"
import { makeBuffer } from "../buffer.ts"
import type { CstNode } from "../cst.ts"
import { $I } from "../identity.ts"
import type { ParseOptionsInput } from "../options.ts"
import { trimmed } from "../text.ts"
import type { CommentFields } from "./comments.ts"
import { EscapedComment } from "./comments.ts"

type CommentFieldsView = S.Struct.Type<typeof CommentFields.fields>

let singleEntryMemoText: string | undefined
let singleEntryMemoLineStarts: ReadonlyArray<number> = []

/**
 * Indexes the source offsets where each line begins for repeated position lookups.
 *
 * **Details**
 *
 * The first line starts at zero; each newline contributes the offset immediately
 * after it, including a trailing empty line. A single-entry cache reuses the
 * index for the same document text.
 *
 * **Example** (Locate line boundaries)
 *
 * ```ts
 * import { getLineStarts } from "./state.ts"
 *
 * getLineStarts("a\nb\n") // => [0, 2, 4]
 * ```
 *
 * @category getters
 */
export function getLineStarts(text: string): ReadonlyArray<number> {
  if (singleEntryMemoText === text) return singleEntryMemoLineStarts
  const starts = [0]
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\r") {
      if (text[i + 1] === "\n") i++
      starts.push(i + 1)
    } else if (text[i] === "\n") starts.push(i + 1)
  }
  singleEntryMemoText = text
  singleEntryMemoLineStarts = starts
  return starts
}

/**
 * A zero-based source line and column.
 *
 * **Details**
 *
 * A zero-based source position: the line and the column within it.
 *
 * **Example** (Construct a source position)
 *
 * ```ts
 * import { LineColumn } from "./state.ts"
 *
 * const position = LineColumn.make({ line: 0, column: 1 })
 * position.column // => 1
 * ```
 *
 * @see {@link LineColumn.Encoded} for the `line` and `column` fields
 * @category models
 */
export class LineColumn extends S.Opaque<LineColumn, { readonly brand: unique symbol }>()(
  S.Struct({
    line: S.Finite.pipe(S.annotateKey({ description: "Zero-based source line." })),
    column: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based column within the line; a line-leading byte-order mark occupies none."
      })
    )
  }).pipe($I.annotate("LineColumn", { description: "A zero-based source line and column." }))
) {}

export declare namespace LineColumn {
  /**
   * `LineColumn` as it is encoded.
   *
   * @see {@link LineColumn} for the schema that checks the `line` and `column` fields
   * @category models
   */
  export interface Encoded {
    readonly line: number
    readonly column: number
  }
}

/**
 * Finds the zero-based line and column of `offset` in the source text.
 *
 * **Details**
 *
 * A byte-order mark at the line start
 * occupies no column, matching the lexer and `columnAt`, so a
 * diagnostic's `character` behind a BOM equals the BOM-less document's.
 * Offsets are clamped to the source bounds before looking up the position.
 *
 * **Example** (Ignore a leading byte-order mark)
 *
 * ```ts
 * import { lineCol } from "./state.ts"
 *
 * const position = lineCol("\uFEFFabc", 2)
 * const summary = `${position.line}:${position.column}` // => "0:1"
 * ```
 *
 * @category getters
 */
export function lineCol(...[text, offset]: [text: string, offset: number]): LineColumn {
  const starts = getLineStarts(text)
  const pos = Num.clamp(offset, { minimum: 0, maximum: text.length })
  let lastLineStartingAtOrBeforePos = 0
  let hi = starts.length - 1
  while (lastLineStartingAtOrBeforePos < hi) {
    const mid = (lastLineStartingAtOrBeforePos + hi + 1) >> 1
    const start = starts[mid]
    if (P.isNotUndefined(start) && start <= pos) {
      lastLineStartingAtOrBeforePos = mid
    } else {
      hi = mid - 1
    }
  }
  const line = lastLineStartingAtOrBeforePos
  const lineStart = A.getUnsafe(starts, line)
  const bom = text[lineStart] === "\uFEFF" && pos > lineStart ? 1 : 0
  return LineColumn.make({ line, column: pos - lineStart - bom })
}

/**
 * Checks whether offsetA and offsetB are on the same source line (no newline between them).
 *
 * **Example** (Compare offsets across a newline)
 *
 * ```ts
 * import { sameLine } from "./state.ts"
 *
 * sameLine("ab\ncd", 0, 1) // => true
 * sameLine("ab\ncd", 0, 3) // => false
 * ```
 *
 * @category predicates
 */
export function sameLine(...[text, offsetA, offsetB]: [text: string, offsetA: number, offsetB: number]): boolean {
  const lo = Math.min(offsetA, offsetB)
  const hi = Math.max(offsetA, offsetB)
  for (let i = lo; i < hi && i < text.length; i++) {
    if (text[i] === "\n" || text[i] === "\r") return false
  }
  return true
}

/**
 * Checks whether there is non-whitespace content before `offset` on the same line.
 *
 * **Details**
 *
 * Spaces and tabs are skipped; a carriage return or newline ends the scan.
 *
 * **Example** (Detect content before a scalar)
 *
 * ```ts
 * import { hasNonWhitespaceBeforeOnLine } from "./state.ts"
 *
 * hasNonWhitespaceBeforeOnLine("  key: value", 7) // => true
 * hasNonWhitespaceBeforeOnLine("  value", 2) // => false
 * ```
 *
 * @category predicates
 */
export function hasNonWhitespaceBeforeOnLine(...[text, offset]: [text: string, offset: number]): boolean {
  for (let i = offset - 1; i >= 0; i--) {
    const ch = text[i]
    if (ch === "\n" || ch === "\r") return false
    if (ch !== " " && ch !== "\t") return true
  }
  return false
}

/**
 * Finds the column of the first non-whitespace character on the line
 * containing the given offset.
 *
 * **Details**
 *
 * Used to compute the "effective" indent of a
 * line when properties (tag/anchor) precede the actual content scalar —
 * the indent is the leftmost column on the line, not the scalar's column.
 *
 * **Example** (Measure indentation before an anchor)
 *
 * ```ts
 * import { lineIndentColumn } from "./state.ts"
 *
 * lineIndentColumn("  &name value", 8) // => 2
 * ```
 *
 * @category getters
 */
export function lineIndentColumn(...[text, offset]: [text: string, offset: number]): number {
  let lineStart = offset
  while (lineStart > 0 && text[lineStart - 1] !== "\n" && text[lineStart - 1] !== "\r") lineStart--
  let i = lineStart
  while (i < text.length && (text[i] === " " || text[i] === "\t")) i++
  return i - lineStart
}

/**
 * Writable pending composer metadata with absent keys omitted.
 *
 * **Details**
 *
 * Describes writable pending anchor, tag, and comment metadata for the next composed node.
 *
 * Absent metadata keys are omitted rather than assigned undefined.
 *
 * **Example** (Decode pending anchor metadata)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { NodeMeta } from "./state.ts"
 *
 * const meta = await S.decodeEffect(NodeMeta)({ anchor: "config" }).pipe(Effect.runPromise)
 * meta.anchor // => "config"
 * ```
 *
 * @see {@link NodeMeta.Encoded} for fields such as `tag` and `anchor`
 * @category models
 */
export class NodeMeta extends S.Opaque<NodeMeta, { readonly brand: unique symbol }>()(
  S.Struct({
    anchor: S.String.pipe(
      S.optionalKey,
      S.annotateKey({ description: "Pending anchor name to attach to the next node." })
    ),
    tagSpan: S.Struct({
      offset: S.Finite.pipe(S.annotateKey({ description: "Offset of the explicit tag CST token." })),
      length: S.Finite.pipe(S.annotateKey({ description: "Length of the explicit tag CST token." }))
    }).pipe(
      $I.annotate("TagSpan", { description: "Exact source span of a pending explicit tag token." }),
      S.optionalKey,
      S.annotateKey({ description: "Source provenance retained while the tag is pending." })
    ),
    tag: S.String.pipe(
      S.optionalKey,
      S.annotateKey({ description: "Pending explicit tag to attach to the next node." })
    ),
    comment: S.String.pipe(
      S.optionalKey,
      S.annotateKey({ description: "Pending comment text to attach to the next node." })
    )
  }).pipe($I.annotate("NodeMeta", { description: "Writable pending composer metadata with absent keys omitted." }))
) {}

export declare namespace NodeMeta {
  /**
   * `NodeMeta` as it is encoded.
   *
   * @see {@link NodeMeta} for the schema that checks fields such as `tag` and `anchor`
   * @category models
   */
  export interface Encoded {
    readonly tag?: string
    readonly anchor?: string
    readonly comment?: string
    readonly tagSpan?: { readonly offset: number; readonly length: number }
  }
}

/**
 * Checks whether an anchor, tag, or comment is waiting to be attached to a node.
 *
 * **Example** (Detect pending metadata)
 *
 * ```ts
 * import { hasMeta, NodeMeta } from "./state.ts"
 *
 * hasMeta(NodeMeta.make({ anchor: "config" })) // => true
 * hasMeta(NodeMeta.make({})) // => false
 * ```
 *
 * @category predicates
 */
export function hasMeta(m: NodeMeta): boolean {
  return P.isNotUndefined(m.anchor) || P.isNotUndefined(m.tag) || P.isNotUndefined(m.comment)
}

/**
 * Empties the pending metadata a reference holds, so every key is absent.
 *
 * **Details**
 *
 * Metadata is an immutable value; a walk that collects it keeps it in a `MutableRef`, and this sets that reference
 * to metadata with no keys.
 *
 * **Example** (Consume pending metadata)
 *
 * ```ts
 * import * as MutableRef from "effect/MutableRef"
 * import { clearMeta, hasMeta, NodeMeta } from "./state.ts"
 *
 * const meta = MutableRef.make(NodeMeta.make({ anchor: "config", comment: "settings" }))
 * clearMeta(meta)
 * meta.pipe(MutableRef.get, hasMeta) // => false
 * ```
 *
 * @category programs
 */
export function clearMeta(m: MutableRef.MutableRef<NodeMeta>): void {
  MutableRef.set(m, NodeMeta.make({}))
}

/**
 * Copies the comment-fidelity field triple carried by the four public node classes
 * (and `YamlPair`).
 *
 * **Details**
 *
 * Conditional-spread helper so AST rebuild sites copy all
 * three without hand-maintaining the list — and never emit an explicit
 * `undefined` into a v4 `optionalKey` field.
 *
 * **Example** (Copy comments while omitting absent fields)
 *
 * ```ts
 * import * as P from "effect/Predicate"
 * import { commentProps } from "./state.ts"
 *
 * const copied = commentProps({ comment: "settings", spaceBefore: false })
 * copied.comment // => "settings"
 * copied.spaceBefore // => false
 * P.hasProperty(copied, "commentBefore") // => false
 * ```
 *
 * @category getters
 */
export function commentProps(n: CommentFieldsView): CommentFieldsView {
  return O.getSomesStruct({
    commentBefore: O.fromUndefinedOr(n.commentBefore),
    comment: O.fromUndefinedOr(n.comment),
    spaceBefore: O.fromUndefinedOr(n.spaceBefore)
  })
}

/**
 * Records an `UnexpectedToken` diagnostic for a lexer/parser `error` CST node.
 *
 * **Example** (Report an error node)
 *
 * ```ts
 * import { CstNode } from "../cst.ts"
 * import { ParseOptionsInput } from "../options.ts"
 * import { reportUnexpectedContent, createState } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 *
 * const state = createState("\t", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * reportUnexpectedContent(state, CstNode.make({ type: "Error", source: "\t", offset: 0, length: 1 }))
 * state.errors.items()[0]?.message // => "Unexpected content: (empty)"
 * ```
 *
 * @category programs
 */
export const reportUnexpectedContent: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Report an error node in a pipe)
   *
   * ```ts
   * import { CstNode } from "../cst.ts"
   * import { ParseOptionsInput } from "../options.ts"
   * import { reportUnexpectedContent, createState } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { pipe } from "effect/Function"
   *
   * const state = createState("\t", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * pipe(state, reportUnexpectedContent(CstNode.make({ type: "Error", source: "\t", offset: 0, length: 1 })))
   * state.errors.items()[0]?.message // => "Unexpected content: (empty)"
   * ```
   */
  (child: CstNode): (state: ComposerState) => void
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Report an error node)
   *
   * ```ts
   * import { CstNode } from "../cst.ts"
   * import { ParseOptionsInput } from "../options.ts"
   * import { reportUnexpectedContent, createState } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   *
   * const state = createState("\t", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * reportUnexpectedContent(state, CstNode.make({ type: "Error", source: "\t", offset: 0, length: 1 }))
   * state.errors.items()[0]?.message // => "Unexpected content: (empty)"
   * ```
   */
  (state: ComposerState, child: CstNode): void
} = dual(2, (state: ComposerState, child: CstNode): void => {
  state.errors.push(
    RawDiagnostic.make({
      code: "UnexpectedToken",
      message: `Unexpected content: ${Str.isEmpty(trimmed(child.source)) ? "(empty)" : trimmed(child.source)}`,
      offset: child.offset,
      length: child.length
    })
  )
})

/**
 * Gives the metadata with a `tag` CST node as its pending tag, with its source
 * span, and marks the node's offset as consumed by a node property.
 *
 * **Example** (Record a pending tag)
 *
 * ```ts
 * import { CstNode } from "../cst.ts"
 * import { ParseOptionsInput } from "../options.ts"
 * import { createState, NodeMeta, recordPendingTag } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 *
 * const state = createState("!!str a", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const meta = recordPendingTag(NodeMeta.make({}), CstNode.make({ type: "Tag", source: "!!str", offset: 0, length: 5 }), state)
 * meta.tag // => "!!str"
 * meta.tagSpan?.length // => 5
 * ```
 *
 * @category combinators
 */
export const recordPendingTag: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Record a pending tag in a pipe)
   *
   * ```ts
   * import { CstNode } from "../cst.ts"
   * import { ParseOptionsInput } from "../options.ts"
   * import { createState, NodeMeta, recordPendingTag } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { pipe } from "effect/Function"
   *
   * const state = createState("!!str a", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const meta = pipe(NodeMeta.make({}), recordPendingTag(CstNode.make({ type: "Tag", source: "!!str", offset: 0, length: 5 }), state))
   * meta.tag // => "!!str"
   * meta.tagSpan?.length // => 5
   * ```
   */
  (child: CstNode, state: ComposerState): (meta: NodeMeta) => NodeMeta
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Record a pending tag)
   *
   * ```ts
   * import { CstNode } from "../cst.ts"
   * import { ParseOptionsInput } from "../options.ts"
   * import { createState, NodeMeta, recordPendingTag } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   *
   * const state = createState("!!str a", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const meta = recordPendingTag(NodeMeta.make({}), CstNode.make({ type: "Tag", source: "!!str", offset: 0, length: 5 }), state)
   * meta.tag // => "!!str"
   * meta.tagSpan?.length // => 5
   * ```
   */
  (meta: NodeMeta, child: CstNode, state: ComposerState): NodeMeta
} = dual(3, (meta: NodeMeta, child: CstNode, state: ComposerState): NodeMeta => {
  MutableHashSet.add(state.tagOffsets, child.offset)
  return NodeMeta.make(
    Struct.assign(meta, { tag: child.source, tagSpan: { offset: child.offset, length: child.length } })
  )
})

type CollectionPropsView = Pick<YamlMap, "tag" | "anchor" | "commentBefore" | "comment" | "spaceBefore">

/**
 * Copies a collection's tag, anchor and comment-fidelity triple for a
 * rebuild, omitting absent fields.
 *
 * **Details**
 *
 * Conditional-spread helper so collection rebuild sites copy all five
 * without hand-maintaining the list — and never emit an explicit
 * `undefined` into a v4 `optionalKey` field.
 *
 * **Example** (Copy collection properties)
 *
 * ```ts
 * import * as P from "effect/Predicate"
 * import { collectionProps } from "./state.ts"
 * import { YamlSeq } from "@beep/yaml/YamlNode"
 *
 * const seq = YamlSeq.make({ items: [], style: "flow", anchor: "list", offset: 0, length: 2 })
 * const copied = collectionProps(seq)
 * copied.anchor // => "list"
 * P.hasProperty(copied, "tag") // => false
 * ```
 *
 * @category getters
 */
export function collectionProps(n: CollectionPropsView): CollectionPropsView {
  return O.getSomesStruct({
    tag: O.fromUndefinedOr(n.tag),
    anchor: O.fromUndefinedOr(n.anchor),
    commentBefore: O.fromUndefinedOr(n.commentBefore),
    comment: O.fromUndefinedOr(n.comment),
    spaceBefore: O.fromUndefinedOr(n.spaceBefore)
  })
}

/**
 * Provides the flow-composer dispatch injected by `document.ts` when creating state.
 *
 * **Details**
 *
 * Block composition recurses into flow composition (a block value can be a
 * flow collection) while flow never recurses back into block; threading the
 * flow composers through state keeps `block.ts` from importing `flow.ts`
 * (which imports the shared pair-building machinery from `block.ts` —
 * `noImportCycles` is error-level).
 *
 * @category models
 */
export interface FlowComposers {
  /**
   * Composes a flow mapping CST node into a `YamlMap`.
   */
  readonly composeFlowMap: {
    /**
     * Data-last: the composer state and optional metadata first, for a pipe.
     *
     * **Example** (Compose a flow mapping in a pipe)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import { pipe } from "effect/Function"
     * import * as O from "effect/Option"
     * import { parseCSTAll } from "../cstParser.ts"
     * import { ParseOptionsInput } from "../options.ts"
     * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
     * import { createState, type FlowComposers } from "./state.ts"
     *
     * const text = "{a: 1}"
     * const cst = O.fromUndefinedOr(parseCSTAll(text)[0]?.children).pipe(
     *   O.flatMap(A.findFirst((child) => child.type === "FlowMap")),
     *   O.getOrThrow
     * )
     * const flow: FlowComposers = { composeFlowMap, composeFlowSeq }
     * const state = createState(text, flow, ParseOptionsInput.make({}))
     * pipe(cst, flow.composeFlowMap(state, undefined, undefined)).items.length // => 1
     * ```
     */
    (state: ComposerState, meta?: NodeMeta, parentBlockColumn?: number): (cst: CstNode) => YamlMap
    /**
     * Data-first: the flow mapping CST node and composer state in one call.
     *
     * **Example** (Compose a flow mapping)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import * as O from "effect/Option"
     * import { parseCSTAll } from "../cstParser.ts"
     * import { ParseOptionsInput } from "../options.ts"
     * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
     * import { createState, type FlowComposers } from "./state.ts"
     *
     * const text = "{a: 1}"
     * const cst = O.fromUndefinedOr(parseCSTAll(text)[0]?.children).pipe(
     *   O.flatMap(A.findFirst((child) => child.type === "FlowMap")),
     *   O.getOrThrow
     * )
     * const flow: FlowComposers = { composeFlowMap, composeFlowSeq }
     * const state = createState(text, flow, ParseOptionsInput.make({}))
     * flow.composeFlowMap(cst, state, undefined, undefined).items.length // => 1
     * ```
     */
    (cst: CstNode, state: ComposerState, meta?: NodeMeta, parentBlockColumn?: number): YamlMap
  }
  /**
   * Composes a flow sequence CST node into a `YamlSeq`.
   */
  readonly composeFlowSeq: {
    /**
     * Data-last: the composer state and optional metadata first, for a pipe.
     *
     * **Example** (Compose a flow sequence in a pipe)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import { pipe } from "effect/Function"
     * import * as O from "effect/Option"
     * import { parseCSTAll } from "../cstParser.ts"
     * import { ParseOptionsInput } from "../options.ts"
     * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
     * import { createState, type FlowComposers } from "./state.ts"
     *
     * const text = "[1, 2]"
     * const cst = O.fromUndefinedOr(parseCSTAll(text)[0]?.children).pipe(
     *   O.flatMap(A.findFirst((child) => child.type === "FlowSeq")),
     *   O.getOrThrow
     * )
     * const flow: FlowComposers = { composeFlowMap, composeFlowSeq }
     * const state = createState(text, flow, ParseOptionsInput.make({}))
     * pipe(cst, flow.composeFlowSeq(state, undefined, undefined)).items.length // => 2
     * ```
     */
    (state: ComposerState, meta?: NodeMeta, parentBlockColumn?: number): (cst: CstNode) => YamlSeq
    /**
     * Data-first: the flow sequence CST node and composer state in one call.
     *
     * **Example** (Compose a flow sequence)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import * as O from "effect/Option"
     * import { parseCSTAll } from "../cstParser.ts"
     * import { ParseOptionsInput } from "../options.ts"
     * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
     * import { createState, type FlowComposers } from "./state.ts"
     *
     * const text = "[1, 2]"
     * const cst = O.fromUndefinedOr(parseCSTAll(text)[0]?.children).pipe(
     *   O.flatMap(A.findFirst((child) => child.type === "FlowSeq")),
     *   O.getOrThrow
     * )
     * const flow: FlowComposers = { composeFlowMap, composeFlowSeq }
     * const state = createState(text, flow, ParseOptionsInput.make({}))
     * flow.composeFlowSeq(cst, state, undefined, undefined).items.length // => 2
     * ```
     */
    (cst: CstNode, state: ComposerState, meta?: NodeMeta, parentBlockColumn?: number): YamlSeq
  }
}

const AnchorTable = S.declare((u: unknown): u is MutableHashMap.MutableHashMap<string, YamlNode> =>
  MutableHashMap.isMutableHashMap(u)
).pipe($I.annotate("AnchorTable", { description: "Mutable anchor name to node table, held by reference." }))

const TagTable = S.declare((u: unknown): u is MutableHashMap.MutableHashMap<string, string> =>
  MutableHashMap.isMutableHashMap(u)
).pipe($I.annotate("TagTable", { description: "Mutable tag handle to prefix table, held by reference." }))

const OffsetSet = S.declare((u: unknown): u is MutableHashSet.MutableHashSet<number> =>
  MutableHashSet.isMutableHashSet(u)
).pipe($I.annotate("OffsetSet", { description: "Mutable set of consumed source offsets, held by reference." }))

interface CstNodeRun extends ReadonlyArray<CstNode> {}

const Counter = S.declare((u: unknown): u is MutableRef.MutableRef<number> =>
  P.hasProperty(u, "~effect/MutableRef")
).pipe($I.annotate("Counter", { description: "A changing count, held by reference." }))

const CstNodesCache = S.declare((u: unknown): u is MutableRef.MutableRef<O.Option<CstNodeRun>> =>
  P.hasProperty(u, "~effect/MutableRef")
).pipe($I.annotate("CstNodesCache", { description: "CST nodes cached on first use, held by reference." }))

const DiagnosticBuffer = S.declare((u: unknown): u is Buffer<RawDiagnostic> => P.isObject(u)).pipe(
  $I.annotate("DiagnosticBuffer", { description: "Diagnostics recorded in order, held by reference." })
)

const EscapedCommentBuffer = S.declare((u: unknown): u is Buffer<EscapedComment> => P.isObject(u)).pipe(
  $I.annotate("EscapedCommentBuffer", { description: "Escaped comments awaiting their composer, held by reference." })
)

const FlowDispatch: S.Codec<FlowComposers> = S.declare((u: unknown): u is FlowComposers => P.isObject(u)).pipe(
  $I.annotate("FlowDispatch", { description: "Flow-composer dispatch functions, held by reference." })
)

/**
 * Per-document composer state: source text, anchors, diagnostics, resolved options, nesting depth and flow
 * dispatch.
 *
 * **Details**
 *
 * Carries source text, anchors, diagnostics, parsing options, and nesting state
 * shared by composers while building a document.
 *
 * Flow dispatch connects block composition to flow composition, and escaped
 * comments are retained for the enclosing collection to consume.
 *
 * @see {@link ComposerState.Encoded} for fields such as `flow` and `errors`
 * @see {@link EscapedComment} for the comments retained for the enclosing collection
 * @category models
 */
export class ComposerState extends S.Opaque<ComposerState, { readonly brand: unique symbol }>()(
  S.Struct({
    aliasCount: Counter.pipe(S.annotateKey({ description: "Alias nodes composed so far in the document." })),
    anchors: AnchorTable.pipe(S.annotateKey({ description: "Anchor name to the most recent node it labels." })),
    /** Current collection-nesting depth — see {@link enterNesting}. */
    depth: Counter.pipe(S.annotateKey({ description: "Current collection-nesting depth." })),
    errors: DiagnosticBuffer.pipe(S.annotateKey({ description: "Error diagnostics recorded while composing." })),
    /**
     * Comments that outlived a nested collection at a column shallower than
     * its content — the enclosing composer drains these into its own item
     * stream right after the nested node lands (see comments.ts
     * EscapedComment). Cleared at every document boundary.
     */
    escapedComments: EscapedCommentBuffer.pipe(
      S.annotateKey({
        description: "Comments escaped from a nested collection, awaiting the enclosing composer."
      })
    ),
    /** Flow-composer dispatch — see {@link FlowComposers}. */
    flow: FlowDispatch.pipe(
      S.annotateKey({ description: "Flow-composer dispatch threaded from the document composer." })
    ),
    options: S.Struct({
      strict: S.Boolean.pipe(S.annotateKey({ description: "Whether parse errors are failures." })),
      maxAliasCount: S.Finite.pipe(S.annotateKey({ description: "Alias nodes allowed per document." })),
      uniqueKeys: S.Boolean.pipe(S.annotateKey({ description: "Whether duplicate keys are errors." }))
    }).pipe(S.annotateKey({ description: "Resolved parse options with defaults applied." })),
    /** CST tag provenance cached for standalone resolver calls without pending node metadata. */
    tagCstCache: CstNodesCache.pipe(
      S.annotateKey({
        description: "CST tag provenance cached for standalone resolver calls without pending node metadata."
      })
    ),
    /** Tag handle to prefix map from %TAG directives (e.g. "!!" maps to "tag:yaml.org,2002:") */
    tagMap: TagTable.pipe(S.annotateKey({ description: "Tag handle to prefix map from %TAG directives." })),
    /** Offsets consumed as node properties rather than folded plain-scalar content. */
    tagOffsets: OffsetSet.pipe(
      S.annotateKey({
        description: "Offsets consumed as node properties rather than folded plain-scalar content."
      })
    ),
    text: S.String.pipe(S.annotateKey({ description: "The document source text." })),
    warnings: DiagnosticBuffer.pipe(S.annotateKey({ description: "Warning diagnostics recorded while composing." }))
  }).pipe(
    $I.annotate("ComposerState", {
      description:
        "Per-document composer state: source text, anchors, diagnostics, resolved options, nesting depth and flow dispatch."
    })
  )
) {}

export declare namespace ComposerState {
  /**
   * `ComposerState` as it is encoded.
   *
   * @see {@link ComposerState} for the schema that checks fields such as `flow` and `errors`
   * @category models
   */
  export interface Encoded {
    readonly flow: FlowComposers
    readonly errors: Buffer<RawDiagnostic>
    readonly warnings: Buffer<RawDiagnostic>
    readonly text: string
    readonly anchors: MutableHashMap.MutableHashMap<string, YamlNode>
    readonly escapedComments: Buffer<EscapedComment>
    readonly options: { readonly strict: boolean; readonly maxAliasCount: number; readonly uniqueKeys: boolean }
    readonly tagOffsets: MutableHashSet.MutableHashSet<number>
    readonly aliasCount: MutableRef.MutableRef<number>
    readonly depth: MutableRef.MutableRef<number>
    readonly tagCstCache: MutableRef.MutableRef<O.Option<CstNodeRun>>
    readonly tagMap: MutableHashMap.MutableHashMap<string, string>
  }
}

/**
 * Initializes per-document composer state with empty anchors, diagnostics, and comment queues.
 *
 * **Details**
 *
 * The parse options come resolved (`ParseOptionsInput.make` gives the starting
 * values). The supplied flow dispatch is retained, and collection depth starts at zero.
 *
 * **Example** (Inspect default parsing options)
 *
 * ```ts
 * import * as MutableRef from "effect/MutableRef"
 * import { ParseOptionsInput } from "../options.ts"
 * import { createState } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 *
 * const state = createState("", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * state.options.maxAliasCount // => 100
 * MutableRef.get(state.depth) // => 0
 * ```
 *
 * @category constructors
 */
export function createState(
  ...[text, flow, options]: [text: string, flow: FlowComposers, options: ParseOptionsInput]
): ComposerState {
  return ComposerState.make({
    text,
    anchors: MutableHashMap.empty<string, YamlNode>(),
    aliasCount: MutableRef.make(0),
    errors: makeBuffer<RawDiagnostic>([]),
    warnings: makeBuffer<RawDiagnostic>([]),
    options,
    tagMap: MutableHashMap.empty<string, string>(),
    tagOffsets: MutableHashSet.empty<number>(),
    flow,
    depth: MutableRef.make(0),
    escapedComments: makeBuffer<EscapedComment>([]),
    tagCstCache: MutableRef.make(O.none())
  })
}

/**
 * Limits the maximum collection-nesting depth the composer will recurse into.
 *
 * **Gotchas**
 *
 * The
 * composer (and every downstream tree walker: value extraction, stringify,
 * the visitor) recurses per node, so unbounded nesting is a stack-overflow
 * denial-of-service vector. 256 is far beyond any real document and leaves
 * a wide margin under the observed overflow point (~900 nesting levels with
 * the composer's multi-frame recursion chain per level).
 *
 * **Example** (Inspect the collection depth budget)
 *
 * ```ts
 * import { MAX_NESTING_DEPTH } from "./state.ts"
 *
 * MAX_NESTING_DEPTH // => 256
 * ```
 *
 * @category constants
 */
export const MAX_NESTING_DEPTH = 256

/**
 * Enters one collection-nesting level when the depth budget permits recursion.
 *
 * **Gotchas**
 *
 * Returns `false` — after recording a
 * single fatal `NestingDepthExceeded` diagnostic — when the depth budget is
 * exhausted; the caller must then return a leaf placeholder instead of
 * recursing. Balance every `true` return with {@link exitNesting}.
 *
 * **Example** (Reject recursion beyond the depth limit)
 *
 * ```ts
 * import { CstNode } from "../cst.ts"
 * import { ParseOptionsInput } from "../options.ts"
 * import * as MutableRef from "effect/MutableRef"
 * import { createState, enterNesting, MAX_NESTING_DEPTH } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 *
 * const state = createState("", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * MutableRef.set(state.depth, MAX_NESTING_DEPTH)
 * enterNesting(state, CstNode.make({ type: "FlowSeq", source: "[]", offset: 0, length: 2 })) // => false
 * state.errors.items()[0]?.code // => "NestingDepthExceeded"
 * ```
 *
 * @category programs
 */
export function enterNesting(...[state, cst]: [state: ComposerState, cst: CstNode]): boolean {
  if (MutableRef.get(state.depth) >= MAX_NESTING_DEPTH) {
    if (!A.some(state.errors.items(), (e) => e.code === "NestingDepthExceeded")) {
      state.errors.push(
        RawDiagnostic.make({
          code: "NestingDepthExceeded",
          message: `Nesting depth exceeded maximum of ${MAX_NESTING_DEPTH}`,
          offset: cst.offset,
          length: 1
        })
      )
    }
    return false
  }
  MutableRef.increment(state.depth)
  return true
}

/**
 * Leaves one collection-nesting level by decrementing the tracked depth.
 *
 * **Gotchas**
 *
 * Call only to balance a successful {@link enterNesting}; the decrement does
 * not check for an already-zero depth.
 *
 * **Example** (Balance successful collection entry)
 *
 * ```ts
 * import * as MutableRef from "effect/MutableRef"
 * import { CstNode } from "../cst.ts"
 * import { ParseOptionsInput } from "../options.ts"
 * import { createState, enterNesting, exitNesting } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 *
 * const state = createState("", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * if (enterNesting(state, CstNode.make({ type: "FlowSeq", source: "[]", offset: 0, length: 2 }))) {
 *   exitNesting(state)
 * }
 * MutableRef.get(state.depth) // => 0
 * ```
 *
 * @category programs
 */
export function exitNesting(state: ComposerState): void {
  MutableRef.decrement(state.depth)
}
