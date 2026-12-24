/**
 * Ported from commonmark.js@0.31.2 (https://github.com/commonmark/commonmark.js)
 *
 * **Details**
 *
 * Copyright (c) 2014-2023 John MacFarlane
 * License: BSD-2-Clause
 *
 * Port notes: upstream keeps the block-construct table (`blocks`), the
 * block-start array (`blockStarts`) and the parser itself in one file, with
 * each construct reaching into parser internals by name. Here the vocabulary
 * the two sides share is extracted into this leaf so the registry can import
 * the construct modules and the construct modules can import these types
 * without closing an import cycle (`noImportCycles` is error-level).
 *
 * The mutable engine state — `BlockNode`, its `BlockData` bag, the shared
 * `ListData` and `TableData` records, the `BlockScanner` surface and the
 * construct/start/dialect tables — are concrete internal classes (D-42); the
 * immutable records that cross module boundaries are branded `S.Opaque`
 * schemas the engine builds as plain encoded values and never `make`s per
 * node (D-39). The mutable `BlockNode` is upstream's `Node` during the block
 * pass only. It never leaves the engine: `blockParser.ts` materializes the immutable,
 * mdast-shaped `MarkdownNode` classes from it once the tree is closed. Two
 * fields have no upstream counterpart, both serving the offset delta —
 * `startOffset`/`endOffset`, and the `segments` that map accumulated string
 * content back to the source it was copied from.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { defect } from "@beep/utils/Defect"

import type {
  BulletChar,
  FenceChar,
  FlowContent,
  Heading,
  HeadingDepth,
  HeadingStyle,
  ListDelimiter,
  ListItem,
  Paragraph,
  PhrasingContent,
  Position,
  Root,
  TableAlign,
  TableCell,
  TableRow,
  ThematicBreakChar
} from "../MarkdownNode.ts"
import { MarkdownNodeKind } from "../MarkdownNode.ts"
import { $I } from "./identity.ts"

/**
 * Block construct kinds recognized by the engine.
 *
 * @see {@link BlockType.Encoded} for the input alternatives including `"document"` and `"blockquote"`
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const BlockType = LiteralKit([
  "document",
  "blockquote",
  "list",
  "listItem",
  "paragraph",
  "heading",
  "thematicBreak",
  "code",
  "html",
  "definition",
  "footnoteDefinition",
  "table",
  "tableRow",
  "tableCell"
]).pipe($I.annotate("BlockType", { description: "Block construct kinds recognized by the engine." }))

export type BlockType = typeof BlockType.Type

export declare namespace BlockType {
  /**
   * The encoded form accepted by `BlockType`.
   *
   * @see {@link BlockType} for the schema that distinguishes the cases including `"document"` and `"blockquote"`
   * @category models
   */
  export type Encoded =
    | "document"
    | "blockquote"
    | "list"
    | "listItem"
    | "paragraph"
    | "heading"
    | "thematicBreak"
    | "code"
    | "html"
    | "definition"
    | "table"
    | "tableRow"
    | "tableCell"
    | "footnoteDefinition"
}

/**
 * A contiguous source run copied into a leaf block's inline text.
 *
 * @see {@link RawInlineSegment.Encoded} for fields such as `textOffset` and `sourceOffset`
 * @category models
 
 */
export class RawInlineSegment extends S.Opaque<RawInlineSegment, { readonly brand: unique symbol }>()(
  S.Struct({
    textOffset: S.Finite.pipe(
      S.annotateKey({
        description: "Index into the accumulated block content where this run starts."
      })
    ),
    sourceOffset: S.Finite.pipe(
      S.annotateKey({
        description: "Absolute source offset of the run's first character."
      })
    ),
    length: S.Finite.pipe(S.annotateKey({ description: "Length of the verbatim source run in characters." }))
  }).pipe(
    $I.annotate("RawInlineSegment", {
      description: "A contiguous source run copied into a leaf block's inline text."
    })
  )
) {}

export declare namespace RawInlineSegment {
  /**
   * The plain segment record the engine builds per copied run: a constructed {@link RawInlineSegment} or an object literal with the same fields.
   *
   * @see {@link RawInlineSegment} for the schema that checks fields such as `textOffset` and `sourceOffset`
   * @category models
   */
  export interface Encoded {
    readonly textOffset: number
    readonly sourceOffset: number
    readonly length: number
  }
}

/**
 * A node that owns parsed phrasing content — the parent side of a
 * {@link RawInlineSlice}.
 *
 * **Details**
 *
 * A GFM table cell is one of these even though it is not a leaf block: cells
 * are the block pass's other inline host, and they go through the same
 * `inlineSlice`/`registerInline` seam every leaf does.
 *
 * @category models
 */
export type InlineHost = Paragraph | Heading | TableCell

/**
 * A leaf block's raw inline text, handed to the inline pass.
 *
 * **Details**
 *
 * `parent` is the materialized node the parsed children belong to; `text` is
 * the trimmed content; `startOffset` is where `text` begins in the source,
 * and `segments` maps the rest of it (see {@link RawInlineSegment}).
 *
 * An engine record (D-42), not a schema: `parent` is a node of the tree the
 * facade has not admitted yet, and a schema `make` here would re-walk it —
 * the per-node cost D-39 removes by admitting the finished tree once.
 *
 * **Example** (Read a reported inline slice)
 *
 * ```ts
 * import { parseBlocks } from "./blockParser.ts"
 *
 * const [slice] = parseBlocks("hello\n").rawInlines
 * void [slice?.parent.type, slice?.text]
 * ```
 *
 * @category models
 */
export class RawInlineSlice {
  /** The materialized node that will own the parsed inline children. */
  readonly parent: InlineHost
  /** Source runs mapping the inline text back to the document. */
  readonly segments: ReadonlyArray<RawInlineSegment.Encoded>
  /** Absolute source offset where the inline text begins. */
  readonly startOffset: number
  /** Trimmed inline text prepared by the block pass. */
  readonly text: string

  constructor(parent: InlineHost, prepared: PreparedInline) {
    this.parent = parent
    this.text = prepared.text
    this.startOffset = prepared.startOffset
    this.segments = prepared.segments
  }
}

/**
 * A leaf's inline text prepared for materialization, before it has a parent.
 *
 * **Details**
 *
 * An engine record (D-42), not a schema: `children` are inline nodes the
 * facade has not admitted yet (see {@link RawInlineSlice}). Any object with
 * these fields is one, so the inline seam builds it as a literal.
 *
 * **Example** (Prepare an empty inline run)
 *
 * ```ts
 * import type { PreparedInline } from "./blockTypes.ts"
 *
 * const prepared: PreparedInline = { text: "", startOffset: 0, endOffset: 0, segments: [], children: [] }
 * void (prepared.text.length)
 * ```
 *
 * @category models
 */
export class PreparedInline {
  /** The temporary passthrough children (see `rawInline.ts`). */
  readonly children: ReadonlyArray<PhrasingContent>
  /** Absolute source offset where the inline text ends. */
  readonly endOffset: number
  /** Source runs mapping the inline text back to the document. */
  readonly segments: ReadonlyArray<RawInlineSegment.Encoded>
  /** Absolute source offset where the inline text begins. */
  readonly startOffset: number
  /** Inline text prepared for materialization. */
  readonly text: string

  constructor(
    text: string,
    startOffset: number,
    endOffset: number,
    segments: ReadonlyArray<RawInlineSegment.Encoded>,
    children: ReadonlyArray<PhrasingContent>
  ) {
    this.text = text
    this.startOffset = startOffset
    this.endOffset = endOffset
    this.segments = segments
    this.children = children
  }
}

/**
 * A parsed link reference definition awaiting materialization.
 *
 * @see {@link DefinitionData.Encoded} for fields such as `key` and `identifier`
 * @category models
 
 */
export class DefinitionData extends S.Opaque<DefinitionData, { readonly brand: unique symbol }>()(
  S.Struct({
    key: S.String.pipe(S.annotateKey({ description: "The case-folded lookup key." })),
    identifier: S.String.pipe(
      S.annotateKey({
        description: "mdast's identifier: the normalized label, lowercased."
      })
    ),
    label: S.String.pipe(S.annotateKey({ description: "mdast's label: the raw label text." })),
    url: S.String.pipe(
      S.annotateKey({
        description: "The decoded destination, never percent-encoded (see `references.ts`)."
      })
    ),
    title: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "The definition's title, absent when no title was provided."
      })
    )
  }).pipe(
    $I.annotate("DefinitionData", { description: "A parsed link reference definition awaiting materialization." })
  )
) {}

export declare namespace DefinitionData {
  /**
   * The encoded form accepted by `DefinitionData`.
   *
   * @see {@link DefinitionData} for the schema that checks fields such as `key` and `identifier`
   * @category models
   */
  export interface Encoded {
    readonly key: string
    readonly identifier: string
    readonly label: string
    readonly url: string
    readonly title?: string
  }
}

/**
 * A GFM footnote definition's label carried on the block.
 *
 * @see {@link FootnoteData.Encoded} for fields such as `key` and `identifier`
 * @see {@link DefinitionData} for the shared `key` and `identifier` fields
 * @category models
 
 */
export class FootnoteData extends S.Opaque<FootnoteData, { readonly brand: unique symbol }>()(
  S.Struct({
    key: DefinitionData.fields.key,
    identifier: DefinitionData.fields.identifier,
    label: S.String.pipe(S.annotateKey({ description: "mdast's label: the raw label text, as written." }))
  }).pipe($I.annotate("FootnoteData", { description: "A GFM footnote definition's label carried on the block." }))
) {}

export declare namespace FootnoteData {
  /**
   * The encoded form accepted by `FootnoteData`.
   *
   * @see {@link FootnoteData} for the schema that checks fields such as `key` and `identifier`
   * @category models
   */
  export interface Encoded {
    readonly key: string
    readonly identifier: string
    readonly label: string
  }
}

/**
 * The list kinds a bullet or ordered list marker opens.
 *
 * @see {@link ListType.Encoded} for the input alternatives `"bullet"` and `"ordered"`
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const ListType = LiteralKit(["bullet", "ordered"]).pipe(
  $I.annotate("ListType", { description: "The list kinds a bullet or ordered list marker opens." })
)

export type ListType = typeof ListType.Type

export declare namespace ListType {
  /**
   * The encoded form accepted by `ListType`.
   *
   * @see {@link ListType} for the schema that distinguishes the cases `"bullet"` and `"ordered"`
   * @category models
   */
  export type Encoded = "bullet" | "ordered"
}

/**
 * A list marker's parsed shape, upstream's `_listData`.
 *
 * **Details**
 *
 * Mutable engine state (D-42): one record is shared by a list and the item
 * whose marker opened it, and the list's finalize writes `tight` back onto it.
 *
 * **Example** (Open an ordered list's marker record)
 *
 * ```ts
 * import { ListData } from "./blockTypes.ts"
 *
 * const data = new ListData("ordered", 0)
 * data.start = 3
 * void [data.type, data.tight, data.start]
 * ```
 *
 * @category models
 */
export class ListData {
  private readonly _bulletChar = MutableRef.make<BulletChar | undefined>(undefined)
  private readonly _delimiter = MutableRef.make<ListDelimiter | undefined>(undefined)
  private readonly _markerOffset: MutableRef.MutableRef<number>
  private readonly _padding = MutableRef.make(0)
  private readonly _start = MutableRef.make<number | undefined>(undefined)
  private readonly _tight = MutableRef.make(true)
  readonly type: ListType

  constructor(type: ListType, markerOffset: number) {
    this.type = type
    this._markerOffset = MutableRef.make(markerOffset)
  }

  get bulletChar(): BulletChar | undefined {
    return MutableRef.get(this._bulletChar)
  }

  set bulletChar(value: BulletChar | undefined) {
    MutableRef.set(this._bulletChar, value)
  }

  get delimiter(): ListDelimiter | undefined {
    return MutableRef.get(this._delimiter)
  }

  set delimiter(value: ListDelimiter | undefined) {
    MutableRef.set(this._delimiter, value)
  }

  /** Columns of indentation before the marker. */
  get markerOffset(): number {
    return MutableRef.get(this._markerOffset)
  }

  set markerOffset(value: number) {
    MutableRef.set(this._markerOffset, value)
  }

  /** Marker width plus the spaces that follow it. */
  get padding(): number {
    return MutableRef.get(this._padding)
  }

  set padding(value: number) {
    MutableRef.set(this._padding, value)
  }

  get start(): number | undefined {
    return MutableRef.get(this._start)
  }

  set start(value: number | undefined) {
    MutableRef.set(this._start, value)
  }

  /** Upstream's `tight`, written by the list's finalize. */
  get tight(): boolean {
    return MutableRef.get(this._tight)
  }

  set tight(value: boolean) {
    MutableRef.set(this._tight, value)
  }
}

/**
 * A GFM table's parsed shape, carried on the table block.
 *
 * **Details**
 *
 * Mutable engine state (D-42): the row construct counts rows and the cells
 * among them that came from real source as the table grows.
 *
 * **Example** (Open a two-column table record)
 *
 * ```ts
 * import { TableData } from "./blockTypes.ts"
 *
 * const data = new TableData(["left", null], 2)
 * void [data.columns, data.rows, data.nonemptyCells]
 * ```
 *
 * @category models
 */
export class TableData {
  /** One entry per column, `null` where the delimiter row declared none (mdast's wire shape). */
  readonly align: ReadonlyArray<TableAlign | null>
  /** The header's column count; every row is truncated or padded to it. */
  readonly columns: number
  private readonly _nonemptyCells = MutableRef.make(0)
  private readonly _rows = MutableRef.make(0)

  constructor(align: ReadonlyArray<TableAlign | null>, columns: number) {
    this.align = align
    this.columns = columns
  }

  /** Cells added so far that came from real source. */
  get nonemptyCells(): number {
    return MutableRef.get(this._nonemptyCells)
  }

  set nonemptyCells(value: number) {
    MutableRef.set(this._nonemptyCells, value)
  }

  /** Rows added so far. */
  get rows(): number {
    return MutableRef.get(this._rows)
  }

  set rows(value: number) {
    MutableRef.set(this._rows, value)
  }
}

/**
 * Construct-specific state carried on a {@link BlockNode} during the pass —
 * upstream's `_level`, `_isFenced`, `_listData` and friends, gathered into one
 * bag.
 *
 * **Details**
 *
 * Mutable engine state (D-42). Every field starts unset (`undefined`) until a
 * block construct writes it.
 *
 * **Example** (Record a heading's depth)
 *
 * ```ts
 * import { BlockData } from "./blockTypes.ts"
 *
 * const data = new BlockData()
 * data.level = 2
 * void [data.level, data.lang]
 * ```
 *
 * @category models
 */
export class BlockData {
  private readonly _checked = MutableRef.make<boolean | undefined>(undefined)
  private readonly _definition = MutableRef.make<DefinitionData | undefined>(undefined)
  private readonly _fenceChar = MutableRef.make<FenceChar | undefined>(undefined)
  private readonly _fenceClosed = MutableRef.make<boolean | undefined>(undefined)
  private readonly _fenceLength = MutableRef.make<number | undefined>(undefined)
  private readonly _fenceOffset = MutableRef.make<number | undefined>(undefined)
  private readonly _footnote = MutableRef.make<FootnoteData | undefined>(undefined)
  private readonly _headingStyle = MutableRef.make<HeadingStyle | undefined>(undefined)
  private readonly _htmlBlockType = MutableRef.make<number | undefined>(undefined)
  private readonly _isFenced = MutableRef.make<boolean | undefined>(undefined)
  private readonly _lang = MutableRef.make<string | undefined>(undefined)
  private readonly _level = MutableRef.make<HeadingDepth | undefined>(undefined)
  private readonly _listData = MutableRef.make<ListData | undefined>(undefined)
  private readonly _markerChar = MutableRef.make<ThematicBreakChar | undefined>(undefined)
  private readonly _meta = MutableRef.make<string | undefined>(undefined)
  private readonly _spread = MutableRef.make<boolean | undefined>(undefined)
  private readonly _tableData = MutableRef.make<TableData | undefined>(undefined)
  private readonly _tableVisited = MutableRef.make<boolean | undefined>(undefined)

  /**
   * A GFM task-list item's checkbox state, set by the task-list block start
   * and absent on every item that carried no marker (and under every dialect
   * that has no such start).
   */
  get checked(): boolean | undefined {
    return MutableRef.get(this._checked)
  }

  set checked(value: boolean | undefined) {
    MutableRef.set(this._checked, value)
  }

  /** A split-out link reference definition (see {@link BlockType}). */
  get definition(): DefinitionData | undefined {
    return MutableRef.get(this._definition)
  }

  set definition(value: DefinitionData | undefined) {
    MutableRef.set(this._definition, value)
  }

  get fenceChar(): FenceChar | undefined {
    return MutableRef.get(this._fenceChar)
  }

  set fenceChar(value: FenceChar | undefined) {
    MutableRef.set(this._fenceChar, value)
  }

  /** Fenced code: set when a closing fence ended the block; absent on an unterminated one. */
  get fenceClosed(): boolean | undefined {
    return MutableRef.get(this._fenceClosed)
  }

  set fenceClosed(value: boolean | undefined) {
    MutableRef.set(this._fenceClosed, value)
  }

  get fenceLength(): number | undefined {
    return MutableRef.get(this._fenceLength)
  }

  set fenceLength(value: number | undefined) {
    MutableRef.set(this._fenceLength, value)
  }

  get fenceOffset(): number | undefined {
    return MutableRef.get(this._fenceOffset)
  }

  set fenceOffset(value: number | undefined) {
    MutableRef.set(this._fenceOffset, value)
  }

  /** A GFM footnote definition's label, set by the footnote block start. */
  get footnote(): FootnoteData | undefined {
    return MutableRef.get(this._footnote)
  }

  set footnote(value: FootnoteData | undefined) {
    MutableRef.set(this._footnote, value)
  }

  /** Which spelling produced a heading. */
  get headingStyle(): HeadingStyle | undefined {
    return MutableRef.get(this._headingStyle)
  }

  set headingStyle(value: HeadingStyle | undefined) {
    MutableRef.set(this._headingStyle, value)
  }

  /** HTML block kind, 1 through 7. */
  get htmlBlockType(): number | undefined {
    return MutableRef.get(this._htmlBlockType)
  }

  set htmlBlockType(value: number | undefined) {
    MutableRef.set(this._htmlBlockType, value)
  }

  /** Fenced code: set by the fenced-code start, absent for indented code. */
  get isFenced(): boolean | undefined {
    return MutableRef.get(this._isFenced)
  }

  set isFenced(value: boolean | undefined) {
    MutableRef.set(this._isFenced, value)
  }

  /** Fenced code info string, split at finalize. */
  get lang(): string | undefined {
    return MutableRef.get(this._lang)
  }

  set lang(value: string | undefined) {
    MutableRef.set(this._lang, value)
  }

  /** Heading depth, set by the ATX and setext starts. */
  get level(): HeadingDepth | undefined {
    return MutableRef.get(this._level)
  }

  set level(value: HeadingDepth | undefined) {
    MutableRef.set(this._level, value)
  }

  /** List and list-item bookkeeping. */
  get listData(): ListData | undefined {
    return MutableRef.get(this._listData)
  }

  set listData(value: ListData | undefined) {
    MutableRef.set(this._listData, value)
  }

  /** Which character drew a thematic break. */
  get markerChar(): ThematicBreakChar | undefined {
    return MutableRef.get(this._markerChar)
  }

  set markerChar(value: ThematicBreakChar | undefined) {
    MutableRef.set(this._markerChar, value)
  }

  get meta(): string | undefined {
    return MutableRef.get(this._meta)
  }

  set meta(value: string | undefined) {
    MutableRef.set(this._meta, value)
  }

  /** mdast's `spread`, computed for a list and each of its items at finalize. */
  get spread(): boolean | undefined {
    return MutableRef.get(this._spread)
  }

  set spread(value: boolean | undefined) {
    MutableRef.set(this._spread, value)
  }

  /** GFM table bookkeeping, set by the table block starts. */
  get tableData(): TableData | undefined {
    return MutableRef.get(this._tableData)
  }

  set tableData(value: TableData | undefined) {
    MutableRef.set(this._tableData, value)
  }

  /**
   * Set on a paragraph whose delimiter row failed to match its header —
   * cmark-gfm's `CMARK_NODE__TABLE_VISITED`, which stops a paragraph being
   * rescanned for a table once for every line it goes on to absorb.
   */
  get tableVisited(): boolean | undefined {
    return MutableRef.get(this._tableVisited)
  }

  set tableVisited(value: boolean | undefined) {
    MutableRef.set(this._tableVisited, value)
  }
}

/**
 * A block under construction. Mutable by design — the block pass appends
 * lines and children to it across the line loop — and engine-private.
 *
 * **Details**
 *
 * Mutable engine state (D-42). A new block is open, has no parent or
 * children, and starts with empty content, segments and construct data. Its
 * end position initially equals its start position.
 *
 * **Example** (Open a paragraph block)
 *
 * ```ts
 * import { BlockNode } from "./blockTypes.ts"
 *
 * const block = new BlockNode("paragraph", 12, 3, 1)
 * void [block.open, block.endOffset, block.depth]
 * ```
 *
 * @category models
 */
export class BlockNode {
  private readonly _children = MutableRef.make(A.empty<BlockNode>())
  readonly data: BlockData
  /**
   * Distance from the document, which is depth 0. Recorded at open time so
   * the nesting guard is a comparison rather than a walk up the parents.
   */
  readonly depth: number
  private readonly _endLine: MutableRef.MutableRef<number>
  private readonly _endOffset: MutableRef.MutableRef<number>
  private readonly _open = MutableRef.make(true)
  private readonly _parent = MutableRef.make<BlockNode | undefined>(undefined)
  private readonly _segments = MutableRef.make(A.empty<RawInlineSegment.Encoded>())
  private readonly _startLine: MutableRef.MutableRef<number>
  private readonly _startOffset: MutableRef.MutableRef<number>
  private readonly _stringContent = MutableRef.make("")
  readonly type: BlockType

  constructor(type: BlockType, startOffset: number, startLine: number, depth: number) {
    this.type = type
    this.depth = depth
    this._startOffset = MutableRef.make(startOffset)
    this._endOffset = MutableRef.make(startOffset)
    this._startLine = MutableRef.make(startLine)
    this._endLine = MutableRef.make(startLine)
    this.data = new BlockData()
  }

  get children(): Array<BlockNode> {
    return MutableRef.get(this._children)
  }

  get endLine(): number {
    return MutableRef.get(this._endLine)
  }

  set endLine(value: number) {
    MutableRef.set(this._endLine, value)
  }

  get endOffset(): number {
    return MutableRef.get(this._endOffset)
  }

  set endOffset(value: number) {
    MutableRef.set(this._endOffset, value)
  }

  /** False once the block has been finalized. */
  get open(): boolean {
    return MutableRef.get(this._open)
  }

  set open(value: boolean) {
    MutableRef.set(this._open, value)
  }

  get parent(): BlockNode | undefined {
    return MutableRef.get(this._parent)
  }

  set parent(value: BlockNode | undefined) {
    MutableRef.set(this._parent, value)
  }

  /** Source provenance of `stringContent` (see {@link RawInlineSegment}). */
  get segments(): Array<RawInlineSegment.Encoded> {
    return MutableRef.get(this._segments)
  }

  get startLine(): number {
    return MutableRef.get(this._startLine)
  }

  set startLine(value: number) {
    MutableRef.set(this._startLine, value)
  }

  get startOffset(): number {
    return MutableRef.get(this._startOffset)
  }

  set startOffset(value: number) {
    MutableRef.set(this._startOffset, value)
  }

  /** Accumulated line content, for constructs whose `acceptsLines` is true. */
  get stringContent(): string {
    return MutableRef.get(this._stringContent)
  }

  set stringContent(value: string) {
    MutableRef.set(this._stringContent, value)
  }
}

/**
 * The numeric verdicts returned by a block continue scanner.
 *
 * @see {@link BlockContinueResult.Encoded} for the numeric continuation codes 0, 1 and 2
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const BlockContinueResult = LiteralKit([0, 1, 2]).pipe(
  $I.annotate("BlockContinueResult", { description: "The numeric verdicts returned by a block continue scanner." })
)

export type BlockContinueResult = typeof BlockContinueResult.Type

export declare namespace BlockContinueResult {
  /**
   * The encoded form accepted by `BlockContinueResult`.
   *
   * @see {@link BlockContinueResult} for the schema that checks the numeric continuation codes 0, 1 and 2
   * @category models
   */
  export type Encoded = 0 | 1 | 2
}

/**
 * The numeric verdicts returned by a block start scanner.
 *
 * @see {@link BlockStartResult.Encoded} for the numeric block start codes 0, 1 and 2
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const BlockStartResult = LiteralKit([0, 1, 2]).pipe(
  $I.annotate("BlockStartResult", { description: "The numeric verdicts returned by a block start scanner." })
)

export type BlockStartResult = typeof BlockStartResult.Type

export declare namespace BlockStartResult {
  /**
   * The encoded form accepted by `BlockStartResult`.
   *
   * @see {@link BlockStartResult} for the schema that checks the numeric block start codes 0, 1 and 2
   * @category models
   */
  export type Encoded = 0 | 1 | 2
}

/**
 * The parser surface a construct may drive: upstream's scanner state and the
 * handful of parser methods its `blockStarts` functions call.
 *
 * **Details**
 *
 * Mutable engine state (D-42): an abstract class the block parser extends,
 * so constructs program against it and never import the parser (which would
 * close an import cycle).
 *
 * @category models
 */
export interface BlockScanner {
  /** Open a block of `type` as a child of the tip, starting at `offsetInLine`. */
  readonly addChild: {
    /**
     * Data-first: pass the child block type and in-line start offset together.
     *
     * **Example** (Open a paragraph child at offset zero)
     *
     * ```ts
     * import type { BlockScanner } from "./blockTypes.ts"
     *
     * const open = (scanner: BlockScanner) => scanner.addChild("paragraph", 0)
     * void open
     * ```
     */
    (type: BlockType, offsetInLine: number): BlockNode
    /**
     * Data-last: fix the in-line start offset first for use in a pipe.
     *
     * **Example** (Pipe a block type into `addChild`)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import type { BlockScanner } from "./blockTypes.ts"
     *
     * const open = (scanner: BlockScanner) => pipe("paragraph" as const, scanner.addChild(0))
     * void open
     * ```
     */
    (offsetInLine: number): (type: BlockType) => BlockNode
  }
  /** Append the rest of the current line to the tip's content. */
  addLine(): void
  /** Jump the scan position to `nextNonspace`. */
  advanceNextNonspace(): void
  /** Advance `count` characters, or `count` columns when `columns` is true. */
  readonly advanceOffset: {
    /**
     * Data-first: advance by `count` characters or columns directly.
     *
     * **Example** (Advance two characters)
     *
     * ```ts
     * import type { BlockScanner } from "./blockTypes.ts"
     *
     * const step = (scanner: BlockScanner) => scanner.advanceOffset(2, false)
     * void step
     * ```
     */
    (count: number, columns?: boolean): void
    /**
     * Data-last: fix the column mode first for use in a pipe.
     *
     * **Example** (Pipe a column advance count)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import type { BlockScanner } from "./blockTypes.ts"
     *
     * const step = (scanner: BlockScanner) => pipe(2, scanner.advanceOffset(true))
     * void step
     * ```
     */
    (columns?: boolean): (count: number) => void
  }
  /** Whether every open block matched this line. */
  readonly allClosed: boolean
  /** Whether the rest of the line is blank. */
  readonly blank: boolean
  /** Finalize every open block that failed to match this line. */
  closeUnmatchedBlocks(): void
  /** Tab-expanded column of the scan position. */
  readonly column: number
  /** The current line, terminator stripped. */
  readonly currentLine: string
  /** Close `block`, ending it at the end of `lineNumber`. */
  readonly finalizeBlock: {
    /**
     * Data-first: pass the block and closing line number together.
     *
     * **Example** (Finalize an open block on line one)
     *
     * ```ts
     * import type { BlockNode, BlockScanner } from "./blockTypes.ts"
     *
     * const close = (scanner: BlockScanner, block: BlockNode) => scanner.finalizeBlock(block, 1)
     * void close
     * ```
     */
    (block: BlockNode, lineNumber: number): void
    /**
     * Data-last: fix the closing line number first for use in a pipe.
     *
     * **Example** (Pipe a block into `finalizeBlock`)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import type { BlockNode, BlockScanner } from "./blockTypes.ts"
     *
     * const close = (scanner: BlockScanner, block: BlockNode) => pipe(block, scanner.finalizeBlock(1))
     * void close
     * ```
     */
    (lineNumber: number): (block: BlockNode) => void
  }
  /**
   * Recompute `nextNonspace`, `nextNonspaceColumn`, `indent`, `indented` and
   * `blank` from the scan position.
   *
   * **Details**
   *
   * Upstream's `S_find_first_nonspace`, which the line loop runs before each
   * pass over the block starts and `add_text_to_container` runs again before
   * it decides what to do with the rest of the line. A construct that
   * consumes characters and then STOPS the start scan has to re-establish it
   * itself, because the loop it exited will not.
   */
  findNextNonspace(): void
  /** Columns of indentation between the scan position and `nextNonspace`. */
  readonly indent: number
  /** Whether `indent` reaches the code-indent threshold. */
  readonly indented: boolean
  /**
   * Open a closed block of `type` as `block`'s immediately preceding sibling,
   * without disturbing the tip.
   *
   * **Details**
   *
   * cmark-gfm's `cmark_node_insert_before` in the table header reclaim: when
   * a paragraph becomes a table, the lines above the header row have to go
   * back into the tree as the paragraph they were.
   */
  readonly insertBefore: {
    /**
     * Data-first: pass the anchor block and sibling block type together.
     *
     * **Example** (Insert a preceding paragraph sibling)
     *
     * ```ts
     * import type { BlockNode, BlockScanner } from "./blockTypes.ts"
     *
     * const insert = (scanner: BlockScanner, block: BlockNode) => scanner.insertBefore(block, "paragraph")
     * void insert
     * ```
     */
    (block: BlockNode, type: BlockType): BlockNode
    /**
     * Data-last: fix the sibling block type first for use in a pipe.
     *
     * **Example** (Pipe an anchor block into `insertBefore`)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import type { BlockNode, BlockScanner } from "./blockTypes.ts"
     *
     * const insert = (scanner: BlockScanner, block: BlockNode) => pipe(block, scanner.insertBefore("paragraph"))
     * void insert
     * ```
     */
    (type: BlockType): (block: BlockNode) => BlockNode
  }
  /** 1-based number of the current line. */
  readonly lineNumber: number
  /** Absolute source offset of `currentLine[0]`. */
  readonly lineStart: number
  /** Character index of the next non-whitespace character. */
  readonly nextNonspace: number
  /** Tab-expanded column of that character. */
  readonly nextNonspaceColumn: number
  /** Character index into `currentLine` of the scan position. */
  readonly offset: number
  /**
   * Swap `block` for a fresh block of `type` carrying its position, content
   * and segments, and make it the tip. Upstream's
   * `insertAfter` + `unlink` pair in the setext-heading start.
   */
  readonly replaceBlock: {
    /**
     * Data-first: pass the block and replacement type together.
     *
     * **Example** (Promote a paragraph block to a heading)
     *
     * ```ts
     * import type { BlockNode, BlockScanner } from "./blockTypes.ts"
     *
     * const swap = (scanner: BlockScanner, block: BlockNode) => scanner.replaceBlock(block, "heading")
     * void swap
     * ```
     */
    (block: BlockNode, type: BlockType): BlockNode
    /**
     * Data-last: fix the replacement block type first for use in a pipe.
     *
     * **Example** (Pipe a block into `replaceBlock`)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import type { BlockNode, BlockScanner } from "./blockTypes.ts"
     *
     * const swap = (scanner: BlockScanner, block: BlockNode) => pipe(block, scanner.replaceBlock("heading"))
     * void swap
     * ```
     */
    (type: BlockType): (block: BlockNode) => BlockNode
  }
  /**
   * Override the length the next `finalize` treats the current line as
   * having — upstream's `parser.lastLineLength` write in the closing-fence
   * path, where the block ends mid-line rather than at its end.
   */
  setLastLineLength(length: number): void
  /**
   * Rewind the scan position, upstream's direct `parser.offset`/
   * `parser.column` assignment in `parseListMarker`. Deliberately does NOT
   * clear the partially-consumed-tab flag: upstream's assignment does not
   * either, and the caller re-establishes it on the next `advanceOffset`.
   */
  readonly setScanPosition: {
    /**
     * Data-first: pass the offset and column together.
     *
     * **Example** (Reset the scan cursor to column zero)
     *
     * ```ts
     * import type { BlockScanner } from "./blockTypes.ts"
     *
     * const rewind = (scanner: BlockScanner) => scanner.setScanPosition(0, 0)
     * void rewind
     * ```
     */
    (offset: number, column: number): void
    /**
     * Data-last: fix the column first for use in a pipe.
     *
     * **Example** (Pipe an offset into `setScanPosition`)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import type { BlockScanner } from "./blockTypes.ts"
     *
     * const rewind = (scanner: BlockScanner) => pipe(0, scanner.setScanPosition(0))
     * void rewind
     * ```
     */
    (column: number): (offset: number) => void
  }
  /** The deepest open block. */
  readonly tip: BlockNode
}

/**
 * What a construct materializes into: flow content, a list item, a table row
 * or cell, or the root.
 *
 * @category models
 */
export type MaterializedBlock = Root | FlowContent | ListItem | TableRow | TableCell

/**
 *  Services a construct needs to turn its {@link BlockNode} into a real node.
 *
 * @category models
 */
export interface MaterializeContext {
  /** Trim and prepare a leaf's accumulated content for the inline pass. */
  inlineSlice(block: BlockNode): PreparedInline
  /** Build a {@link Position} from an absolute source range. */
  readonly position: {
    /**
     * Data-first: pass the start and end source offsets together.
     *
     * **Example** (Build a source position directly)
     *
     * ```ts
     * import type { MaterializeContext } from "./blockTypes.ts"
     *
     * const span = (context: MaterializeContext) => context.position(0, 4)
     * void span
     * ```
     */
    (startOffset: number, endOffset: number): Position
    /**
     * Data-last: fix the end offset first for use in a pipe.
     *
     * **Example** (Pipe a start offset into `position`)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import type { MaterializeContext } from "./blockTypes.ts"
     *
     * const span = (context: MaterializeContext) => pipe(0, context.position(4))
     * void span
     * ```
     */
    (endOffset: number): (startOffset: number) => Position
  }
  /** Record a leaf's raw inline text against the node that will own it. */
  readonly registerInline: {
    /**
     * Data-first: pass the inline host node and prepared inline slice together.
     *
     * **Example** (Register prepared inline text against a host node)
     *
     * ```ts
     * import type { InlineHost, MaterializeContext, PreparedInline } from "./blockTypes.ts"
     *
     * const register = (context: MaterializeContext, parent: InlineHost, prepared: PreparedInline) =>
     *   context.registerInline(parent, prepared)
     * void register
     * ```
     */
    (parent: InlineHost, prepared: PreparedInline): void
    /**
     * Data-last: fix the prepared inline slice first for use in a pipe.
     *
     * **Example** (Pipe an inline host into `registerInline`)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import type { InlineHost, MaterializeContext, PreparedInline } from "./blockTypes.ts"
     *
     * const register = (context: MaterializeContext, parent: InlineHost, prepared: PreparedInline) =>
     *   pipe(parent, context.registerInline(prepared))
     * void register
     * ```
     */
    (prepared: PreparedInline): (parent: InlineHost) => void
  }
}

/**
 * The behaviour of one block construct: upstream's entry in the `blocks`
 * table, plus the `materialize` step this port adds (upstream renders its own
 * node type, so it has no equivalent).
 *
 * @category models
 */
export interface BlockBehaviour {
  /** Whether a block of `child` may be opened inside this one. */
  canContain(child: BlockType): boolean
  /** Whether this block continues on the scanner's current line. */
  readonly continue: {
    /**
     * Data-first: pass the scanner and open block together.
     *
     * **Example** (Check whether a construct continues on the current line)
     *
     * ```ts
     * import type { BlockBehaviour, BlockNode, BlockScanner } from "./blockTypes.ts"
     *
     * const check = (behaviour: BlockBehaviour, scanner: BlockScanner, block: BlockNode) =>
     *   behaviour.continue(scanner, block)
     * void check
     * ```
     */
    (scanner: BlockScanner, block: BlockNode): BlockContinueResult
    /**
     * Data-last: fix the open block first for use in a pipe.
     *
     * **Example** (Pipe a scanner into `continue`)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import type { BlockBehaviour, BlockNode, BlockScanner } from "./blockTypes.ts"
     *
     * const check = (behaviour: BlockBehaviour, scanner: BlockScanner, block: BlockNode) =>
     *   pipe(scanner, behaviour.continue(block))
     * void check
     * ```
     */
    (block: BlockNode): (scanner: BlockScanner) => BlockContinueResult
  }
  /** Post-processing when the block closes. */
  readonly finalize?: {
    /**
     * Data-first: pass the scanner and closing block together.
     *
     * **Example** (Run construct finalization directly)
     *
     * ```ts
     * import type { BlockBehaviour, BlockNode, BlockScanner } from "./blockTypes.ts"
     *
     * const close = (behaviour: BlockBehaviour, scanner: BlockScanner, block: BlockNode) => {
     *   if (behaviour.finalize !== undefined) {
     *     behaviour.finalize(scanner, block)
     *   }
     * }
     * void close
     * ```
     */
    (scanner: BlockScanner, block: BlockNode): void
    /**
     * Data-last: fix the closing block first for use in a pipe.
     *
     * **Example** (Pipe a scanner into `finalize`)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import type { BlockBehaviour, BlockNode, BlockScanner } from "./blockTypes.ts"
     *
     * const close = (behaviour: BlockBehaviour, scanner: BlockScanner, block: BlockNode) => {
     *   if (behaviour.finalize !== undefined) {
     *     pipe(scanner, behaviour.finalize(block))
     *   }
     * }
     * void close
     * ```
     */
    (block: BlockNode): (scanner: BlockScanner) => void
  }
  /**
   * Build the immutable node. Returning `undefined` drops the block from the
   * tree (an emptied paragraph, for instance).
   */
  readonly materialize: {
    (
      block: BlockNode,
      children: ReadonlyArray<MaterializedBlock>,
      context: MaterializeContext
    ): MaterializedBlock | undefined
    (
      children: ReadonlyArray<MaterializedBlock>,
      context: MaterializeContext
    ): (block: BlockNode) => MaterializedBlock | undefined
  }
}

/**
 * Lift a leaf construct's build step into a {@link BlockBehaviour} `materialize`.
 *
 * **Details**
 *
 * A leaf never has materialized children, so the build step sees only the
 * block and the context; the children argument is accepted and ignored.
 *
 * **Example** (Materialize a leaf without reading its children)
 *
 * ```ts
 * import { leafMaterializer } from "./blockTypes.ts"
 *
 * const materialize = leafMaterializer(() => undefined)
 * void (typeof materialize)
 * ```
 *
 * @category combinators
 */
export const leafMaterializer = (
  build: (block: BlockNode, context: MaterializeContext) => MaterializedBlock | undefined
): BlockBehaviour["materialize"] =>
  dual(
    3,
    (
      block: BlockNode,
      _children: ReadonlyArray<MaterializedBlock>,
      context: MaterializeContext
    ): MaterializedBlock | undefined => build(block, context)
  )

/**
 * Lift an inline host's build step into a {@link BlockBehaviour} `materialize`.
 *
 * **Details**
 *
 * Prepares the block's inline text, builds the host node from it, and
 * registers the node as the owner of that text — the seam every inline host
 * (paragraph, heading, table cell) goes through. A build step that returns
 * `undefined` drops the block and registers nothing.
 *
 * **Example** (Materialize an inline host)
 *
 * ```ts
 * import { inlineHostMaterializer } from "./blockTypes.ts"
 *
 * const materialize = inlineHostMaterializer(() => undefined)
 * void (typeof materialize)
 * ```
 *
 * @category combinators
 */
export const inlineHostMaterializer = (
  build: (block: BlockNode, inline: PreparedInline, context: MaterializeContext) => InlineHost | undefined
): BlockBehaviour["materialize"] =>
  leafMaterializer((block, context) => {
    const inline = context.inlineSlice(block)
    const node = build(block, inline, context)
    if (node !== undefined) {
      context.registerInline(node, inline)
    }
    return node
  })

/**
 * Lift a container construct's build step into a {@link BlockBehaviour} `materialize`.
 *
 * **Example** (Count a container's materialized children)
 *
 * ```ts
 * import { containerMaterializer } from "./blockTypes.ts"
 *
 * const materialize = containerMaterializer((_block, children) => children[0])
 * void (typeof materialize)
 * ```
 *
 * @category combinators
 */
export const containerMaterializer = (
  build: (
    block: BlockNode,
    children: ReadonlyArray<MaterializedBlock>,
    context: MaterializeContext
  ) => MaterializedBlock | undefined
): BlockBehaviour["materialize"] => dual(3, build)

/**
 * The `continue` of a construct that never spans a second line (a heading, a
 * thematic break, a split-out definition): every line closes it.
 *
 * @category constructors
 */
export const neverContinues: {
  /**
   * Data-first: pass the scanner and block to return the close verdict `1`.
   *
   * **Example** (Close a single-line block directly)
   *
   * ```ts
   * import type { BlockNode, BlockScanner } from "./blockTypes.ts"
   * import { neverContinues } from "./blockTypes.ts"
   *
   * const check = (scanner: BlockScanner, block: BlockNode) => neverContinues(scanner, block)
   * void check
   * ```
   */
  (scanner: BlockScanner, block: BlockNode): BlockContinueResult
  /**
   * Data-last: fix the block first for use in a pipe.
   *
   * **Example** (Pipe a scanner into `neverContinues`)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import type { BlockNode, BlockScanner } from "./blockTypes.ts"
   * import { neverContinues } from "./blockTypes.ts"
   *
   * const check = (scanner: BlockScanner, block: BlockNode) => pipe(scanner, neverContinues(block))
   * void check
   * ```
   */
  (block: BlockNode): (scanner: BlockScanner) => BlockContinueResult
} = dual(2, (_scanner: BlockScanner, _block: BlockNode): BlockContinueResult => 1)

/**
 * The `continue` of a container that every line continues (the document and
 * a list, whose items do the matching): no line closes it.
 *
 * @category constructors
 */
export const alwaysContinues: {
  /**
   * Data-first: pass the scanner and block to return the continue verdict `0`.
   *
   * **Example** (Keep a container open directly)
   *
   * ```ts
   * import type { BlockNode, BlockScanner } from "./blockTypes.ts"
   * import { alwaysContinues } from "./blockTypes.ts"
   *
   * const check = (scanner: BlockScanner, block: BlockNode) => alwaysContinues(scanner, block)
   * void check
   * ```
   */
  (scanner: BlockScanner, block: BlockNode): BlockContinueResult
  /**
   * Data-last: fix the block first for use in a pipe.
   *
   * **Example** (Pipe a scanner into `alwaysContinues`)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import type { BlockNode, BlockScanner } from "./blockTypes.ts"
   * import { alwaysContinues } from "./blockTypes.ts"
   *
   * const check = (scanner: BlockScanner, block: BlockNode) => pipe(scanner, alwaysContinues(block))
   * void check
   * ```
   */
  (block: BlockNode): (scanner: BlockScanner) => BlockContinueResult
} = dual(2, (_scanner: BlockScanner, _block: BlockNode): BlockContinueResult => 0)

/**
 * The `canContain` of a construct that holds no child blocks.
 *
 * **Example** (Refuse every child)
 *
 * ```ts
 * import { containsNothing } from "./blockTypes.ts"
 *
 * void (containsNothing("paragraph"))
 * ```
 *
 * @category predicates
 */
export const containsNothing = (_child: BlockType): boolean => false

/**
 * The `canContain` of a flow container (the document, a blockquote, a list
 * item, a footnote definition): any block but a bare list item.
 *
 * **Example** (Admit flow content but not a bare item)
 *
 * ```ts
 * import { containsFlow } from "./blockTypes.ts"
 *
 * void [containsFlow("paragraph"), containsFlow("listItem")]
 * ```
 *
 * @category predicates
 */
export const containsFlow = (child: BlockType): boolean => !BlockType.is.listItem(child)

/**
 * One block construct: the block type it builds, whether it absorbs line
 * content (upstream's `acceptsLines`), and its {@link BlockBehaviour}.
 *
 * **Details**
 *
 * An engine table entry (D-42), built once per construct module.
 *
 * **Example** (Inspect a construct's line absorption)
 *
 * ```ts
 * import { paragraphConstruct } from "./blocks/paragraph.ts"
 *
 * void [paragraphConstruct.type, paragraphConstruct.acceptsLines]
 * ```
 *
 * @category models
 */
export class BlockConstruct {
  /** Whether the construct absorbs line content (upstream's `acceptsLines`). */
  readonly acceptsLines: boolean
  readonly canContain: (child: BlockType) => boolean
  readonly continue: BlockBehaviour["continue"]
  readonly finalize: BlockBehaviour["finalize"]
  readonly materialize: BlockBehaviour["materialize"]
  readonly type: BlockType

  constructor(type: BlockType, acceptsLines: boolean, behaviour: BlockBehaviour) {
    this.type = type
    this.acceptsLines = acceptsLines
    this.canContain = behaviour.canContain
    this.continue = behaviour.continue
    this.finalize = behaviour.finalize
    this.materialize = behaviour.materialize
  }
}

/**
 *  Narrow materialized children to the flow content most constructs contain.
 *
 * **Details**
 *
 * Nonmatching nodes are omitted. Matching nodes keep their input order and
 * object identity; the input collection is unchanged.
 *
 * **Example** (Select paragraph content from mixed children)
 *
 * ```ts
 * import { flowChildren } from "./blockTypes.ts";
 * import { ListItem, Paragraph } from "@beep/markdown/MarkdownNode";
 *
 * const paragraph = Paragraph.make({ children: [] });
 * const item = ListItem.make({ children: [] });
 * const children = flowChildren([item, paragraph]);
 *
 * void [children.length, children[0]?.type]
 * ```
 *
 * @category getters
 */
export const flowChildren = (children: ReadonlyArray<MaterializedBlock>): ReadonlyArray<FlowContent> =>
  A.filter(
    children,
    (child): child is FlowContent =>
      !MarkdownNodeKind.is.root(child.type) &&
      !MarkdownNodeKind.is.listItem(child.type) &&
      !MarkdownNodeKind.is.tableRow(child.type) &&
      !MarkdownNodeKind.is.tableCell(child.type)
  )

/**
 *  Narrow materialized children to the list items a list contains.
 *
 * **Details**
 *
 * Nonmatching nodes are omitted. Matching nodes keep their input order and
 * object identity; the input collection is unchanged.
 *
 * **Example** (Select list items from mixed children)
 *
 * ```ts
 * import { listItemChildren } from "./blockTypes.ts";
 * import { ListItem, Paragraph } from "@beep/markdown/MarkdownNode";
 *
 * const paragraph = Paragraph.make({ children: [] });
 * const item = ListItem.make({ children: [] });
 * const children = listItemChildren([paragraph, item]);
 *
 * void [children.length, children[0]?.type]
 * ```
 *
 * @category getters
 */
export const listItemChildren = (children: ReadonlyArray<MaterializedBlock>): ReadonlyArray<ListItem> =>
  A.filter(children, (child): child is ListItem => MarkdownNodeKind.is.listItem(child.type))

/**
 *  Narrow materialized children to the rows a table contains.
 *
 * **Details**
 *
 * Nonmatching nodes are omitted. Matching nodes keep their input order and
 * object identity; the input collection is unchanged.
 *
 * **Example** (Select table rows from mixed children)
 *
 * ```ts
 * import { tableRowChildren } from "./blockTypes.ts";
 * import { TableCell, TableRow } from "@beep/markdown/MarkdownNode";
 *
 * const cell = TableCell.make({ children: [] });
 * const row = TableRow.make({ children: [cell] });
 * const children = tableRowChildren([cell, row]);
 *
 * void [children.length, children[0]?.type]
 * ```
 *
 * @category getters
 */
export const tableRowChildren = (children: ReadonlyArray<MaterializedBlock>): ReadonlyArray<TableRow> =>
  A.filter(children, (child): child is TableRow => MarkdownNodeKind.is.tableRow(child.type))

/**
 *  Narrow materialized children to the cells a table row contains.
 *
 * **Details**
 *
 * Nonmatching nodes are omitted. Matching nodes keep their input order and
 * object identity; the input collection is unchanged.
 *
 * **Example** (Select table cells from mixed children)
 *
 * ```ts
 * import { tableCellChildren } from "./blockTypes.ts";
 * import { TableCell, TableRow } from "@beep/markdown/MarkdownNode";
 *
 * const cell = TableCell.make({ children: [] });
 * const row = TableRow.make({ children: [cell] });
 * const children = tableCellChildren([row, cell]);
 *
 * void [children.length, children[0]?.type]
 * ```
 *
 * @category getters
 */
export const tableCellChildren = (children: ReadonlyArray<MaterializedBlock>): ReadonlyArray<TableCell> =>
  A.filter(children, (child): child is TableCell => MarkdownNodeKind.is.tableCell(child.type))

/**
 * A block start's trigger: try to open a block at the scanner's position.
 *
 * @category models
 */
export interface BlockStartTrigger {
  (scanner: BlockScanner, container: BlockNode): BlockStartResult
  (container: BlockNode): (scanner: BlockScanner) => BlockStartResult
}

/**
 * One entry of a dialect's ordered block-start table.
 *
 * **Example** (Inspect a block start's diagnostic name)
 *
 * ```ts
 * import { atxHeadingStart } from "./blocks/atxHeading.ts"
 *
 * void (atxHeadingStart.name)
 * ```
 *
 * @category models
 */
export class BlockStart {
  /** Diagnostic name; the table's order is what the algorithm depends on. */
  readonly name: string
  readonly trigger: BlockStartTrigger

  constructor(name: string, trigger: BlockStartTrigger) {
    this.name = name
    this.trigger = trigger
  }
}

/**
 * The line loop's fast-path escape hatch (see {@link BlockDialect}): whether a
 * dialect construct may start at the scanner's `nextNonspace` even though the
 * CommonMark pre-filter says no block can.
 *
 * @category models
 */
export interface MayStartBlock {
  (scanner: BlockScanner, container: BlockNode): boolean
  (container: BlockNode): (scanner: BlockScanner) => boolean
}

class MissingBlockConstructError extends S.TaggedError<MissingBlockConstructError, { readonly brand: unique symbol }>(
  $I.id("MissingBlockConstructError")
)(
  "MissingBlockConstructError",
  {
    message: S.String.pipe(
      S.annotateKey({
        description: "Names the block type the dialect has no construct for."
      })
    )
  },
  {
    description: "A block of a type the dialect registers no construct for was reached."
  }
) {}

/**
 * A dialect: a construct table plus an ordered block-start table, nothing more.
 *
 * **Details**
 *
 * The construct table is keyed by block type with direct property lookup:
 * the line loop consults it for every open container on every line, so it
 * allocates nothing per lookup.
 *
 * `mayStartBlock` is an escape hatch from the line loop's fast path.
 * commonmark.js skips the whole block-start table when the line cannot begin
 * any CommonMark construct (`reMaybeSpecial`). cmark-gfm has no such filter,
 * so a dialect whose constructs start on other characters — a GFM table row
 * starts on anything at all — says so here, and the loop tries its starts
 * anyway. Absent means the CommonMark filter is the whole truth.
 *
 * **Example** (Look up a dialect's paragraph construct)
 *
 * ```ts
 * import { blockDialect } from "./blockRegistry.ts"
 *
 * void (blockDialect("commonmark").construct("paragraph").acceptsLines)
 * ```
 *
 * @category models
 */
export class BlockDialect {
  readonly constructs: ReadonlyArray<BlockConstruct>
  readonly mayStartBlock: MayStartBlock | undefined
  readonly starts: ReadonlyArray<BlockStart>
  private readonly table: Partial<Record<BlockType, BlockConstruct>>

  constructor(
    constructs: ReadonlyArray<BlockConstruct>,
    starts: ReadonlyArray<BlockStart>,
    mayStartBlock?: MayStartBlock
  ) {
    const table = R.fromIterableBy(constructs, (construct) => construct.type)
    this.constructs = constructs
    this.starts = starts
    this.mayStartBlock = mayStartBlock
    this.table = table
  }

  /**
   * The construct registered for `type`.
   *
   * **Gotchas**
   *
   * A type the dialect does not register is a wiring defect, so the lookup
   * throws rather than returning an `Option` the line loop would allocate on
   * every call.
   *
   * **Example** (Look up the document construct)
   *
   * ```ts
   * import { blockDialect } from "./blockRegistry.ts"
   *
   * void (blockDialect("gfm").construct("document").type)
   * ```
   *
   * @category getters
   */
  construct(type: BlockType): BlockConstruct {
    const construct = this.table[type]
    if (construct === undefined) {
      return defect(
        MissingBlockConstructError.make({
          message: `block parser: no construct registered for block type ${type}`
        })
      )
    }
    return construct
  }
}

/**
 *  Open a fresh {@link BlockNode}.
 *
 * **Details**
 *
 * The new block is open, has no parent or children, and starts with empty
 * content, segments and construct data. Its end position initially equals
 * its start position. Depth defaults to zero; the curried form accepts the
 * source position before the block type.
 *
 * @category constructors
 */
export const makeBlockNode: {
  /**
   * Data-first: pass the block type, start offset, start line and depth together.
   *
   * **Example** (Open a paragraph at its source position)
   *
   * ```ts
   * import { makeBlockNode } from "./blockTypes.ts"
   *
   * const block = makeBlockNode("paragraph", 12, 3, 1)
   * void [block.type, block.open, block.startOffset, block.depth]
   * ```
   */
  (type: BlockType, startOffset: number, startLine: number, depth?: number): BlockNode
  /**
   * Data-last: fix the start offset, start line and depth first for use in a pipe.
   *
   * **Example** (Pipe a block type into `makeBlockNode`)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { makeBlockNode } from "./blockTypes.ts"
   *
   * const block = pipe("paragraph" as const, makeBlockNode(12, 3, 1))
   * void [block.type, block.depth]
   * ```
   */
  (startOffset: number, startLine: number, depth?: number): (type: BlockType) => BlockNode
} = dual(
  (args) => P.isString(args[0]),
  (type: BlockType, startOffset: number, startLine: number, depth = 0): BlockNode =>
    new BlockNode(type, startOffset, startLine, depth)
)
