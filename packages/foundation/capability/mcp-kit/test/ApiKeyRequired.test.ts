/**
 * The `api_key_required` envelope: a soft-gated tool degrades to a non-error
 * result carrying the envelope, and the envelope's schemas round-trip.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as McpSchema from "effect/ai/McpSchema"
import * as McpServer from "effect/ai/McpServer"
import * as Tool from "effect/ai/Tool"
import * as Toolkit from "effect/ai/Toolkit"

import { ApiKeyRequiredFailure, apiKeyRequiredFailure } from "@beep/mcp-kit/ApiKeyRequired"
import { sanitizedToolkit } from "@beep/mcp-kit/SanitizedSpan"
import { resolveSourceCredential, SourceAuthRegistration } from "@beep/mcp-kit/SourceAuth"
import { withJsonText } from "@beep/schema/Wire"

import { FixtureConfigUnreadable } from "./fixtures/FixtureHost.ts"
import { StubMcpClientLayer } from "./fixtures/McpClient.ts"
import { assertSchemaRoundTrip } from "./support/SchemaRoundTrip.ts"
import { firstText } from "./support/ToolText.ts"
import { fcRuns } from "./support/fcRuns.ts"

const softRegistration = SourceAuthRegistration.make({
  name: "Soft Fixture Source",
  envVar: "MCP_KIT_TEST_SOFT_KEY",
  gate: "soft"
})

const SoftTool = Tool.make("soft_source_tool", {
  description: "Fixture soft-gated tool that degrades at call time.",
  failure: ApiKeyRequiredFailure,
  failureMode: "return",
  success: S.String
})

const SoftToolkit = Toolkit.make(SoftTool)

const SoftToolkitHandlersLive = SoftToolkit.toLayer({
  soft_source_tool: Effect.fn("soft_source_tool")(function* (): Effect.fn.Return<string, ApiKeyRequiredFailure> {
    const credential = yield* resolveSourceCredential(softRegistration).pipe(
      Effect.catch((cause) => Effect.die(FixtureConfigUnreadable.make({ cause })))
    )
    return yield* O.match(credential, {
      onNone: () => Effect.fail(apiKeyRequiredFailure({ registration: softRegistration, tool: "soft_source_tool" })),
      onSome: () => Effect.succeed("ok")
    })
  })
})

const softSourceLayer = sanitizedToolkit(SoftToolkit).pipe(Layer.provide(SoftToolkitHandlersLive))

const layerWithSiblingConfig = (env: Record<string, string>) =>
  Layer.mergeAll(
    McpServer.McpServer.layer,
    softSourceLayer,
    StubMcpClientLayer,
    ConfigProvider.layer(ConfigProvider.fromUnknown(env))
  )

describe("api_key_required envelope", () => {
  it.layer(layerWithSiblingConfig({}), { timeout: "5 seconds" })("when the credential is absent", (it) => {
    it.effect(
      "api_key_required stays a non-error result with the envelope mirrored into content[].text",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, McpServer.McpServer | McpSchema.McpServerClient> {
        const server = yield* McpServer.McpServer
        const result = yield* server.callTool({ arguments: {}, name: "soft_source_tool" })

        assert.isFalse(result.isError)
        assert.isAtLeast(result.content.length, 1)

        const text = yield* firstText(result)
        const envelope = yield* ApiKeyRequiredFailure.pipe(withJsonText).FromJson.decodeEffect(text)

        assert.strictEqual(envelope.error, "api_key_required")
        assert.strictEqual(envelope.tool, "soft_source_tool")
        assert.strictEqual(envelope.envVar, "MCP_KIT_TEST_SOFT_KEY")
      })
    )
  })

  it.layer(layerWithSiblingConfig({ MCP_KIT_TEST_SOFT_KEY: "fixture-secret" }), { timeout: "5 seconds" })(
    "when the credential is present",
    (it) => {
      it.effect(
        "stays registered and succeeds normally",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          unknown,
          McpServer.McpServer | McpSchema.McpServerClient
        > {
          const server = yield* McpServer.McpServer
          const result = yield* server.callTool({ arguments: {}, name: "soft_source_tool" })

          assert.isFalse(result.isError)
          const text = yield* firstText(result)
          const decoded = yield* S.String.pipe(withJsonText).FromJson.decodeEffect(text)
          assert.strictEqual(
            decoded,
            "ok",
            "the credential is read per tool call, so the sibling ConfigProvider is already ambient"
          )
        })
      )
    }
  )
})

describe("schema parity laws", () => {
  it("round-trips SourceAuthRegistration with schema-owned signupUrl defaults", () => {
    assertNone(SourceAuthRegistration.make({ name: "No Signup", envVar: "NO_SIGNUP", gate: "none" }).signupUrl)
  })

  it.effect.prop(
    "round-trips schema-derived SourceAuthRegistration values",
    [Arbitrary.schema(SourceAuthRegistration)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      yield* assertSchemaRoundTrip({ schema: SourceAuthRegistration, value })
    }),
    { arbitrary: fcRuns(50) }
  )

  it("round-trips ApiKeyRequiredFailure with the tag default owned by the schema", () => {
    assert.strictEqual(
      ApiKeyRequiredFailure.forTool({ registration: softRegistration, tool: "soft_source_tool" }).error,
      "api_key_required"
    )
  })

  it.effect.prop(
    "round-trips schema-derived ApiKeyRequiredFailure values",
    [Arbitrary.schema(ApiKeyRequiredFailure)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      yield* assertSchemaRoundTrip({ schema: ApiKeyRequiredFailure, value })
    }),
    { arbitrary: fcRuns(50) }
  )
})
