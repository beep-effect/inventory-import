/**
 * Ported from commonmark.js@0.31.2 (https://github.com/commonmark/commonmark.js)
 *
 * **Details**
 *
 * Copyright (c) 2014-2023 John MacFarlane
 * License: BSD-2-Clause
 *
 * The indented-code block start. The construct both code spellings share
 * lives in `code.ts`.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"

import type { BlockNode, BlockScanner, BlockStartResult } from "../blockTypes.ts"
import { BlockStart, BlockType } from "../blockTypes.ts"
import { CODE_INDENT } from "../preprocess.ts"

/**
 * Opens an indented-code block at four columns of indentation.
 *
 * **Details**
 *
 * Blank lines and lines inside an open paragraph do not open indented code.
 * The source extent includes the indentation; the code value excludes it.
 *
 * **Example** (Identify the indented code start)
 *
 * ```ts
 * import { indentedCodeStart } from "./indentedCode.ts";
 *
 * void (indentedCodeStart.name)
 * ```
 *
 * @category converting
 */
export const indentedCodeStart = new BlockStart(
  "indentedCode",
  dual(2, (scanner: BlockScanner, _container: BlockNode): BlockStartResult => {
    if (!scanner.indented || BlockType.is.paragraph(scanner.tip.type) || scanner.blank) {
      return 0
    }

    // The node spans from the line's current parse position — BEFORE the
    // four columns of code indentation are consumed. The indent is part of
    // the block's source extent (mdast-util starts indented code at the
    // line start, pinned by the interop corpus); only the value excludes
    // it.
    const start = scanner.offset
    scanner.advanceOffset(CODE_INDENT, true)
    scanner.closeUnmatchedBlocks()
    scanner.addChild("code", start)
    return 2
  })
)
