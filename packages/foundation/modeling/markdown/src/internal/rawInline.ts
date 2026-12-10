/**
 * The leaf-block content seam between the block pass and the inline pass.
 *
 * **Details**
 *
 * commonmark.js hands `block._string_content.trim()` straight to its inline
 * parser and lets inline nodes inherit the leaf's sourcepos. This port trims
 * with the source provenance attached (`segments.ts`), so the inline pass can
 * give every node it builds an absolute position in the original document.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import type * as HashMap from "effect/HashMap"
import type * as HashSet from "effect/HashSet"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { Definition, PhrasingContent, Position } from "../MarkdownNode.ts"
import type { BlockNode, PreparedInline, RawInlineSegment } from "./blockTypes.ts"
import { BlockType } from "./blockTypes.ts"
import { parseInlines } from "./inlineParser.ts"
import type { InlineDialectName } from "./inlineRegistry.ts"
import { unitAt } from "./patterns.ts"
import { sliceWithSegments } from "./segments.ts"

/** Builds the `Position` for an absolute source range. */
type PositionOf = {
  (start: number, end: number): Position
  (end: number): (start: number) => Position
}

// Two trims because two upstreams: commonmark.js hands paragraph content to
// `String.prototype.trim()`, whose JS `\s` strips `\v`, `\f` and unicode
// spaces — the oracle suite pins that parity. cmark-gfm trims table cells
// with `cmark_strbuf_trim` over `cmark_isspace`, whose space class is exactly
// {space, tab, LF, CR} (`cmark_ctype`), so a `\v` or `\f` SURVIVES in
// cell content even though the row scanners treat both as spacechars
// (`ext_scanners.re`). The pathological "tables" case pins that survival.
const reWhitespace = /\s/
const reCmarkSpace = /[ \t\n\r]/

/**
 * Trim `text` the way commonmark.js does before inline parsing, carrying the
 * segment table along so the surviving characters keep their source offsets.
 *
 * **Details**
 *
 * Exported for the phrasing-level parse entry point (`phrasing.ts`), which
 * prepares content the same way a paragraph does.
 *
 * @category converting
 */
export const trimWithSegments: {
  /**
   * Data-first: pass the text, segments and whitespace pattern together.
   *
   * **Example** (Trim content while retaining its source range)
   *
   * ```ts
   * import { trimWithSegments } from "./rawInline.ts"
   *
   * const trimmed = trimWithSegments("  hi  ", [{ textOffset: 0, sourceOffset: 10, length: 6 }], /\s/)
   * void trimmed
   * ```
   */
  (
    text: string,
    segments: ReadonlyArray<RawInlineSegment.Encoded>,
    whitespace: RegExp
  ): { readonly text: string; readonly segments: ReadonlyArray<RawInlineSegment.Encoded> }
  /**
   * Data-last: fix the segments and whitespace pattern first for use in a pipe.
   *
   * **Example** (Pipe text through provenance-preserving trimming)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { trimWithSegments } from "./rawInline.ts"
   *
   * const trimmed = pipe("  hi  ", trimWithSegments([{ textOffset: 0, sourceOffset: 10, length: 6 }], /\s/))
   * void trimmed
   * ```
   */
  (
    segments: ReadonlyArray<RawInlineSegment.Encoded>,
    whitespace: RegExp
  ): (text: string) => { readonly text: string; readonly segments: ReadonlyArray<RawInlineSegment.Encoded> }
} = dual(
  3,
  (
    text: string,
    segments: ReadonlyArray<RawInlineSegment.Encoded>,
    whitespace: RegExp
  ): { readonly text: string; readonly segments: ReadonlyArray<RawInlineSegment.Encoded> } => {
    let start = 0
    let end = text.length
    while (start < end && whitespace.test(unitAt(text, start))) {
      start += 1
    }
    while (end > start && whitespace.test(unitAt(text, end - 1))) {
      end -= 1
    }

    return start === 0 && end === text.length
      ? { text, segments }
      : { text: Str.slice(start, end)(text), segments: sliceWithSegments(segments, start, end) }
  }
)

/**
 * Prepare a leaf block's accumulated content and run the inline pass over it:
 * trim it, keep its source provenance, and parse it into phrasing content.
 *
 * @category converting
 */
export const prepareInline: {
  /**
   * Data-first: pass the leaf block, position builder, reference map, dialect and footnote labels together.
   *
   * **Example** (Prepare paragraph text with absolute inline positions)
   *
   * ```ts
   * import { dual } from "effect/Function"
   * import * as HashMap from "effect/HashMap"
   *
   * import type { Definition } from "@beep/markdown/MarkdownNode"
   * import { Point, Position } from "@beep/markdown/MarkdownNode"
   *
   * import { makeBlockNode } from "./blockTypes.ts"
   * import { prepareInline } from "./rawInline.ts"
   *
   * const block = makeBlockNode("paragraph", 0, 1, 1)
   * block.stringContent = "  hi  "
   * block.segments.push({ textOffset: 0, sourceOffset: 0, length: 6 })
   * block.endOffset = 6
   * block.open = false
   * const position: {
   *   (start: number, end: number): Position
   *   (end: number): (start: number) => Position
   * } = dual(
   *   2,
   *   (start: number, end: number): Position =>
   *     Position.make({
   *       start: Point.make({ line: 1, column: start + 1, offset: start }),
   *       end: Point.make({ line: 1, column: end + 1, offset: end })
   *     })
   * )
   * const prepared = prepareInline(block, position, HashMap.empty<string, Definition>(), "commonmark", undefined)
   * void [prepared.text, prepared.startOffset, prepared.endOffset]
   * ```
   */
  (
    block: BlockNode,
    position: PositionOf,
    refmap: HashMap.HashMap<string, Definition>,
    dialect?: InlineDialectName,
    footnoteLabels?: HashSet.HashSet<string>
  ): PreparedInline
  /**
   * Data-last: configure position, reference map, dialect and footnote labels first for use in a pipe.
   *
   * **Example** (Pipe a leaf block into inline preparation)
   *
   * ```ts
   * import { dual, pipe } from "effect/Function"
   * import * as HashMap from "effect/HashMap"
   *
   * import type { Definition } from "@beep/markdown/MarkdownNode"
   * import { Point, Position } from "@beep/markdown/MarkdownNode"
   *
   * import { makeBlockNode } from "./blockTypes.ts"
   * import { prepareInline } from "./rawInline.ts"
   *
   * const block = makeBlockNode("paragraph", 0, 1, 1)
   * block.stringContent = "  hi  "
   * block.segments.push({ textOffset: 0, sourceOffset: 0, length: 6 })
   * block.endOffset = 6
   * block.open = false
   * const position: {
   *   (start: number, end: number): Position
   *   (end: number): (start: number) => Position
   * } = dual(
   *   2,
   *   (start: number, end: number): Position =>
   *     Position.make({
   *       start: Point.make({ line: 1, column: start + 1, offset: start }),
   *       end: Point.make({ line: 1, column: end + 1, offset: end })
   *     })
   * )
   * const prepared = pipe(
   *   block,
   *   prepareInline(position, HashMap.empty<string, Definition>(), "commonmark", undefined)
   * )
   * void [prepared.text, prepared.startOffset]
   * ```
   */
  (
    position: PositionOf,
    refmap: HashMap.HashMap<string, Definition>,
    dialect?: InlineDialectName,
    footnoteLabels?: HashSet.HashSet<string>
  ): (block: BlockNode) => PreparedInline
} = dual(
  (args) => !P.isFunction(args[0]),
  (
    block: BlockNode,
    position: PositionOf,
    refmap: HashMap.HashMap<string, Definition>,
    dialect: InlineDialectName = "commonmark",
    footnoteLabels?: HashSet.HashSet<string>
  ): PreparedInline => {
    const { text, segments } = trimWithSegments(
      block.stringContent,
      block.segments,
      BlockType.is.tableCell(block.type) ? reCmarkSpace : reWhitespace
    )
    const first = segments[0]
    const last = segments[segments.length - 1]
    const startOffset = first === undefined ? block.startOffset : first.sourceOffset
    const endOffset = last === undefined ? startOffset : last.sourceOffset + last.length

    const children: ReadonlyArray<PhrasingContent> = Str.isEmpty(text)
      ? []
      : parseInlines({ text, startOffset, segments }, refmap, position, dialect, footnoteLabels)

    return { text, startOffset, endOffset, segments, children }
  }
)
