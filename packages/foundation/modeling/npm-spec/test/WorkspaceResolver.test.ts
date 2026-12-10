import { assert, describe, it, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { WorkspaceResolverShape } from "@beep/npm-spec/WorkspaceResolver"
import { DependencyResolutionError, WorkspaceResolver } from "@beep/npm-spec/WorkspaceResolver"

import { deliberatelyInvalid } from "./support/deliberatelyInvalid.ts"

describe("WorkspaceResolver", () => {
  layer(WorkspaceResolver.noop, { timeout: "30 seconds" })("no-op default layer", (it) => {
    it.effect(
      "versionOf returns none",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, DependencyResolutionError, WorkspaceResolver> {
        const resolver = yield* WorkspaceResolver
        const version = yield* resolver.versionOf("@effected/semver")
        assertNone(version)
      })
    )
  })

  describe("a stub over a fixed workspace map proves the contract implementable and threads packageName", () => {
    const versions = HashMap.make(["@effected/semver", "0.1.0"], ["@effected/jsonc", "0.2.0"])
    const versionOf: WorkspaceResolverShape["versionOf"] = (packageName) =>
      Effect.succeed(HashMap.get(versions, packageName)).pipe(Effect.withSpan("WorkspaceResolver.versionOf"))
    const StubWorkspaceResolver = Layer.succeed(WorkspaceResolver, WorkspaceResolver.of({ versionOf }))

    layer(StubWorkspaceResolver)((it) => {
      it.effect(
        "resolves a known workspace package",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, DependencyResolutionError, WorkspaceResolver> {
          const resolver = yield* WorkspaceResolver
          const version = yield* resolver.versionOf("@effected/semver")
          assertSome(version, "0.1.0")
        })
      )

      it.effect(
        "returns none for an unknown workspace package",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, DependencyResolutionError, WorkspaceResolver> {
          const resolver = yield* WorkspaceResolver
          const version = yield* resolver.versionOf("@effected/nope")
          assertNone(version)
        })
      )
    })
  })

  describe("DependencyResolutionError", () => {
    it("preserves a structured cause and renders its message", () => {
      const cause = { kind: "missing" as const, packageName: "@effected/semver" }
      const error = DependencyResolutionError.make({ specifier: "workspace:*", cause })

      assert.instanceOf(error, DependencyResolutionError)
      assert.strictEqual(error.specifier, "workspace:*")
      assert.deepStrictEqual(error.cause, cause, "cause is kept structured, not folded into a string")
      assert.strictEqual(typeof error.message, "string")
      assert.match(error.message, /workspace:\*/)
      assert.isTrue(error instanceof Error)
    })

    it.effect(
      "encodes the originating cause stack",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const cause = new Error("catalog not found")
        const stack = cause.stack
        if (stack === undefined) assert.fail("expected the originating Error stack")
        const encoded = yield* DependencyResolutionError.encodeEffect(
          DependencyResolutionError.make({ specifier: "catalog:", cause })
        )
        assert.deepStrictEqual(encoded.cause, { name: cause.name, message: cause.message, stack })
      })
    )

    it("preserves an Error cause without stringifying it", () => {
      const cause = new Error("catalog not found")
      const error = DependencyResolutionError.make({ specifier: "catalog:", cause })

      assert.strictEqual(error.cause, cause)
      assert.isTrue(error.cause instanceof Error)
      if (!(error.cause instanceof Error)) assert.fail("expected an Error cause")
      assert.strictEqual(error.cause.message, "catalog not found")
    })

    it.effect(
      "fails an effect through the typed error channel",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const result = yield* DependencyResolutionError.make({ specifier: "catalog:", cause: "unresolved" }).pipe(
          Effect.fail,
          Effect.flip
        )
        assert.instanceOf(result, DependencyResolutionError)
        assert.strictEqual(result.cause, "unresolved")
      })
    )

    it("defaults reason to Mechanism, so existing call sites keep their meaning", () => {
      const error = DependencyResolutionError.make({ specifier: "catalog:", cause: new Error("boom") })
      assert.strictEqual(error.reason, "Mechanism")
      assert.strictEqual(error.message, 'Failed to resolve dependency specifier "catalog:"')
    })

    it("a NoVersion failure carries the reason, no cause, and says so in its message", () => {
      const error = DependencyResolutionError.make({
        specifier: "workspace:@x/bare",
        reason: "NoVersion",
        cause: undefined
      })
      assert.strictEqual(error.reason, "NoVersion")
      assert.isUndefined(error.cause)
      assert.strictEqual(
        error.message,
        'Failed to resolve dependency specifier "workspace:@x/bare": the workspace member declares no version'
      )
    })

    it("rejects a reason outside the literal union", () => {
      assert.throws(() =>
        DependencyResolutionError.make({
          specifier: "workspace:x",
          reason: deliberatelyInvalid<"Mechanism" | "NoVersion">("bogus"),
          cause: undefined
        })
      )
    })

    it.effect(
      "the decoder also rejects a reason outside the literal union",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const encoded = yield* DependencyResolutionError.encodeEffect(
          DependencyResolutionError.make({ specifier: "workspace:x", cause: undefined })
        )
        assert.throws(() =>
          Result.getOrThrow(DependencyResolutionError.decodeUnknownResult({ ...encoded, reason: "bogus" }))
        )
      })
    )

    it.effect(
      "decodes an error encoded before reason existed as a Mechanism failure",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const encoded = yield* DependencyResolutionError.encodeEffect(
          DependencyResolutionError.make({ specifier: "catalog:", cause: "unresolved" })
        )
        const decoded = Result.getOrThrow(DependencyResolutionError.decodeResult(Struct.omit(encoded, ["reason"])))
        assert.strictEqual(decoded.reason, "Mechanism")
      })
    )
  })
})

describe("DependencyResolutionError properties", () => {
  it.effect.prop(
    "a NoVersion error round-trips through its encoded form",
    [S.String],
    Effect.fnUntraced(function* ([specifier]): Effect.fn.Return<void, S.SchemaError> {
      const error = DependencyResolutionError.make({ specifier, reason: "NoVersion", cause: undefined })
      const encoded = yield* DependencyResolutionError.encodeEffect(error)
      const decoded = yield* DependencyResolutionError.decodeEffect(encoded)
      assert.strictEqual(decoded.specifier, specifier)
      assert.strictEqual(decoded.reason, "NoVersion")
    })
  )
})
