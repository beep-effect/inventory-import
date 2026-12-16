import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as R from "effect/Record"

import { headerNumber, headerString, retryAfterMillisFrom } from "../../src/internal/headers.ts"

describe("headers coverage", () => {
  it("empty header text is absent rather than a numeric zero", () => {
    assert.strictEqual(headerString({ value: "" }, "value"), undefined)
    assert.strictEqual(headerNumber({ value: "" }, "value"), undefined)
    assert.strictEqual(headerString({ value: "0" }, "value"), "0")
    assert.strictEqual(headerNumber({ value: "0" }, "value"), 0)
  })

  const hugeSeconds = ["9007199254741", "9007199254740992", "1e308"]
  const hugeHeaders = A.flatMap(hugeSeconds, (seconds) => [
    { label: `retry-after ${seconds}`, headers: R.singleton("retry-after", seconds) },
    { label: `reset ${seconds}`, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": seconds } }
  ])

  for (const sample of hugeHeaders) {
    it(`bounds ${sample.label} milliseconds to the safe integer domain`, () => {
      const delay = retryAfterMillisFrom(sample.headers, 0)
      assert.strictEqual(delay, Number.MAX_SAFE_INTEGER)
      assertTrue(Number.isSafeInteger(delay))
    })
  }

  it("preserves ordinary delays, past resets and retry-after precedence", () => {
    assert.strictEqual(retryAfterMillisFrom({ "retry-after": "2.9" }, 1000), 2000)
    assert.strictEqual(retryAfterMillisFrom({ "retry-after": "0" }, 1000), 0)
    assert.strictEqual(retryAfterMillisFrom({ "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1" }, 2000), 0)
    assert.strictEqual(retryAfterMillisFrom({ "x-ratelimit-remaining": "0", "x-ratelimit-reset": "3" }, 1000), 2000)
    assert.strictEqual(
      retryAfterMillisFrom({ "retry-after": "2", "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1e308" }, 1000),
      2000
    )
  })
})
