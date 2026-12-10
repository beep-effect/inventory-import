import { assert, describe, it } from "@effect/vitest"
import { assertDefined, assertNone, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { DependencyResolutionError, WorkspaceResolver } from "@beep/npm-spec/WorkspaceResolver"

import { defaultRuns } from "./support/fcRuns.ts"

describe("WorkspaceResolver property floor", () => {
  it.effect.prop(
    "DependencyResolutionError: decoding an encoded error succeeds and preserves its value",
    [Arbitrary.schema(DependencyResolutionError)],
    Effect.fnUntraced(function* ([error]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* DependencyResolutionError.encodeEffect(error)
      const decoded = yield* DependencyResolutionError.decodeEffect(encoded)
      assertTrue(DependencyResolutionError.equivalence(decoded, error))
      const reencoded = yield* DependencyResolutionError.encodeEffect(decoded)
      assert.deepStrictEqual(reencoded, encoded)
      assert.strictEqual(decoded.message, error.message)
    }),
    defaultRuns
  )

  it.effect.prop(
    "encoding an originating Error preserves its name, message and stack",
    [Arbitrary.schema(S.String), Arbitrary.schema(S.String)],
    Effect.fnUntraced(function* ([specifier, message]): Effect.fn.Return<void, S.SchemaError> {
      const cause = new Error(message)
      const stack = cause.stack
      assertDefined(stack)
      const error = DependencyResolutionError.make({ specifier, cause })
      const encoded = yield* DependencyResolutionError.encodeEffect(error)
      assert.strictEqual(error.cause, cause)
      assert.deepStrictEqual(encoded.cause, { name: cause.name, message, stack })
      const decoded = yield* DependencyResolutionError.decodeEffect(encoded)
      const reencoded = yield* DependencyResolutionError.encodeEffect(decoded)
      assert.deepStrictEqual(reencoded, encoded)
      assert.strictEqual(decoded.specifier, specifier)
      assert.strictEqual(decoded.reason, "Mechanism")
    }),
    defaultRuns
  )

  it.effect.prop(
    "legacy wire errors default to Mechanism and keep the specifier and structured cause",
    [Arbitrary.schema(S.String), Arbitrary.schema(S.Json)],
    Effect.fnUntraced(function* ([specifier, cause]): Effect.fn.Return<void, S.SchemaError> {
      const normalizedCause = yield* S.encodeEffect(S.fromJsonString(S.Json))(cause).pipe(
        Effect.flatMap(S.decodeEffect(S.fromJsonString(S.Json)))
      )
      const encoded = yield* DependencyResolutionError.encodeEffect(
        DependencyResolutionError.make({ specifier, cause })
      )
      const legacyWire = Struct.omit(encoded, ["reason"])
      const decoded = yield* DependencyResolutionError.decodeEffect(legacyWire)
      assert.strictEqual(decoded.reason, "Mechanism")
      assert.strictEqual(decoded.specifier, specifier)
      assert.deepStrictEqual(decoded.cause, encoded.cause)
      assert.deepStrictEqual(decoded.cause, normalizedCause)
      assert.strictEqual(decoded.message, `Failed to resolve dependency specifier "${specifier}"`)
    }),
    defaultRuns
  )

  it.layer(WorkspaceResolver.noop, { timeout: "30 seconds" })("no-op resolver", (it) => {
    it.effect.prop(
      "every package name resolves successfully to None on repeated calls",
      [Arbitrary.schema(S.String)],
      Effect.fnUntraced(function* ([packageName]): Effect.fn.Return<
        void,
        DependencyResolutionError,
        WorkspaceResolver
      > {
        const resolver = yield* WorkspaceResolver
        const first = yield* resolver.versionOf(packageName)
        const second = yield* resolver.versionOf(packageName)
        assertNone(first)
        assertNone(second)
      }),
      defaultRuns
    )
  })
})
