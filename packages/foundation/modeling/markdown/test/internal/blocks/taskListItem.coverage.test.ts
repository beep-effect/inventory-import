import { assert, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import { makeBlockNode } from "../../../src/internal/blockTypes.ts"
import { taskListItemStart } from "../../../src/internal/blocks/taskListItem.ts"
import { scannerFor } from "../../support/blockCoverage.ts"

it.effect("an unrecognized checkbox remains literal item content", () =>
  Effect.sync(() => {
    const block = makeBlockNode("listItem", 0, 1)
    const scanner = scannerFor({ currentLine: "- [z] task", tip: block })
    assert.strictEqual(taskListItemStart.trigger(scanner, block), 0)
    assert.strictEqual(block.data.checked, undefined)
    assert.strictEqual(scanner.offset, 0)
  })
)
