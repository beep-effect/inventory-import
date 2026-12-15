import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { GitHubGraphQlError, GraphQLDocument, GraphQLErrorEntry } from "@beep/github/GraphQL"
import { roundTrips } from "@beep/schema-tests/RoundTrips"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../src/internal/identity.ts"
import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("GraphQL schema property floor", () => {
  roundTrips({ name: "GraphQLErrorEntry", schema: GraphQLErrorEntry })
  roundTrips({ name: "GitHubGraphQlError", schema: GitHubGraphQlError })
})

class GraphQLPropertyThrown extends S.Opaque<GraphQLPropertyThrown, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.optionalKey(S.Literals([200, 401, 403, 404, 422, 429, 500])),
    message: S.String,
    errors: S.Array(GraphQLErrorEntry),
    headers: S.optionalKey(S.Struct({ "retry-after": S.Int.check(S.isBetween({ minimum: 0, maximum: 600 })) }))
  }).pipe(
    $I.annotate("GraphQLPropertyThrown", { description: "A throwable shaped as octokit's GraphQL failures are." })
  )
) {}

const GraphQLPropertyThrownJson = S.fromJsonString(GraphQLPropertyThrown).pipe(
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
)

describe("GraphQL throwable properties", () => {
  it.effect.prop(
    "throwable parsing preserves classification and ordered errors through JSON and normalization",
    [Arbitrary.schema(GraphQLPropertyThrown)],
    Effect.fnUntraced(function* ([input]): Effect.fn.Return<void, S.SchemaError> {
      const parsed = GitHubGraphQlError.fromThrowable("query", input, 0)
      const canonical = GraphQLPropertyThrown.make(
        Struct.assign(input, { message: parsed.reason, errors: parsed.errors })
      )
      const normalized = GitHubGraphQlError.fromThrowable("query", canonical, 0)
      const text = yield* GraphQLPropertyThrownJson.encodeEffect(canonical)
      const fromJson = yield* GraphQLPropertyThrownJson.decodeEffect(text)
      const reparsed = GitHubGraphQlError.fromThrowable("query", fromJson, 0)
      for (const error of [normalized, reparsed]) {
        assert.strictEqual(error.kind, parsed.kind)
        assert.strictEqual(error.reason, parsed.reason)
        assert.strictEqual(error.message, parsed.message)
        assert.strictEqual(error.retryable, parsed.retryable)
        assert.strictEqual(error.retryAfterMillis, parsed.retryAfterMillis)
        assert.deepStrictEqual(error.errors, parsed.errors)
      }
      assert.deepStrictEqual(parsed.errors, input.errors)
    }),
    runs
  )
})

class GraphQLPropertyCount extends S.Opaque<GraphQLPropertyCount, { readonly brand: unique symbol }>()(
  S.Struct({ count: S.FiniteFromString, label: S.String }).pipe(
    $I.annotate("GraphQLPropertyCount", { description: "A response whose count travels as text." })
  )
) {
  static readonly encodeEffect = S.encodeEffect(GraphQLPropertyCount)
  static readonly equivalence = S.toEquivalence(GraphQLPropertyCount)
}

const GraphQLPropertyCountWire = GraphQLPropertyCount.pipe(
  S.toEncoded,
  S.fromJsonString,
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
)

const CountDocument = GraphQLDocument.make({ name: "count", document: "query Count", response: GraphQLPropertyCount })<{
  readonly owner: string
}>()

describe("GraphQLDocument properties", () => {
  it.effect.prop(
    "document decoding preserves a nonidentity codec's response through encode and JSON",
    [Arbitrary.schema(GraphQLPropertyCount)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* GraphQLPropertyCount.encodeEffect(value)
      const parsed = yield* CountDocument.decode(encoded)
      assertTrue(GraphQLPropertyCount.equivalence(parsed, value))
      const reencoded = yield* GraphQLPropertyCount.encodeEffect(GraphQLPropertyCount.make(parsed))
      const text = yield* GraphQLPropertyCountWire.encodeEffect(reencoded)
      const wire = yield* GraphQLPropertyCountWire.decodeEffect(text)
      const decoded = yield* CountDocument.decode(wire)
      assert.deepStrictEqual(decoded, parsed)
    }),
    runs
  )
})

class GraphQLPropertyVariables extends S.Opaque<GraphQLPropertyVariables, { readonly brand: unique symbol }>()(
  S.Struct({ owner: S.String }).pipe(
    $I.annotate("GraphQLPropertyVariables", { description: "The variables of an owner query." })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(GraphQLPropertyVariables)
}

const trimmed = (text: string): string => pipe(text, Str.replace(/^\s+|\s+$/g, ""))

describe("GraphQLDocument variable properties", () => {
  it.effect.prop(
    "document variable encoding is identity by default and custom normalization is idempotent",
    [Arbitrary.schema(GraphQLPropertyVariables)],
    Effect.fnUntraced(function* ([variables]): Effect.fn.Return<void, S.SchemaError> {
      assert.strictEqual<unknown>(CountDocument.encodeVariables(variables), variables)
      const custom = GraphQLDocument.make({ name: "owner", document: "query Owner", response: S.String })<{
        readonly owner: string
      }>((input) => ({ owner: trimmed(input.owner) }))
      const encoded = custom.encodeVariables(variables)
      assert.deepStrictEqual(encoded, { owner: trimmed(variables.owner) })
      const again = yield* GraphQLPropertyVariables.decodeUnknownEffect(encoded)
      assert.deepStrictEqual(custom.encodeVariables(again), encoded)
    }),
    runs
  )
})
