import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"

import { Position } from "@beep/markdown/MarkdownNode"

import type {
  BlockNode,
  BlockScanner,
  BlockType,
  InlineHost,
  MaterializeContext,
  PreparedInline
} from "../../../src/internal/blockTypes.ts"
import { DefinitionData, makeBlockNode } from "../../../src/internal/blockTypes.ts"
import { definitionConstruct, extractDefinitions } from "../../../src/internal/blocks/linkReferenceDefinition.ts"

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

describe("definition construct coverage", () => {
  it.effect("leaves an orphan paragraph unchanged and appends before a detached child", () =>
    Effect.sync(() => {
      const block = makeBlockNode("paragraph", 0, 1)
      block.stringContent = "[key]: /target"
      extractDefinitions(block)
      assert.strictEqual(block.stringContent, "[key]: /target")
      const parent = makeBlockNode("document", 0, 1)
      block.parent = parent
      extractDefinitions(block)
      assert.strictEqual(parent.children[0]?.data.definition?.url, "/target")
      assert.strictEqual(block.stringContent, "")
      assert.strictEqual(block.startOffset, 0)
    })
  )
  it.effect("rejects missing definition data and materializes untitled definitions", () =>
    Effect.sync(() => {
      const block = makeBlockNode("definition", 4, 1)
      assert.strictEqual(definitionConstruct.canContain("paragraph"), false)
      assert.strictEqual(definitionConstruct.continue(scannerFor({ currentLine: "", tip: block }), block), 1)
      assert.strictEqual(definitionConstruct.materialize(block, [], context), undefined)
      block.data.definition = DefinitionData.make({ key: "id", identifier: "id", label: "Id", url: "/target" })
      const node = definitionConstruct.materialize(block, [], context)
      assert.strictEqual(node?.type, "definition")
      if (node?.type === "definition") {
        assert.strictEqual(node.url, "/target")
        assert.strictEqual(node.title, undefined)
      }
    })
  )
})
