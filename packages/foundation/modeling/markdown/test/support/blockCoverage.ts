/**
 * Shared test-only scanner doubles and cleanup helper for block and inline coverage suites.
 *
 * @packageDocumentation
 */

import { dual, identity } from "effect/Function"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"

import type { BlockNode, BlockScanner, BlockType } from "../../src/internal/blockTypes.ts"
import { makeBlockNode } from "../../src/internal/blockTypes.ts"

interface ScannerSpec {
  readonly currentLine: string
  readonly tip: BlockNode
  readonly indent?: number
}

const initScannerState = (args: {
  readonly trackTree: boolean
  readonly overrides?: Partial<BlockScanner>
  readonly spec?: ScannerSpec
}): {
  readonly currentLine: string
  readonly indent: number
  readonly lineNumber: number
  readonly tip: BlockNode
} => {
  const spec = args.spec
  if (P.isUndefined(spec)) {
    return {
      currentLine: "",
      indent: 0,
      lineNumber: 1,
      tip: makeBlockNode("document", 0, 1)
    }
  }
  return {
    currentLine: spec.currentLine,
    indent: P.isNumber(spec.indent) ? spec.indent : 0,
    lineNumber: 2,
    tip: spec.tip
  }
}

const makeScanner = (args: {
  readonly trackTree: boolean
  readonly overrides?: Partial<BlockScanner>
  readonly spec?: ScannerSpec
}): BlockScanner => {
  const init = initScannerState(args)
  let offset = 0
  let column = 0
  let currentTip = init.tip
  const trackTree = args.trackTree
  return {
    currentLine: init.currentLine,
    lineStart: 0,
    lineNumber: init.lineNumber,
    get offset() {
      return offset
    },
    get column() {
      return column
    },
    nextNonspace: init.indent,
    nextNonspaceColumn: init.indent,
    indent: init.indent,
    indented: trackTree && init.indent >= 4,
    blank: trackTree && !/\S/.test(init.currentLine),
    get tip() {
      return currentTip
    },
    allClosed: true,
    advanceOffset: dual(
      (callArgs) => P.isNumber(callArgs[0]),
      (count: number, _columns?: boolean): void => {
        offset += count
        if (trackTree) column += count
      }
    ),
    advanceNextNonspace: () => {
      if (trackTree) {
        offset = init.indent
        column = init.indent
      } else {
        offset = P.isNumber(args.overrides?.nextNonspace) ? args.overrides.nextNonspace : 0
      }
    },
    findNextNonspace: () => {},
    closeUnmatchedBlocks: () => {},
    setScanPosition: dual(2, (at: number, col: number): void => {
      offset = at
      if (trackTree) column = col
    }),
    setLastLineLength: () => {},
    addLine: () => {},
    addChild: dual(2, (type: BlockType, at: number): BlockNode => {
      const node = makeBlockNode(type, at, init.lineNumber)
      if (trackTree) {
        node.parent = currentTip
        currentTip.children.push(node)
        currentTip = node
      }
      return node
    }),
    replaceBlock: dual(2, (block: BlockNode, type: BlockType): BlockNode => {
      const node = makeBlockNode(type, block.startOffset, block.startLine)
      if (trackTree) {
        node.stringContent = block.stringContent
        node.segments.push(...block.segments)
        currentTip = node
      }
      return node
    }),
    insertBefore: dual(2, (block: BlockNode, type: BlockType): BlockNode => {
      const node = makeBlockNode(type, block.startOffset, block.startLine)
      if (trackTree) {
        node.parent = block.parent
        block.parent?.children.unshift(node)
      }
      return node
    }),
    finalizeBlock: dual(2, (block: BlockNode, _lineNumber: number): void => {
      block.open = false
      if (trackTree) {
        currentTip = P.isNotUndefined(block.parent) ? block.parent : init.tip
      }
    }),
    ...args.overrides
  }
}

/** Build a configurable fake {@link BlockScanner} with optional field overrides. */
export const scanner = (overrides?: Partial<BlockScanner>): BlockScanner =>
  makeScanner(P.isUndefined(overrides) ? { trackTree: false } : { trackTree: false, overrides })

/** Build a tree-tracking fake {@link BlockScanner} initialized for a line, tip, and indentation. */
export const scannerFor = (args: ScannerSpec): BlockScanner => makeScanner({ trackTree: true, spec: args })

/** Run a throwing-safe block and always invoke `cleanup` before rethrowing any failure. */
export const withCleanup = <A>(args: { readonly run: () => A; readonly cleanup: () => void }): A => {
  const outcome = Result.try({ try: args.run, catch: identity })
  args.cleanup()
  return Result.getOrThrowWith(outcome, identity)
}
