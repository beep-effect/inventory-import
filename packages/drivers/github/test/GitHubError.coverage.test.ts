import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { GitHubError, readRateLimitHeaders } from "@beep/github/GitHubError"

describe("GitHubError coverage", () => {
  it("classifies ordinary client errors as permanent rejections and retains their status and reason", () => {
    for (const status of [400, 418]) {
      const error = GitHubError.fromOctokit("read", { status, message: "Refused" }, 0)
      assert.strictEqual(error.kind, "Rejected")
      assert.strictEqual(error.status, status)
      assert.strictEqual(error.reason, "Refused")
      assertFalse(error.retryable)
    }
  })

  it("rejects a partial rate-limit snapshot even when remaining and limit are valid", () => {
    assertNone(readRateLimitHeaders({ "x-ratelimit-remaining": "1", "x-ratelimit-limit": "60" }))
    assertNone(
      readRateLimitHeaders({
        "x-ratelimit-remaining": "1",
        "x-ratelimit-limit": "60",
        "x-ratelimit-reset": "not-a-number"
      })
    )
  })

  it("uses structural fallback reasons and ignores a validation entry without duplicate prose", () => {
    const error = GitHubError.fromOctokit(
      "update",
      { status: 409, response: { data: { errors: [{ code: "invalid" }, { message: "Not a fast forward" }] } } },
      0
    )
    assert.strictEqual(error.reason, "[object Object]")
    assert.strictEqual(error.kind, "Rejected")
    assertSome(O.fromUndefinedOr(error.validation).pipe(O.map(A.length)), 2)
    assert.strictEqual(error.message, "update failed (409): [object Object]")
  })
})
