import { assert, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import { makeBlockNode } from "../../../src/internal/blockTypes.ts"
import { setextHeadingStart } from "../../../src/internal/blocks/setextHeading.ts"
import { scannerFor } from "../../support/blockCoverage.ts"

it.effect("definitions alone do not become a setext heading", () =>
  Effect.sync(() => {
    const parent = makeBlockNode("document", 0, 1)
    const block = makeBlockNode("paragraph", 0, 1)
    block.parent = parent
    parent.children.push(block)
    block.stringContent = "[key]: /target\n"
    const scanner = scannerFor({ currentLine: "---", tip: block })
    assert.strictEqual(setextHeadingStart.trigger(scanner, block), 0)
    assert.strictEqual(block.stringContent, "")
    assert.strictEqual(parent.children[0]?.type, "definition")
  })
)
