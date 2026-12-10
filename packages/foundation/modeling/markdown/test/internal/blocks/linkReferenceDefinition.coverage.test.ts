import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"

import { Position } from "@beep/markdown/MarkdownNode"

import type { InlineHost, MaterializeContext, PreparedInline } from "../../../src/internal/blockTypes.ts"
import { DefinitionData, makeBlockNode } from "../../../src/internal/blockTypes.ts"
import { definitionConstruct, extractDefinitions } from "../../../src/internal/blocks/linkReferenceDefinition.ts"
import { scannerFor } from "../../support/blockCoverage.ts"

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
