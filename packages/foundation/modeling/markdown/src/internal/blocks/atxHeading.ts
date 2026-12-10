/**
 * Ported from commonmark.js@0.31.2 (https://github.com/commonmark/commonmark.js)
 *
 * **Details**
 *
 * Copyright (c) 2014-2023 John MacFarlane
 * License: BSD-2-Clause
 *
 * Port notes: this module owns the shared `heading` construct as well as the
 * ATX block start, because upstream's `blocks.heading` entry serves both
 * spellings. The setext start (`setextHeading.ts`) promotes a paragraph into
 * a `heading` block and sets `data.headingStyle` to "setext"; materialization
 * reads that field, so both spellings land on the same construct.
 *
 * The offset delta: upstream records only a start column for the heading and
 * lets the inline pass inherit it. Here the content run is pushed onto the
 * block's segment table with its absolute source offset, so the inline pass
 * can place real offsets inside the heading.
 *
 * @packageDocumentation
 */

import { dual, pipe } from "effect/Function"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { Heading } from "../../MarkdownNode.ts"
import { HeadingDepth } from "../../MarkdownNode.ts"
import type {
  BlockData,
  BlockNode,
  BlockScanner,
  BlockStartResult,
  MaterializeContext,
  PreparedInline
} from "../blockTypes.ts"
import { BlockConstruct, BlockStart, containsNothing, inlineHostMaterializer, neverContinues } from "../blockTypes.ts"
import { trustedNode } from "../nodes.ts"

/** The opening run of hashes and its separator, sticky at the scan position. */
const reATXHeadingMarker = /#{1,6}(?:[ \t]+|$)/y
const reOnlyTrailingHashes = /^[ \t]*#+[ \t]*$/
const reClosingHashes = /[ \t]+#+[ \t]*$/

/** Narrow a `#`-run length to the schema's depth literal; the regex caps it at 6. */
const headingDepth = (hashes: number): HeadingDepth => Result.getOrThrow(S.decodeUnknownResult(HeadingDepth)(hashes))

/**
 * Materializes a heading that never spans more than one line and contains no blocks.
 *
 * **Example** (Inspect heading containment)
 *
 * ```ts
 * import { headingConstruct } from "./atxHeading.ts";
 *
 * void (headingConstruct.acceptsLines)
 * void (headingConstruct.canContain("paragraph"))
 * ```
 *
 * @category converting
 */
export const headingConstruct = new BlockConstruct("heading", false, {
  canContain: containsNothing,
  // A heading can never contain more than one line, so it never continues.
  continue: neverContinues,
  materialize: inlineHostMaterializer((block: BlockNode, inline: PreparedInline, context: MaterializeContext) => {
    const data: BlockData = block.data
    const { headingStyle, level } = data
    return trustedNode<Heading>({
      type: "heading",
      depth: P.isUndefined(level) ? 1 : level,
      children: inline.children,
      position: context.position(block.startOffset, block.endOffset),
      headingStyle: P.isUndefined(headingStyle) ? "atx" : headingStyle
    })
  })
})

/**
 * Opens an ATX heading marked by `#` through `######`, optionally closed.
 *
 * **Example** (Identify the ATX start)
 *
 * ```ts
 * import { atxHeadingStart } from "./atxHeading.ts";
 *
 * void (atxHeadingStart.name)
 * ```
 *
 * @category converting
 */
export const atxHeadingStart = new BlockStart(
  "atxHeading",
  dual(2, (scanner: BlockScanner, _container: BlockNode): BlockStartResult => {
    if (scanner.indented) {
      return 0
    }

    reATXHeadingMarker.lastIndex = scanner.nextNonspace
    const match = reATXHeadingMarker.exec(scanner.currentLine)
    if (match === null) {
      return 0
    }

    scanner.advanceNextNonspace()
    scanner.advanceOffset(match[0].length, false)
    scanner.closeUnmatchedBlocks()

    const container = scanner.addChild("heading", scanner.nextNonspace)
    container.data.level = headingDepth(Str.trimEnd(match[0]).length)
    container.data.headingStyle = "atx"

    // Both replacements strip a suffix, so the surviving content is still a
    // prefix of the line remainder — which is what makes the single segment
    // below exact.
    const content = pipe(
      scanner.currentLine,
      Str.slice(scanner.offset),
      Str.replace(reOnlyTrailingHashes, ""),
      Str.replace(reClosingHashes, "")
    )
    container.stringContent = content
    container.segments.push({
      textOffset: 0,
      sourceOffset: scanner.lineStart + scanner.offset,
      length: content.length
    })

    scanner.advanceOffset(scanner.currentLine.length - scanner.offset, false)
    return 2
  })
)
