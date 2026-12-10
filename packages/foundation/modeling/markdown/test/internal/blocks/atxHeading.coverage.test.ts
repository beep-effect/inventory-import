import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"

import { Position } from "@beep/markdown/MarkdownNode"

import type { InlineHost, MaterializeContext, PreparedInline } from "../../../src/internal/blockTypes.ts"
import { makeBlockNode } from "../../../src/internal/blockTypes.ts"
import { atxHeadingStart, headingConstruct } from "../../../src/internal/blocks/atxHeading.ts"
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

describe("ATX heading construct coverage", () => {
  it.effect("leaf containment, termination and materialization defaults", () =>
    Effect.sync(() => {
      const block = makeBlockNode("heading", 0, 1)
      assert.strictEqual(headingConstruct.canContain("paragraph"), false)
      assert.strictEqual(headingConstruct.continue(scanner(), block), 1)
      const node = headingConstruct.materialize(block, [], context)
      assert.strictEqual(node?.type, "heading")
      if (node?.type === "heading") {
        assert.strictEqual(node.depth, 1)
        assert.strictEqual(node.headingStyle, "atx")
      }
      block.data.level = 2
      block.data.headingStyle = "setext"
      const setext = headingConstruct.materialize(block, [], context)
      if (setext?.type !== "heading") {
        assert.fail("expected heading")
      }
      assert.strictEqual(setext.depth, 2)
      assert.strictEqual(setext.headingStyle, "setext")
    })
  )
  it.effect("indented markers cannot open headings", () =>
    Effect.sync(() => {
      const scan = scanner({ currentLine: "    # title", indented: true })
      assert.strictEqual(atxHeadingStart.trigger(scan, scan.tip), 0)
    })
  )
})
