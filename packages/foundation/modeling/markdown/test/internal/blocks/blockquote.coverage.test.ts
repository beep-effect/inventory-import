import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"

import type { BlockNode, BlockType } from "../../../src/internal/blockTypes.ts"
import { makeBlockNode } from "../../../src/internal/blockTypes.ts"
import { blockquoteStart } from "../../../src/internal/blocks/blockquote.ts"
import { scanner } from "../../support/blockCoverage.ts"

describe("blockquote marker boundary coverage", () => {
  it.effect("a bare marker opens a quote without consuming a nonexistent following space", () =>
    Effect.sync(() => {
      let child = makeBlockNode("document", 0, 1)
      const scan = scanner({
        currentLine: ">",
        addChild: dual(2, (type: BlockType, offset: number): BlockNode => {
          child = makeBlockNode(type, offset, 1)
          return child
        })
      })
      assert.strictEqual(blockquoteStart.trigger(scan, scan.tip), 1)
      assert.strictEqual(scan.offset, 1)
      assert.strictEqual(child.type, "blockquote")
    })
  )
})
