import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"

import { Position } from "@beep/markdown/MarkdownNode"

import type { InlineHost, MaterializeContext, PreparedInline } from "../../../src/internal/blockTypes.ts"
import { makeBlockNode } from "../../../src/internal/blockTypes.ts"
import { documentConstruct } from "../../../src/internal/blocks/document.ts"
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

describe("document construct coverage", () => {
  it.effect("root continues and excludes bare list items", () =>
    Effect.sync(() => {
      const block = makeBlockNode("document", 0, 1)
      assert.strictEqual(documentConstruct.continue(scanner(), block), 0)
      assert.strictEqual(documentConstruct.canContain("listItem"), false)
      assert.strictEqual(documentConstruct.canContain("blockquote"), true)
      const node = documentConstruct.materialize(block, [], context)
      assert.strictEqual(node?.type, "root")
    })
  )
})
