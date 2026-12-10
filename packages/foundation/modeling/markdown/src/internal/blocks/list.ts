/**
 * Ported from commonmark.js@0.31.2 (https://github.com/commonmark/commonmark.js)
 *
 * **Details**
 *
 * Copyright (c) 2014-2023 John MacFarlane
 * License: BSD-2-Clause
 *
 * `blocks.list`, `blocks.item`, `parseListMarker`, `listsMatch`,
 * `endsWithBlankLine` and the list-item block start. Upstream calls the item
 * construct `item`; this port calls it `listItem`, which is the mdast name.
 *
 * Port notes:
 *
 * 1. Tightness. Upstream computes one `tight` flag per list and renders
 * accordingly. mdast wants `spread` on the list AND on each item, so the
 * finalize pass records both: the list's `spread` is the negation of
 * upstream's `tight`, and an item's `spread` is set by the same
 * blank-line rule applied to that item's own children.
 * 2. The empty-item end position. Upstream sets the end COLUMN to
 * `markerOffset + padding`; the offset form of that is the item's start
 * plus its padding, which is what the fallback below uses.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as O from "@beep/utils/Option"

import type { List, ListItem } from "../../MarkdownNode.ts"
import { BulletChar, ListDelimiter } from "../../MarkdownNode.ts"
import type { BlockContinueResult, BlockNode, BlockScanner, BlockStartResult } from "../blockTypes.ts"
import {
  BlockConstruct,
  BlockStart,
  BlockType,
  ListData,
  ListType,
  alwaysContinues,
  containerMaterializer,
  containsFlow,
  flowChildren,
  listItemChildren
} from "../blockTypes.ts"
import { trustedNode } from "../nodes.ts"
import { unitAt } from "../patterns.ts"
import { isSpaceOrTab, matchesAt } from "../preprocess.ts"

/** A bullet marker, sticky at the scan position. */
const reBulletListMarker = /[*+-]/y
/** An ordered marker — up to nine digits and a `.` or `)` — sticky at the scan position. */
const reOrderedListMarker = /\d{1,9}[.)]/y
/** Any non-space character, searched forward from `lastIndex`. */
const reNonSpaceFrom = /[^ \t\f\v\r\n]/g

const decodeBulletChar = S.decodeUnknownResult(BulletChar)
const decodeListDelimiter = S.decodeUnknownResult(ListDelimiter)

/** A recognized list marker: its parsed shape and its width in characters. */
interface ListMarker {
  readonly data: ListData
  readonly markerLength: number
}

const bulletMarker = (args: { readonly marker: string; readonly markerOffset: number }): ListMarker => {
  const data = new ListData("bullet", args.markerOffset)
  data.bulletChar = Result.getOrThrow(decodeBulletChar(args.marker))
  return { data, markerLength: args.marker.length }
}

const orderedMarker = (args: { readonly marker: string; readonly markerOffset: number }): ListMarker => {
  const data = new ListData("ordered", args.markerOffset)
  data.start = Number.parseInt(Str.slice(0, -1)(args.marker), 10)
  data.delimiter = Result.getOrThrow(decodeListDelimiter(Str.slice(-1)(args.marker)))
  return { data, markerLength: args.marker.length }
}

/**
 * The list marker at the scan position, when there is one. Only an ordered
 * list starting at 1 may interrupt a paragraph.
 */
const markerAt = (args: { readonly scanner: BlockScanner; readonly container: BlockNode }): ListMarker | undefined => {
  const line = args.scanner.currentLine
  reBulletListMarker.lastIndex = args.scanner.nextNonspace
  const bullet = reBulletListMarker.exec(line)
  if (bullet !== null) {
    return bulletMarker({ marker: bullet[0], markerOffset: args.scanner.indent })
  }
  reOrderedListMarker.lastIndex = args.scanner.nextNonspace
  const ordered = reOrderedListMarker.exec(line)
  if (ordered === null) {
    return undefined
  }
  const marker = orderedMarker({ marker: ordered[0], markerOffset: args.scanner.indent })
  return !BlockType.is.paragraph(args.container.type) || marker.data.start === 1 ? marker : undefined
}

/**
 * Whether the marker may open an item here: it must be followed by
 * whitespace or the end of the line, and a marker interrupting a paragraph
 * may not open an empty item.
 */
const mayOpenItem = (args: {
  readonly scanner: BlockScanner
  readonly container: BlockNode
  readonly markerLength: number
}): boolean => {
  const after = args.scanner.nextNonspace + args.markerLength
  const next = unitAt(args.scanner.currentLine, after)
  if (Str.isNonEmpty(next) && !isSpaceOrTab(next)) {
    return false
  }
  return !BlockType.is.paragraph(args.container.type) || matchesAt(reNonSpaceFrom, args.scanner.currentLine, after)
}

/**
 * Consume the marker and the spaces after it, recording the item's content
 * padding: one to four spaces count, while five or more (or none, or an
 * empty item) mean the content starts one space after the marker.
 */
const consumeMarker = (args: {
  readonly scanner: BlockScanner
  readonly data: ListData
  readonly markerLength: number
}): void => {
  args.scanner.advanceNextNonspace()
  args.scanner.advanceOffset(args.markerLength, true)
  const spacesStartColumn = args.scanner.column
  const spacesStartOffset = args.scanner.offset

  do {
    args.scanner.advanceOffset(1, true)
  } while (
    args.scanner.column - spacesStartColumn < 5 &&
    isSpaceOrTab(unitAt(args.scanner.currentLine, args.scanner.offset))
  )

  const blankItem = Str.isEmpty(unitAt(args.scanner.currentLine, args.scanner.offset))
  const spacesAfterMarker = args.scanner.column - spacesStartColumn

  if (spacesAfterMarker >= 5 || spacesAfterMarker < 1 || blankItem) {
    args.data.padding = args.markerLength + 1
    args.scanner.setScanPosition(spacesStartOffset, spacesStartColumn)
    if (isSpaceOrTab(unitAt(args.scanner.currentLine, args.scanner.offset))) {
      args.scanner.advanceOffset(1, true)
    }
  } else {
    args.data.padding = args.markerLength + spacesAfterMarker
  }
}

/**
 * Parse a list marker at the scanner's next non-whitespace position,
 * advancing past it on success.
 */
const parseListMarker: {
  (scanner: BlockScanner, container: BlockNode): ListData | undefined
  (container: BlockNode): (scanner: BlockScanner) => ListData | undefined
} = dual(2, (scanner: BlockScanner, container: BlockNode): ListData | undefined => {
  if (scanner.indent >= 4) {
    return undefined
  }
  const marker = markerAt({ scanner, container })
  if (marker === undefined || !mayOpenItem({ scanner, container, markerLength: marker.markerLength })) {
    return undefined
  }
  consumeMarker({ scanner, data: marker.data, markerLength: marker.markerLength })
  return marker.data
})

/** Two markers belong to the same list when type, delimiter and bullet agree. */
const listsMatch: {
  (listData: ListData, itemData: ListData): boolean
  (itemData: ListData): (listData: ListData) => boolean
} = dual(
  2,
  (listData: ListData, itemData: ListData): boolean =>
    listData.type === itemData.type &&
    listData.delimiter === itemData.delimiter &&
    listData.bulletChar === itemData.bulletChar
)

/** Whether `block` is followed by a sibling that a blank line separates from it. */
const endsWithBlankLine: {
  (block: BlockNode, next: BlockNode | undefined): boolean
  (next: BlockNode | undefined): (block: BlockNode) => boolean
} = dual(
  2,
  (block: BlockNode, next: BlockNode | undefined): boolean => next !== undefined && block.endLine !== next.startLine - 1
)

/** Whether any of `block`'s children are separated from the next by a blank line. */
const hasBlankLineBetweenChildren = (block: BlockNode): boolean =>
  A.some(block.children, (child, index) => endsWithBlankLine(child, block.children[index + 1]))

/**
 * Contains list items and nothing else.
 *
 * **Details**
 *
 * Finalization records spread on each item and on the list. A blank line
 * between items, or between an item's children, makes the list loose.
 *
 * **Example** (Check list child eligibility)
 *
 * ```ts
 * import { listConstruct } from "./list.ts";
 *
 * void (listConstruct.canContain("listItem"))
 * void (listConstruct.canContain("paragraph"))
 * ```
 *
 * @category converting
 */
export const listConstruct = new BlockConstruct("list", false, {
  canContain: (child) => child === "listItem",
  continue: alwaysContinues,
  finalize: dual(2, (_scanner: BlockScanner, block: BlockNode): void => {
    let tight = true
    A.forEach(block.children, (item, index) => {
      // An item followed by a blank line, or one whose own children are
      // blank-line separated, makes the whole list loose.
      const itemSpread = hasBlankLineBetweenChildren(item)
      item.data.spread = itemSpread
      if (endsWithBlankLine(item, block.children[index + 1]) || itemSpread) {
        tight = false
      }
    })

    const listData = block.data.listData
    if (listData !== undefined) {
      listData.tight = tight
    }
    block.data.spread = !tight

    const last = block.children[block.children.length - 1]
    if (last !== undefined) {
      block.endOffset = last.endOffset
      block.endLine = last.endLine
    }
  }),
  materialize: containerMaterializer((block, children, context) => {
    const listData = block.data.listData
    const spread = block.data.spread === true
    if (P.isUndefined(listData)) {
      return trustedNode<List>({
        type: "list",
        ordered: false,
        spread,
        children: listItemChildren(children),
        position: context.position(block.startOffset, block.endOffset)
      })
    }
    const ordered = ListType.is.ordered(listData.type)
    return trustedNode<List>({
      type: "list",
      ordered,
      spread,
      children: listItemChildren(children),
      position: context.position(block.startOffset, block.endOffset),
      ...O.getSomesStruct({
        start: ordered ? O.fromUndefinedOr(listData.start) : O.none<number>(),
        bulletChar: O.fromUndefinedOr(listData.bulletChar),
        delimiter: O.fromUndefinedOr(listData.delimiter)
      })
    })
  })
})

/**
 * Contains block content other than a bare list item.
 *
 * **Details**
 *
 * An empty item closes on the next blank line and ends at its marker plus
 * padding. Materialization keeps the checked key absent when no task-list
 * checkbox was parsed.
 *
 * **Example** (Check list item child eligibility)
 *
 * ```ts
 * import { listItemConstruct } from "./list.ts";
 *
 * void (listItemConstruct.canContain("paragraph"))
 * void (listItemConstruct.canContain("list"))
 * void (listItemConstruct.canContain("listItem"))
 * ```
 *
 * @category converting
 */
export const listItemConstruct = new BlockConstruct("listItem", false, {
  canContain: containsFlow,
  continue: dual(2, (scanner: BlockScanner, block: BlockNode): BlockContinueResult => {
    const listData = block.data.listData
    if (listData === undefined) {
      return 1
    }

    if (scanner.blank) {
      if (A.isReadonlyArrayEmpty(block.children)) {
        // A blank line straight after an empty item closes it.
        return 1
      }
      scanner.advanceNextNonspace()
    } else if (scanner.indent >= listData.markerOffset + listData.padding) {
      scanner.advanceOffset(listData.markerOffset + listData.padding, true)
    } else {
      return 1
    }
    return 0
  }),
  finalize: dual(2, (_scanner: BlockScanner, block: BlockNode): void => {
    const last = block.children[block.children.length - 1]
    if (last !== undefined) {
      block.endOffset = last.endOffset
      block.endLine = last.endLine
      return
    }
    // An empty item ends where its marker and padding do.
    block.endLine = block.startLine
    block.endOffset = block.startOffset + (block.data.listData?.padding ?? 0)
  }),
  materialize: containerMaterializer((block, children, context) =>
    trustedNode<ListItem>({
      type: "listItem",
      spread: block.data.spread ?? false,
      children: flowChildren(children),
      position: context.position(block.startOffset, block.endOffset),
      // GFM's task-list start (`gfm` dialect only) is the only writer of
      // `checked`; an item that carried no checkbox keeps the key ABSENT
      // rather than false, which is the mdast contract.
      ...O.getSomesStruct({ checked: O.fromUndefinedOr(block.data.checked) })
    })
  )
})

/**
 * Opens a list item from a bullet or ordered marker.
 *
 * **Details**
 *
 * A new list opens when the marker differs in type, delimiter or bullet from
 * the current list. Only an ordered marker starting at 1 may interrupt a
 * paragraph, and an interrupting marker must have nonempty item content.
 *
 * **Example** (Identify the list item start)
 *
 * ```ts
 * import { listItemStart } from "./list.ts";
 *
 * void (listItemStart.name)
 * ```
 *
 * @category converting
 */
export const listItemStart = new BlockStart(
  "listItem",
  dual(2, (scanner: BlockScanner, container: BlockNode): BlockStartResult => {
    if (scanner.indented && !BlockType.is.list(container.type)) {
      return 0
    }

    const data = parseListMarker(scanner, container)
    if (data === undefined) {
      return 0
    }

    scanner.closeUnmatchedBlocks()

    // Open a new list unless the marker continues the one already open.
    const openList = scanner.tip
    const openListData = openList.data.listData
    if (!BlockType.is.list(openList.type) || openListData === undefined || !listsMatch(openListData, data)) {
      const list = scanner.addChild("list", scanner.nextNonspace)
      list.data.listData = data
    }

    const item = scanner.addChild("listItem", scanner.nextNonspace)
    item.data.listData = data
    return 1
  })
)
