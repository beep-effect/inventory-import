import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"

import { Position } from "@beep/markdown/MarkdownNode"

import type { InlineHost, MaterializeContext, PreparedInline } from "../../../src/internal/blockTypes.ts"
import { makeBlockNode } from "../../../src/internal/blockTypes.ts"
import {
  footnoteDefinitionConstruct,
  footnoteDefinitionStart
} from "../../../src/internal/blocks/footnoteDefinition.ts"
import { scanner } from "../../support/blockCoverage.ts"

const context: MaterializeContext = {
  position: dual(2, (_startOffset: number, _endOffset: number): Position => Position.synthetic),
  inlineSlice: (block) => ({
    text: block.stringContent,
    startOffset: block.startOffset,
    endOffset: block.endOffset,
    segments: block.segments,
    children: []
  }),
  registerInline: dual(2, (_parent: InlineHost, _prepared: PreparedInline): void => {})
}

describe("footnote definition construct coverage", () => {
  it.effect("missing metadata drops a block and Unicode whitespace labels do not open one", () =>
    Effect.sync(() => {
      const block = makeBlockNode("footnoteDefinition", 0, 1)
      assert.strictEqual(footnoteDefinitionConstruct.materialize(block, [], context), undefined)
      const scan = scanner({ currentLine: "[^\u00a0]: content" })
      assert.strictEqual(footnoteDefinitionStart.trigger(scan, scan.tip), 0)
    })
  )
  it.effect("four-column indentation prevents a footnote start", () =>
    Effect.sync(() => {
      const scan = scanner({ currentLine: "    [^a]: text", indent: 4, nextNonspace: 4, indented: true })
      assert.strictEqual(footnoteDefinitionStart.trigger(scan, scan.tip), 0)
      assert.strictEqual(scan.offset, 0)
    })
  )
  it.effect("empty, whitespace-bearing and displaced labels do not open a definition", () =>
    Effect.sync(() => {
      for (const currentLine of ["[^]: text", "[^a b]: text", "text [^a]: text"]) {
        const scan = scanner({ currentLine })
        assert.strictEqual(footnoteDefinitionStart.trigger(scan, scan.tip), 0)
        assert.strictEqual(scan.offset, 0)
      }
    })
  )
})
