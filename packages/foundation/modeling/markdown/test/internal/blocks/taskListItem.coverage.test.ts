import { assert, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"

import type { BlockNode, BlockScanner, BlockType } from "../../../src/internal/blockTypes.ts"
import { makeBlockNode } from "../../../src/internal/blockTypes.ts"
import { taskListItemStart } from "../../../src/internal/blocks/taskListItem.ts"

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

it.effect("an unrecognized checkbox remains literal item content", () =>
  Effect.sync(() => {
    const block = makeBlockNode("listItem", 0, 1)
    const scanner = scannerFor({ currentLine: "- [z] task", tip: block })
    assert.strictEqual(taskListItemStart.trigger(scanner, block), 0)
    assert.strictEqual(block.data.checked, undefined)
    assert.strictEqual(scanner.offset, 0)
  })
)
