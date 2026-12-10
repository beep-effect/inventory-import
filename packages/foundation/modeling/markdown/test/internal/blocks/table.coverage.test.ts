import { assert, describe, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"

import { Position, TableCell, TableRow } from "@beep/markdown/MarkdownNode"

import { parseBlocks } from "../../../src/internal/blockParser.ts"
import type {
  BlockNode,
  BlockScanner,
  BlockType,
  InlineHost,
  MaterializeContext,
  PreparedInline
} from "../../../src/internal/blockTypes.ts"
import { TableData, makeBlockNode } from "../../../src/internal/blockTypes.ts"
import {
  tableCellConstruct,
  tableConstruct,
  tableHeaderStart,
  tableRowConstruct,
  tableRowStart
} from "../../../src/internal/blocks/table.ts"

const context: MaterializeContext = {
  position: dual(2, (start: number, end: number): Position =>
    Position.make({
      start: { line: 1, column: start + 1, offset: start },
      end: { line: 1, column: end + 1, offset: end }
    })
  ),
  inlineSlice: (block) => ({
    text: block.stringContent,
    startOffset: block.startOffset,
    endOffset: block.endOffset,
    segments: block.segments,
    children: []
  }),
  registerInline: dual(2, (_parent: InlineHost, _prepared: PreparedInline): void => {})
}
const scannerFor = (args: {
  readonly currentLine: string
  readonly tip: BlockNode
  readonly indent?: number
}): BlockScanner => {
  const indent = P.isNumber(args.indent) ? args.indent : 0
  let offset = 0
  let column = 0
  let currentTip = args.tip
  return {
    currentLine: args.currentLine,
    lineStart: 0,
    lineNumber: 2,
    get offset() {
      return offset
    },
    get column() {
      return column
    },
    nextNonspace: indent,
    nextNonspaceColumn: indent,
    indent,
    indented: indent >= 4,
    blank: !/\S/.test(args.currentLine),
    get tip() {
      return currentTip
    },
    allClosed: true,
    advanceOffset: dual(
      (args) => P.isNumber(args[0]),
      (count: number, _columns?: boolean): void => {
        offset += count
        column += count
      }
    ),
    advanceNextNonspace: () => {
      offset = indent
      column = indent
    },
    findNextNonspace: () => {},
    closeUnmatchedBlocks: () => {},
    setScanPosition: dual(2, (at: number, col: number): void => {
      offset = at
      column = col
    }),
    setLastLineLength: () => {},
    addLine: () => {},
    addChild: dual(2, (type: BlockType, at: number): BlockNode => {
      const node = makeBlockNode(type, at, 2)
      node.parent = currentTip
      currentTip.children.push(node)
      currentTip = node
      return node
    }),
    replaceBlock: dual(2, (block: BlockNode, type: BlockType): BlockNode => {
      const node = makeBlockNode(type, block.startOffset, block.startLine)
      node.stringContent = block.stringContent
      node.segments.push(...block.segments)
      currentTip = node
      return node
    }),
    insertBefore: dual(2, (block: BlockNode, type: BlockType): BlockNode => {
      const node = makeBlockNode(type, block.startOffset, block.startLine)
      node.parent = block.parent
      block.parent?.children.unshift(node)
      return node
    }),
    finalizeBlock: dual(2, (block: BlockNode, _lineNumber: number): void => {
      block.open = false
      currentTip = P.isNotUndefined(block.parent) ? block.parent : args.tip
    })
  }
}

describe("table construct coverage", () => {
  it.effect("checks containment and closed row/cell continuation", () =>
    Effect.sync(() => {
      const block = makeBlockNode("table", 0, 1)
      const scanner = scannerFor({ currentLine: "body", tip: block })
      assert.strictEqual(tableConstruct.canContain("tableRow"), true)
      assert.strictEqual(tableConstruct.canContain("paragraph"), false)
      assert.strictEqual(tableRowConstruct.canContain("tableCell"), true)
      assert.strictEqual(tableRowConstruct.canContain("paragraph"), false)
      assert.strictEqual(tableCellConstruct.canContain("paragraph"), false)
      assert.strictEqual(tableRowConstruct.continue(scanner, block), 1)
      assert.strictEqual(tableCellConstruct.continue(scanner, block), 1)
      assert.strictEqual(tableConstruct.materialize(block, [], context), undefined)
      const row = TableRow.make({ children: [TableCell.make({ children: [] })] })
      const node = tableConstruct.materialize(block, [row], context)
      assert.deepStrictEqual(node?.type === "table" ? node.align : undefined, [])
    })
  )
  it.effect("ends on indentation, invalid rows and missing or exhausted metadata", () =>
    Effect.sync(() => {
      const block = makeBlockNode("table", 0, 1)
      assert.strictEqual(tableConstruct.continue(scannerFor({ currentLine: "    x", tip: block, indent: 4 }), block), 1)
      assert.strictEqual(tableRowStart.trigger(scannerFor({ currentLine: "x", tip: block }), block), 0)
      const tableData = new TableData([], 2)
      tableData.rows = 0x80001
      block.data.tableData = tableData
      assert.strictEqual(tableRowStart.trigger(scannerFor({ currentLine: "x", tip: block }), block), 0)
      tableData.rows = 1
      assert.strictEqual(tableRowStart.trigger(scannerFor({ currentLine: "\rbroken", tip: block }), block), 0)
      assert.strictEqual(tableRowStart.trigger(scannerFor({ currentLine: "|", tip: block }), block), 0)
      assert.strictEqual(tableConstruct.continue(scannerFor({ currentLine: "\rbroken", tip: block }), block), 1)
    })
  )
  it.effect("rejects malformed headers and maps content with missing provenance", () =>
    Effect.sync(() => {
      const block = makeBlockNode("paragraph", 17, 1)
      block.stringContent = "a|b\n"
      assert.strictEqual(tableHeaderStart.trigger(scannerFor({ currentLine: "-|x", tip: block }), block), 0)
      assert.strictEqual(tableHeaderStart.trigger(scannerFor({ currentLine: "-|--", tip: block }), block), 2)
      const broken = makeBlockNode("paragraph", 0, 1)
      broken.stringContent = "\rbroken"
      assert.strictEqual(tableHeaderStart.trigger(scannerFor({ currentLine: "-|-", tip: broken }), broken), 0)
      assert.strictEqual(broken.data.tableVisited, true)
    })
  )
  it.effect("retains discontinuous provenance around escaped pipes", () =>
    Effect.sync(() => {
      const block = makeBlockNode("paragraph", 10, 1)
      block.stringContent = "\\|a\\|b|c\n"
      block.segments.push(
        { textOffset: 0, sourceOffset: 10, length: 1 },
        { textOffset: 2, sourceOffset: 20, length: 7 }
      )
      const scanner = scannerFor({ currentLine: "-|-", tip: block })
      assert.strictEqual(tableHeaderStart.trigger(scanner, block), 2)
      const row = scanner.tip.children[0]
      const cell = row?.children[0]
      assertDefined(cell)
      assert.strictEqual(cell.stringContent, "|a|b")
      assert.ok(A.isReadonlyArrayNonEmpty(cell.segments))
    })
  )
  it.effect("uses final segment end for content outside recorded provenance", () =>
    Effect.sync(() => {
      const block = makeBlockNode("paragraph", 10, 1)
      block.stringContent = "a|b\r\n"
      block.segments.push({ textOffset: 0, sourceOffset: 10, length: 1 })
      const scanner = scannerFor({ currentLine: "-|-", tip: block })
      assert.strictEqual(tableHeaderStart.trigger(scanner, block), 2)
      assert.strictEqual(scanner.tip.children[0]?.endOffset, 11)
      assert.strictEqual(scanner.tip.children[0]?.children[1]?.startOffset, 11)
    })
  )

  it.effect("reclaims preceding paragraph lines and pads short body rows", () =>
    Effect.sync(() => {
      const root = parseBlocks("before\\|text\n| a | b |\n| - | - |\nshort\n", { dialect: "gfm" }).root
      assert.deepStrictEqual(
        A.map(root.children, (node) => node.type),
        ["paragraph", "table"]
      )
      const table = root.children[1]
      assert.strictEqual(table?.type === "table" ? table.children[1]?.children.length : undefined, 2)
      const paragraph = root.children[0]
      assert.strictEqual(
        paragraph?.type === "paragraph" && paragraph.children[0]?.type === "text"
          ? paragraph.children[0].value
          : undefined,
        "before|text"
      )
    })
  )
  it.effect("maps a source gap to the next recorded segment", () =>
    Effect.sync(() => {
      const block = makeBlockNode("paragraph", 10, 1)
      block.stringContent = "a|b\n"
      block.segments.push({ textOffset: 2, sourceOffset: 20, length: 2 })
      const scanner = scannerFor({ currentLine: "-|-", tip: block })
      assert.strictEqual(tableHeaderStart.trigger(scanner, block), 2)
      assert.strictEqual(scanner.tip.startOffset, 20)
      assert.strictEqual(scanner.tip.children[0]?.children[0]?.startOffset, 20)
    })
  )
})
