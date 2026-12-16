import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { GitHubError, GitHubValidationEntry, readRateLimitHeaders } from "@beep/github/GitHubError"

interface RequestErrorOptions {
  readonly status?: number
  readonly message?: string
  readonly headers?: Record<string, unknown>
  readonly errors?: ReadonlyArray<unknown>
}

const octokitRequestError = (options: RequestErrorOptions): unknown => ({
  name: "HttpError",
  message: P.isUndefined(options.message) ? "boom" : options.message,
  ...(P.isUndefined(options.status) ? {} : { status: options.status }),
  response: {
    headers: P.isUndefined(options.headers) ? {} : options.headers,
    data: P.isUndefined(options.errors) ? {} : { errors: options.errors }
  }
})

const firstValidation = (error: GitHubError): O.Option<GitHubValidationEntry> =>
  P.isUndefined(error.validation) ? O.none() : A.head(error.validation)

const firstValidationCode = (error: GitHubError): O.Option<string | undefined> =>
  firstValidation(error).pipe(O.map((entry) => entry.code))

const NOW = 1_700_000_000_000

describe("GitHubError.fromOctokit", () => {
  it("classifies uncoercible objects and arrays without losing the original cause", () => {
    const uncoercible = { toString: null }
    for (const original of [uncoercible, Object.create(null), [uncoercible]]) {
      const error = GitHubError.fromOctokit("uncoercible", original, NOW)
      assertTrue(GitHubError.is(error))
      assert.strictEqual(error.kind, "Transport")
      assert.strictEqual(error.reason, "Unable to describe GitHub REST failure")
      assert.strictEqual(error.status, undefined)
      assertTrue(error.retryable)
      assert.strictEqual(error.cause, original)
    }
  })

  it("preserves successful throwable descriptions and explicit messages", () => {
    const samples: ReadonlyArray<{ readonly input: unknown; readonly reason: string }> = [
      { input: { toString: () => "custom failure" }, reason: "custom failure" },
      { input: ["offline", "again"], reason: "offline,again" },
      { input: Symbol("offline"), reason: "Symbol(offline)" },
      { input: null, reason: "null" },
      { input: { toString: null, message: "explicit failure" }, reason: "explicit failure" }
    ]
    for (const { input, reason } of samples) {
      const error = GitHubError.fromOctokit("descriptions", input, NOW)
      assert.strictEqual(error.reason, reason)
      assert.strictEqual(error.cause, input)
    }
  })

  it("ignores array records at every throwable boundary", () => {
    const headers = Object.assign([], { "retry-after": "2" })
    const errors = [{ code: "already_exists" }]
    const samples: ReadonlyArray<{ readonly input: unknown; readonly kind: GitHubError["kind"] }> = [
      { input: Object.assign([], { status: 404, message: "missing" }), kind: "Transport" },
      {
        input: { status: 403, response: Object.assign([], { headers: R.singleton("retry-after", "2") }) },
        kind: "Unauthorized"
      },
      { input: { status: 403, response: { headers } }, kind: "Unauthorized" },
      { input: { status: 422, response: { data: Object.assign([], { errors }) } }, kind: "Rejected" },
      {
        input: { status: 422, response: { data: { errors: [Object.assign([], { code: "already_exists" })] } } },
        kind: "Rejected"
      }
    ]
    for (const sample of samples) {
      const error = GitHubError.fromOctokit("arrays", sample.input, NOW)
      assert.strictEqual(error.kind, sample.kind)
      assert.strictEqual(error.retryAfterMillis, undefined)
      assert.strictEqual(error.validation, undefined)
      assert.strictEqual(error.cause, sample.input)
    }
  })

  it("retains ordinary object status, headers and structured validation", () => {
    const original = octokitRequestError({
      status: 422,
      message: "Validation Failed",
      headers: R.singleton("retry-after", "2"),
      errors: [{ resource: "Release", code: "already_exists", field: "tag_name" }]
    })
    const error = GitHubError.fromOctokit("objects", original, NOW)
    assert.strictEqual(error.kind, "AlreadyExists")
    assert.strictEqual(error.status, 422)
    assert.strictEqual(error.reason, "Validation Failed")
    assert.strictEqual(error.retryAfterMillis, 2000)
    assertSome(firstValidationCode(error), "already_exists")
    assert.strictEqual(error.cause, original)
  })

  for (const status of [
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    404.5,
    Number.MAX_SAFE_INTEGER + 1
  ]) {
    it(`treats invalid numeric status ${status} as unavailable`, () => {
      const original = octokitRequestError({ status, message: "failure" })
      const error = GitHubError.fromOctokit("invalidStatus", original, NOW)
      assert.strictEqual(error.kind, "Transport")
      assert.strictEqual(error.status, undefined)
      assert.strictEqual(error.reason, "failure")
      assertTrue(error.retryable)
      assert.strictEqual(error.cause, original)
    })
  }

  it("classifies duplicate prose beyond the displayed reason limit", () => {
    const prefix = Str.repeat(501)("x")
    for (const status of [409, 422]) {
      const original = octokitRequestError({
        status,
        message: `${prefix} already exists`,
        errors: [{ code: "custom", message: "detail" }]
      })
      const error = GitHubError.fromOctokit("duplicate", original, NOW)
      assert.strictEqual(error.kind, "AlreadyExists")
      assert.strictEqual(error.reason, `${Str.repeat(500)("x")}…`)
      assertSome(firstValidation(error).pipe(O.map((entry) => entry.message)), "detail")
      assert.strictEqual(error.cause, original)
    }
  })

  it("classifies a 404 as NotFound", () => {
    const error = GitHubError.fromOctokit(
      "GitBranch.sha",
      octokitRequestError({ status: 404, message: "Not Found" }),
      NOW
    )
    assert.strictEqual(error.kind, "NotFound")
    assert.strictEqual(error.status, 404)
    assert.strictEqual(error.reason, "Not Found")
    assertFalse(error.retryable)
  })

  it("classifies a 401 as Unauthorized", () => {
    const error = GitHubError.fromOctokit("x", octokitRequestError({ status: 401, message: "Bad credentials" }), NOW)
    assert.strictEqual(error.kind, "Unauthorized")
    assertFalse(error.retryable)
  })

  it("classifies a bare 403 as Unauthorized, not rate limited: a 403 with no rate-limit evidence is a permission problem", () => {
    const error = GitHubError.fromOctokit(
      "x",
      octokitRequestError({ status: 403, message: "Resource not accessible" }),
      NOW
    )
    assert.strictEqual(error.kind, "Unauthorized")
    assertFalse(error.retryable)
    assert.strictEqual(error.retryAfterMillis, undefined)
  })

  it("classifies a 403 with an exhausted budget as RateLimited, with the reset as a delay", () => {
    const resetEpochSeconds = Math.floor(NOW / 1000) + 90
    const error = GitHubError.fromOctokit(
      "x",
      octokitRequestError({
        status: 403,
        message: "API rate limit exceeded",
        headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(resetEpochSeconds) }
      }),
      NOW
    )
    assert.strictEqual(error.kind, "RateLimited")
    assert.strictEqual(error.retryAfterMillis, 90_000)
    assertTrue(error.retryable)
  })

  it("prefers an explicit retry-after over the rate-limit reset", () => {
    const error = GitHubError.fromOctokit(
      "x",
      octokitRequestError({
        status: 403,
        headers: {
          "retry-after": "12",
          "x-ratelimit-remaining": "0",
          "x-ratelimit-reset": String(Math.floor(NOW / 1000) + 3600)
        }
      }),
      NOW
    )
    assert.strictEqual(error.retryAfterMillis, 12_000)
  })

  it("ignores a reset header when the budget is NOT exhausted, since every successful response carries one", () => {
    const error = GitHubError.fromOctokit(
      "x",
      octokitRequestError({
        status: 403,
        headers: { "x-ratelimit-remaining": "4999", "x-ratelimit-reset": String(Math.floor(NOW / 1000) + 60) }
      }),
      NOW
    )
    assert.strictEqual(error.retryAfterMillis, undefined)
    assert.strictEqual(error.kind, "Unauthorized")
  })

  it("classifies a 429 as RateLimited even with no headers", () => {
    const error = GitHubError.fromOctokit("x", octokitRequestError({ status: 429 }), NOW)
    assert.strictEqual(error.kind, "RateLimited")
    assertTrue(error.retryable)
  })

  it("classifies 5xx as Transport", () => {
    for (const status of [500, 502, 503]) {
      const error = GitHubError.fromOctokit("x", octokitRequestError({ status }), NOW)
      assert.strictEqual(error.kind, "Transport", `status ${status}`)
      assertTrue(error.retryable)
    }
  })

  it("classifies a throwable with no status as Transport", () => {
    const error = GitHubError.fromOctokit("x", { name: "TypeError", message: "fetch failed" }, NOW)
    assert.strictEqual(error.kind, "Transport")
    assert.strictEqual(error.status, undefined)
    assert.strictEqual(error.reason, "fetch failed")
  })

  it("classifies a non-object throwable as Transport", () => {
    const error = GitHubError.fromOctokit("x", "exploded", NOW)
    assert.strictEqual(error.kind, "Transport")
    assert.strictEqual(error.reason, "exploded")
  })

  it("reads already-exists off the top-level message", () => {
    const error = GitHubError.fromOctokit(
      "GitBranch.create",
      octokitRequestError({ status: 422, message: "Reference already exists" }),
      NOW
    )
    assert.strictEqual(error.kind, "AlreadyExists")
  })

  it("reads already-exists out of the nested errors array, where the useful sentence sits", () => {
    const error = GitHubError.fromOctokit(
      "GitTag.create",
      octokitRequestError({
        status: 422,
        message: "Validation Failed",
        errors: [{ message: "Reference already exists" }]
      }),
      NOW
    )
    assert.strictEqual(error.kind, "AlreadyExists")
  })

  it("reads already-exists off a structured already_exists code with no message, as the releases endpoint sends it", () => {
    const error = GitHubError.fromOctokit(
      "Release.create",
      octokitRequestError({
        status: 422,
        message: "Validation Failed",
        errors: [{ resource: "Release", code: "already_exists", field: "tag_name" }]
      }),
      NOW
    )
    assert.strictEqual(error.kind, "AlreadyExists")
  })

  it("classifies a 422 whose structured code is something else as Rejected", () => {
    const error = GitHubError.fromOctokit(
      "x",
      octokitRequestError({
        status: 422,
        message: "Validation Failed",
        errors: [{ resource: "Release", code: "invalid", field: "tag_name" }]
      }),
      NOW
    )
    assert.strictEqual(error.kind, "Rejected")
  })

  it("classifies a 409 saying so as AlreadyExists", () => {
    const error = GitHubError.fromOctokit("x", octokitRequestError({ status: 409, message: "Ref already exists" }), NOW)
    assert.strictEqual(error.kind, "AlreadyExists")
  })

  it("classifies a 422 that says nothing about existence as Rejected", () => {
    const error = GitHubError.fromOctokit(
      "x",
      octokitRequestError({ status: 422, message: "Validation Failed", errors: [{ message: "body is too long" }] }),
      NOW
    )
    assert.strictEqual(error.kind, "Rejected")
    assertFalse(error.retryable)
  })

  it("carries each validation entry, skipping ones with nothing GitHub-shaped in them", () => {
    const error = GitHubError.fromOctokit(
      "x",
      octokitRequestError({
        status: 422,
        message: "Validation Failed",
        errors: [
          { resource: "Label", code: "invalid", field: "color" },
          { code: "custom", message: "name is reserved" },
          "not an object",
          {},
          { code: 7 }
        ]
      }),
      NOW
    )
    assert.deepStrictEqual(error.validation, [
      GitHubValidationEntry.make({ resource: "Label", field: "color", code: "invalid" }),
      GitHubValidationEntry.make({ code: "custom", message: "name is reserved" })
    ])
  })

  it("omits validation when GitHub sent no errors array", () => {
    const error = GitHubError.fromOctokit(
      "x",
      octokitRequestError({ status: 422, message: "Update is not a fast forward" }),
      NOW
    )
    assert.isUndefined(error.validation)
  })

  it("classifies an undocumented code as Rejected rather than failing to build the error", () => {
    const error = GitHubError.fromOctokit(
      "x",
      octokitRequestError({ status: 422, message: "Validation Failed", errors: [{ code: "too_many" }] }),
      NOW
    )
    assert.strictEqual(error.kind, "Rejected")
    assertSome(firstValidationCode(error), "too_many")
  })

  it("replaces an HTML error page with a sentence", () => {
    const error = GitHubError.fromOctokit(
      "x",
      octokitRequestError({ status: 500, message: "<html><body>unicorn</body></html>" }),
      NOW
    )
    assert.notInclude(error.reason, "<html>")
    assert.include(error.reason, "HTML error page")
  })

  it("truncates an absurdly long reason", () => {
    const error = GitHubError.fromOctokit(
      "x",
      octokitRequestError({ status: 500, message: Str.repeat(5000)("x") }),
      NOW
    )
    assert.isBelow(Str.length(error.reason), 600)
    assertTrue(Str.endsWith("…")(error.reason))
  })

  it("keeps the original throwable on cause", () => {
    const original = octokitRequestError({ status: 404 })
    const error = GitHubError.fromOctokit("x", original, NOW)
    assert.strictEqual(error.cause, original)
  })
})

describe("GitHubError statics", () => {
  it("notFound builds a 404-shaped error from a subject", () => {
    const error = GitHubError.notFound("GitHubRelease.getByTag", "v1.2.3")
    assert.strictEqual(error.kind, "NotFound")
    assert.strictEqual(error.status, 404)
    assert.include(error.message, "GitHubRelease.getByTag")
    assert.include(error.message, "v1.2.3")
  })

  it("alreadyExists is reachable without a live failure", () => {
    const error = GitHubError.alreadyExists("GitTag.create", "refs/tags/v1")
    assert.strictEqual(error.kind, "AlreadyExists")
    assert.include(error.reason, "already exists")
  })

  it("rejected carries the status a caller branches on", () => {
    const error = GitHubError.rejected("Repository.updateSettings", 422, "rejected by org policy")
    assert.strictEqual(error.status, 422)
    assert.strictEqual(error.kind, "Rejected")
  })

  it("decode records the underlying schema failure", () => {
    const cause = { message: "expected string" }
    const error = GitHubError.decode("Attestation.listForSubject", { reason: "bad payload", cause })
    assert.strictEqual(error.kind, "Decode")
    assert.strictEqual(error.cause, cause)
    assert.strictEqual(error.status, undefined)
  })

  it("message omits the status when there is none", () => {
    const error = GitHubError.decode("x", { reason: "nope" })
    assert.strictEqual(error.message, "x failed: nope")
  })

  it("hasKind matches any of the listed kinds and nothing else", () => {
    const predicate = GitHubError.hasKind("NotFound", "AlreadyExists")
    assertTrue(GitHubError.notFound("x", "y").pipe(predicate))
    assertTrue(GitHubError.alreadyExists("x", "y").pipe(predicate))
    assertFalse(GitHubError.rejected("x", 422, "no").pipe(predicate))
  })

  it("hasValidationCode matches any listed code and is false without validation", () => {
    const error = GitHubError.fromOctokit(
      "x",
      octokitRequestError({
        status: 422,
        message: "Validation Failed",
        errors: [{ code: "missing_field", field: "tag_name" }]
      }),
      NOW
    )
    assertTrue(error.pipe(GitHubError.hasValidationCode("invalid", "missing_field")))
    assertFalse(error.pipe(GitHubError.hasValidationCode("missing")))
    assertFalse(GitHubError.rejected("x", 422, "no").pipe(GitHubError.hasValidationCode("missing_field")))
  })

  it("is a tagged error its own guard recognizes", () => {
    assertTrue(GitHubError.notFound("x", "y").pipe(GitHubError.is))
  })
})

describe("readRateLimitHeaders", () => {
  it("reads a complete header triple", () => {
    const snapshot = readRateLimitHeaders({
      "x-ratelimit-remaining": "4321",
      "x-ratelimit-limit": "5000",
      "x-ratelimit-reset": "1700000090"
    })
    assertSome(snapshot, { remaining: 4321, limit: 5000, resetEpochSeconds: 1_700_000_090 })
  })

  it("accepts numeric header values", () => {
    const snapshot = readRateLimitHeaders({
      "x-ratelimit-remaining": 1,
      "x-ratelimit-limit": 60,
      "x-ratelimit-reset": 100
    })
    assertSome(snapshot, { remaining: 1, limit: 60, resetEpochSeconds: 100 })
  })

  it("returns none when any of the three is missing", () => {
    assertNone(readRateLimitHeaders({ "x-ratelimit-remaining": "1" }))
    assertNone(readRateLimitHeaders(undefined))
  })

  it("returns none when a header is not a number", () => {
    assertNone(
      readRateLimitHeaders({
        "x-ratelimit-remaining": "many",
        "x-ratelimit-limit": "5000",
        "x-ratelimit-reset": "1"
      })
    )
  })
})
