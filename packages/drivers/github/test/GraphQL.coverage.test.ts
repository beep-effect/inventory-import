import { assert, describe, it } from "@effect/vitest"
import { assertFailure, assertFalse, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { GitHubErrorKind } from "@beep/github/GitHubError"
import type { GraphQLErrorEntry } from "@beep/github/GraphQL"
import { GitHubGraphQlError, GraphQLDocument } from "@beep/github/GraphQL"

interface ClassificationCase {
  readonly name: string
  readonly input: unknown
  readonly kind: GitHubErrorKind
  readonly reason: string
  readonly retryable: boolean
}

const firstEntry = (error: GitHubGraphQlError): O.Option<GraphQLErrorEntry> => A.head(error.errors)

describe("GraphQL classification coverage", () => {
  const cases: ReadonlyArray<ClassificationCase> = [
    { name: "null throwable", input: null, kind: "Transport", reason: "null", retryable: true },
    { name: "undefined throwable", input: undefined, kind: "Transport", reason: "undefined", retryable: true },
    { name: "primitive throwable", input: "offline", kind: "Transport", reason: "offline", retryable: true },
    {
      name: "invalid status and message",
      input: { status: "404", message: 42 },
      kind: "Transport",
      reason: "[object Object]",
      retryable: true
    },
    {
      name: "non-array errors",
      input: { errors: {}, message: "offline" },
      kind: "Transport",
      reason: "offline",
      retryable: true
    },
    {
      name: "empty errors",
      input: { errors: [], message: "offline" },
      kind: "Transport",
      reason: "offline",
      retryable: true
    },
    {
      name: "ignored primitive entries",
      input: { errors: [null, undefined, 42, "bad"], message: "offline" },
      kind: "Transport",
      reason: "offline",
      retryable: true
    },
    {
      name: "malformed entry",
      input: { errors: [{ message: 42, type: 42 }] },
      kind: "Rejected",
      reason: "[object Object]",
      retryable: false
    },
    { name: "array entry", input: { errors: [[]] }, kind: "Transport", reason: "[object Object]", retryable: true },
    {
      name: "duplicate prose",
      input: { status: 500, message: "Branch ALREADY EXISTS" },
      kind: "AlreadyExists",
      reason: "Branch ALREADY EXISTS",
      retryable: false
    },
    {
      name: "duplicate entry overrides not found",
      input: { status: 404, errors: [{ message: "branch Already Exists", type: "NOT_FOUND" }] },
      kind: "AlreadyExists",
      reason: "branch Already Exists",
      retryable: false
    },
    {
      name: "not found entry",
      input: { errors: [{ message: "missing", type: "NOT_FOUND" }] },
      kind: "NotFound",
      reason: "missing",
      retryable: false
    },
    {
      name: "forbidden entry",
      input: { errors: [{ message: "forbidden", type: "FORBIDDEN" }] },
      kind: "Unauthorized",
      reason: "forbidden",
      retryable: false
    },
    {
      name: "unauthorized entry",
      input: { errors: [{ message: "unauthorized", type: "UNAUTHORIZED" }] },
      kind: "Unauthorized",
      reason: "unauthorized",
      retryable: false
    },
    {
      name: "rate limit entry",
      input: { errors: [{ message: "limited", type: "RATE_LIMITED" }] },
      kind: "RateLimited",
      reason: "limited",
      retryable: true
    },
    {
      name: "unclassified entry",
      input: { errors: [{ message: "invalid" }] },
      kind: "Rejected",
      reason: "invalid",
      retryable: false
    },
    {
      name: "HTTP not found",
      input: { status: 404, message: "missing" },
      kind: "NotFound",
      reason: "missing",
      retryable: false
    },
    {
      name: "HTTP unauthorized",
      input: { status: 401, message: "credentials" },
      kind: "Unauthorized",
      reason: "credentials",
      retryable: false
    },
    {
      name: "HTTP rate limited",
      input: { status: 429, message: "limited" },
      kind: "RateLimited",
      reason: "limited",
      retryable: true
    },
    {
      name: "HTTP forbidden without advice",
      input: { status: 403, message: "forbidden" },
      kind: "Unauthorized",
      reason: "forbidden",
      retryable: false
    },
    {
      name: "HTTP forbidden with advice",
      input: { status: 403, headers: R.singleton("retry-after", "2"), message: "limited" },
      kind: "RateLimited",
      reason: "limited",
      retryable: true
    },
    {
      name: "HTTP server failure",
      input: { status: 500, message: "server" },
      kind: "Transport",
      reason: "server",
      retryable: true
    },
    {
      name: "HTTP rejected",
      input: { status: 422, message: "invalid" },
      kind: "Rejected",
      reason: "invalid",
      retryable: false
    }
  ]
  for (const sample of cases) {
    it(sample.name, () => {
      const error = GitHubGraphQlError.fromThrowable("query", sample.input, 0)
      assert.strictEqual(error.kind, sample.kind)
      assert.strictEqual(error.reason, sample.reason)
      assert.strictEqual(error.message, `query failed: ${sample.reason}`)
      assert.strictEqual(error.retryable, sample.retryable)
      assert.strictEqual(error.cause, sample.input)
    })
  }

  it("preserves valid entries in order and joins their messages", () => {
    const error = GitHubGraphQlError.fromThrowable(
      "query",
      {
        errors: [null, { message: "first", type: "CUSTOM" }, { message: "second" }, { message: "third", type: 7 }]
      },
      0
    )
    assert.strictEqual(error.reason, "first; second; third")
    assert.deepStrictEqual(
      A.map(error.errors, (entry) => ({ message: entry.message, type: entry.type })),
      [
        { message: "first", type: "CUSTOM" },
        { message: "second", type: undefined },
        { message: "third", type: undefined }
      ]
    )
  })

  it("reads response headers when top-level headers are invalid", () => {
    const error = GitHubGraphQlError.fromThrowable(
      "query",
      { status: 403, headers: null, response: { headers: R.singleton("retry-after", "3") } },
      0
    )
    assert.strictEqual(error.kind, "RateLimited")
    assert.strictEqual(error.retryAfterMillis, 3000)
    const topLevel = GitHubGraphQlError.fromThrowable(
      "query",
      { status: 403, headers: R.singleton("retry-after", "2"), response: { headers: R.singleton("retry-after", "3") } },
      0
    )
    assert.strictEqual(topLevel.retryAfterMillis, 2000)
  })

  it("decode failures retain an optional cause and never retry", () => {
    const cause = { detail: "invalid payload" }
    const withCause = GitHubGraphQlError.decode("query", { reason: "bad response", cause })
    const withoutCause = GitHubGraphQlError.decode("query", { reason: "bad response" })
    assert.strictEqual(withCause.cause, cause)
    assert.strictEqual(withoutCause.cause, undefined)
    assert.strictEqual(withCause.kind, "Decode")
    assertFalse(withCause.retryable)
    assert.deepStrictEqual(withCause.errors, [])
    assert.strictEqual(withCause.message, "query failed: bad response")
  })
})

describe("GraphQLDocument coverage", () => {
  it.effect(
    "keeps metadata, defaults variables to identity and decodes the declared response",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const document = GraphQLDocument.make({
        name: "count",
        document: "query { count }",
        response: S.Struct({ count: S.FiniteFromString })
      })<{ readonly owner: string }>()
      const variables = { owner: "octocat" }
      assert.strictEqual(document.name, "count")
      assert.strictEqual(document.document, "query { count }")
      assert.strictEqual(document.encodeVariables(variables), variables)
      assert.strictEqual(document.encodeVariables, identity)
      const decoded = yield* document.decode({ count: "42" })
      assert.deepStrictEqual(decoded, { count: 42 })
      const invalid = yield* document.decode({ count: "invalid" }).pipe(Effect.mapError(S.isSchemaError), Effect.result)
      assertFailure(invalid, true)
    })
  )

  it.effect(
    "uses an explicit variable encoder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const document = GraphQLDocument.make({ name: "echo", document: "query Echo", response: S.String })<{
        readonly owner: string
      }>((variables) => ({ login: variables.owner }))
      assert.deepStrictEqual(document.encodeVariables({ owner: "octocat" }), { login: "octocat" })
      const decoded = yield* document.decode("response")
      assert.strictEqual(decoded, "response")
    })
  )

  it("retains the custom encoder and its returned reference", () => {
    const variables = { owner: "octocat" }
    const encoded = { login: "octocat" }
    const encode = (input: { readonly owner: string }) => {
      assert.strictEqual(input, variables)
      return encoded
    }
    const document = GraphQLDocument.make({ name: "echo", document: "query Echo", response: S.String })<{
      readonly owner: string
    }>(encode)
    assert.strictEqual(document.encodeVariables, encode)
    assert.strictEqual(document.encodeVariables(variables), encoded)
  })
})

describe("GraphQL throwable boundary regressions", () => {
  it("ignores arrays with named throwable, header and error-entry properties", () => {
    const samples: ReadonlyArray<{ readonly input: unknown; readonly kind: GitHubErrorKind }> = [
      { input: Object.assign([], { status: 404, message: "missing" }), kind: "Transport" },
      { input: { status: 403, headers: Object.assign([], { "retry-after": "2" }) }, kind: "Unauthorized" },
      {
        input: { status: 403, response: Object.assign([], { headers: R.singleton("retry-after", "2") }) },
        kind: "Unauthorized"
      },
      {
        input: { status: 403, response: { headers: Object.assign([], { "retry-after": "2" }) } },
        kind: "Unauthorized"
      },
      { input: { errors: [Object.assign([], { message: "missing", type: "NOT_FOUND" })] }, kind: "Transport" }
    ]
    for (const sample of samples) {
      const error = GitHubGraphQlError.fromThrowable("arrays", sample.input, 0)
      assert.strictEqual(error.kind, sample.kind)
      assert.strictEqual(error.retryAfterMillis, undefined)
      assert.deepStrictEqual(error.errors, [])
      assert.strictEqual(error.cause, sample.input)
    }
  })

  it("retains ordinary object errors and headers", () => {
    const original = {
      errors: [{ message: "limited", type: "RATE_LIMITED" }],
      headers: R.singleton("retry-after", "2")
    }
    const error = GitHubGraphQlError.fromThrowable("objects", original, 0)
    assert.strictEqual(error.kind, "RateLimited")
    assert.strictEqual(error.reason, "limited")
    assertSome(firstEntry(error).pipe(O.map((entry) => entry.type)), "RATE_LIMITED")
    assert.strictEqual(error.retryAfterMillis, 2000)
    assert.strictEqual(error.cause, original)
  })

  it("keeps an uncoercible throwable in the typed channel", () => {
    const original = { toString: null }
    const error = GitHubGraphQlError.fromThrowable("coercion", original, 0)
    assert.strictEqual(error.kind, "Transport")
    assert.strictEqual(error.reason, "Unable to describe GitHub GraphQL failure")
    assert.strictEqual(error.cause, original)
  })

  it("keeps an uncoercible entry in the typed channel", () => {
    const original = { errors: [{ message: 42, toString: null }] }
    const error = GitHubGraphQlError.fromThrowable("coercion", original, 0)
    assert.strictEqual(error.kind, "Rejected")
    assert.strictEqual(error.reason, "Unable to describe GitHub GraphQL failure")
    assert.strictEqual(error.cause, original)
    assertSome(firstEntry(error).pipe(O.map((entry) => entry.message)), error.reason)
  })

  it("preserves successful custom coercion descriptions", () => {
    const original = { toString: () => "offline" }
    const error = GitHubGraphQlError.fromThrowable("coercion", original, 0)
    assert.strictEqual(error.reason, "offline")
    assert.strictEqual(error.cause, original)
    const withEntry = { errors: [{ message: 42, toString: () => "entry detail" }] }
    const entryError = GitHubGraphQlError.fromThrowable("coercion", withEntry, 0)
    assert.strictEqual(entryError.reason, "entry detail")
    assertSome(firstEntry(entryError).pipe(O.map((entry) => entry.message)), "entry detail")
    assert.strictEqual(entryError.cause, withEntry)
  })
})
