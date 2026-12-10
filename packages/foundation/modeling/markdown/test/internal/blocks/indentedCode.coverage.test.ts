import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import { makeBlockNode } from "../../../src/internal/blockTypes.ts"
import { indentedCodeStart } from "../../../src/internal/blocks/indentedCode.ts"
import { scanner } from "../../support/blockCoverage.ts"

describe("indented code start boundary coverage", () => {
  it.effect("unindented text, paragraph continuations and blank lines cannot open indented code", () =>
    Effect.sync(() => {
      const samples = [
        scanner({ currentLine: "text" }),
        scanner({ currentLine: "    text", indent: 4, indented: true, tip: makeBlockNode("paragraph", 0, 1) }),
        scanner({ currentLine: "    ", indent: 4, indented: true, blank: true })
      ]
      for (const scan of samples) {
        assert.strictEqual(indentedCodeStart.trigger(scan, scan.tip), 0)
        assert.strictEqual(scan.offset, 0)
      }
    })
  )
})
