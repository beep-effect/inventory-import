/**
 * A `hard`-gated fixture toolkit vanishes from composition when its env key is
 * absent, and mounts when present.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as McpSchema from "effect/ai/McpSchema"
import * as McpServer from "effect/ai/McpServer"
import * as Tool from "effect/ai/Tool"
import * as Toolkit from "effect/ai/Toolkit"

import { SourceAuthRegistration } from "@beep/mcp-kit/SourceAuth"
import { composeGatedLayers, gatedLayer } from "@beep/mcp-kit/ToolkitComposition"

import { StubMcpClientLayer } from "./fixtures/McpClient.ts"

const HardTool = Tool.make("hard_source_tool", {
  description: "Fixture hard-gated tool.",
  success: S.String
})

const HardToolkit = Toolkit.make(HardTool)

const hardRegistration = SourceAuthRegistration.make({
  name: "Hard Fixture Source",
  envVar: "MCP_KIT_TEST_HARD_KEY",
  gate: "hard"
})

const buildComposedFixture = (env: Record<string, string>) => {
  const acquisitions = Ref.makeUnsafe(0)
  const executions = Ref.makeUnsafe(0)
  const handlers = HardToolkit.toLayer({
    hard_source_tool: () => Ref.update(executions, (count) => count + 1).pipe(Effect.as("ok"))
  })
  const hardSourceLayer = Layer.unwrap(
    Ref.update(acquisitions, (count) => count + 1).pipe(
      Effect.as(McpServer.toolkit(HardToolkit).pipe(Layer.provide(handlers)))
    )
  )
  return {
    acquisitions,
    executions,
    layer: composeGatedLayers(gatedLayer(hardRegistration, hardSourceLayer)).pipe(
      Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(env))),
      Layer.provideMerge(Layer.mergeAll(McpServer.McpServer.layer, StubMcpClientLayer))
    )
  }
}

const callHardTool = McpServer.McpServer.pipe(
  Effect.flatMap((server) => server.callTool({ arguments: {}, name: "hard_source_tool" })),
  Effect.result
)

const isHardTool = (registered: McpServer.McpServer["Service"]["tools"][number]): boolean =>
  registered.tool.name === "hard_source_tool"

describe("composeGatedLayers (hard gate)", () => {
  const absent = buildComposedFixture({})
  const present = buildComposedFixture({ MCP_KIT_TEST_HARD_KEY: "fixture-secret" })

  it.layer(absent.layer, { timeout: "5 seconds" })("when the credential is absent", (it) => {
    it.effect(
      "vanishes the hard-gated source from composition",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, McpServer.McpServer | McpSchema.McpServerClient> {
        const server = yield* McpServer.McpServer
        assert.isFalse(A.some(server.tools, isHardTool))
        const result = yield* callHardTool
        assert.strictEqual(yield* Ref.get(absent.acquisitions), 0)
        assert.strictEqual(yield* Ref.get(absent.executions), 0)
        assertFailure(
          Result.mapError(result, (error) => ({ code: error.code, message: error.message })),
          { code: McpSchema.INVALID_PARAMS_ERROR_CODE, message: "Tool 'hard_source_tool' not found" }
        )
      })
    )
  })

  it.layer(present.layer, { timeout: "5 seconds" })("when the credential is present", (it) => {
    it.effect(
      "mounts the hard-gated source",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, McpServer.McpServer | McpSchema.McpServerClient> {
        const server = yield* McpServer.McpServer
        assert.isTrue(
          A.some(server.tools, isHardTool),
          "composeGatedLayers decides while it builds, so the ConfigProvider is provided upstream, not merged"
        )
        assert.strictEqual(yield* Ref.get(present.acquisitions), 1)
        assert.strictEqual(yield* Ref.get(present.executions), 0)
        const result = yield* callHardTool
        assert.strictEqual(yield* Ref.get(present.executions), 1)
        assertSuccess(
          Result.map(result, (value) => value.isError),
          false
        )
      })
    )
  })
})
