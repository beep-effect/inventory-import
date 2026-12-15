/**
 * Dispatch anchor semantics: absent by default, carried unchanged when host
 * composition provides it for a dispatch, never captured from the layer-build
 * context.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as McpSchema from "effect/ai/McpSchema"
import * as McpServer from "effect/ai/McpServer"

import { CurrentMcpDispatchAnchor, McpCallerIdentity, McpDispatchAnchor } from "@beep/mcp-kit/McpCaller"

import { FixtureRegistrationsLive } from "./fixtures/FixtureHost.ts"
import { StubMcpClientLayer } from "./fixtures/McpClient.ts"
import { firstJson } from "./support/ToolText.ts"

const fullLayer = FixtureRegistrationsLive.pipe(
  Layer.provideMerge(Layer.mergeAll(McpServer.McpServer.layer, StubMcpClientLayer))
)

type DispatchError = McpSchema.McpErrorBase | McpSchema.InternalError | McpSchema.InvalidParams

type ReportError = DispatchError | Cause.NoSuchElementError | S.SchemaError

const reportAnchor = (dispatch: {
  readonly server: McpServer.McpServer["Service"]
}): Effect.Effect<McpSchema.CallToolResult, DispatchError, McpSchema.McpServerClient> =>
  dispatch.server.callTool({ name: "anchor_report", arguments: {} })

describe("dispatch anchor", () => {
  it.effect(
    "is absent by default",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const anchor = yield* CurrentMcpDispatchAnchor
      assertNone(anchor)
    })
  )

  it.effect(
    "brands a non-empty string and rejects an empty one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decodedAnchor = yield* S.decodeEffect(McpDispatchAnchor)("launch:abc")
      assert.strictEqual(decodedAnchor, "launch:abc")
      const refused = yield* Effect.isFailure(S.decodeEffect(McpDispatchAnchor)(""))
      assert.isTrue(refused)
    })
  )

  it.layer(fullLayer, { timeout: "5 seconds" })("through sanitized dispatch", (it) => {
    it.effect(
      "dispatch anchor is absent unless provided",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ReportError,
        McpServer.McpServer | McpSchema.McpServerClient
      > {
        const server = yield* McpServer.McpServer
        const result = yield* reportAnchor({ server })
        const reported = yield* firstJson(result)
        assert.strictEqual(reported, "anchor=none")
      })
    )

    it.effect(
      "carries an anchor provided for the dispatch",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ReportError,
        McpServer.McpServer | McpSchema.McpServerClient
      > {
        const server = yield* McpServer.McpServer
        const result = yield* reportAnchor({ server }).pipe(
          Effect.provideService(CurrentMcpDispatchAnchor, McpDispatchAnchor.makeOption("anchor-under-test"))
        )
        const reported = yield* firstJson(result)
        assert.strictEqual(reported, "anchor-under-test")
      })
    )
  })

  it.layer(
    FixtureRegistrationsLive.pipe(
      Layer.provideMerge(Layer.mergeAll(McpServer.McpServer.layer, StubMcpClientLayer)),
      Layer.provide(
        Layer.succeedContext(
          Context.make(CurrentMcpDispatchAnchor, O.some(McpDispatchAnchor.make("captured-at-build")))
        )
      )
    ),
    { timeout: "5 seconds" }
  )("with an anchor in the layer-build context", (it) => {
    it.effect(
      "does not leak a build-time anchor into a dispatch",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ReportError,
        McpServer.McpServer | McpSchema.McpServerClient
      > {
        const server = yield* McpServer.McpServer
        const result = yield* reportAnchor({ server })
        const reported = yield* firstJson(result)
        assert.strictEqual(reported, "anchor=none")
      })
    )
  })
})

describe("McpCallerIdentity", () => {
  it("defaults sessionId to None", () => {
    const identity = McpCallerIdentity.make({ clientId: S.Natural.make(3) })
    assertNone(identity.sessionId)
  })
})
