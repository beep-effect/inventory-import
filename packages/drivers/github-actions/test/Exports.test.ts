import { assert, describe, it } from "@effect/vitest"

import { InvalidActionStateNameError } from "@beep/github-actions/ActionState"
import { InvalidDigestLengthError } from "@beep/github-actions/CacheKey"
import { MissingProcessIdError } from "@beep/github-actions/DetachedProcess"

import manifest from "../package.json" with { type: "json" }

describe("github-actions entry-point exports", () => {
  it("has no root barrel: each module is its own entry", () => {
    assert.notProperty(manifest.exports, ".", "a consumer imports one module's path, never the whole package")
  })

  it("exports the three existing tagged error classes from their modules' entries", () => {
    assert.strictEqual(manifest.exports["./ActionState"], "./src/ActionState.service.ts")
    assert.strictEqual(manifest.exports["./CacheKey"], "./src/CacheKey.schema.ts")
    assert.strictEqual(manifest.exports["./DetachedProcess"], "./src/DetachedProcess.schema.ts")
    assert.isFunction(InvalidActionStateNameError)
    assert.isFunction(InvalidDigestLengthError)
    assert.isFunction(MissingProcessIdError)
  })
})
