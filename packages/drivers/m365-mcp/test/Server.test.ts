/**
 * The read-only Microsoft 365 server: its schemas' wire shapes, its tool list, a call through the mounted toolkit,
 * a conversation over stdio through the production server layer, and the conformance suite of the protocol version it pins.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as Tool from "effect/ai/Tool"

import { M365ToolkitHandlersLive } from "@beep/m365-mcp/M365Handlers"
import { M365ToolError, M365Toolkit } from "@beep/m365-mcp/M365Tools"
import {
  M365McpRegistrationsLive,
  M365McpServerConfig,
  M365_MCP_INSTRUCTIONS,
  makeServerLayer
} from "@beep/m365-mcp/Server"
import { JsonRpcMessage, withRequestMetadata } from "@beep/mcp-kit/client"
import type { StdioHost } from "@beep/mcp-kit/test/ConformanceTestKit"
import { conformance2026, withStdioServer } from "@beep/mcp-kit/test/ConformanceTestKit"

import { DriveId, ReadOnlyM365Layer, SiteId, site } from "./support/ReadOnlyM365.ts"
import { fcRuns } from "./support/fcRuns.ts"

const testConfig = M365McpServerConfig.make({ name: "beep-m365-test", version: "0.0.0" })

describe("M365 MCP server", () => {
  it.effect(
    "keeps encoded schema wire shapes byte-identical",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const failure = M365ToolError.make({
        message: "Microsoft 365 listDrives failed: Throttled",
        operation: "listDrives",
        reason: O.some("Throttled"),
        retryable: true,
        toolName: "m365_list_drives"
      })
      const failureWithoutReason = M365ToolError.make({
        message: "Microsoft 365 getSite failed",
        operation: "getSite",
        retryable: false,
        toolName: "m365_get_site"
      })

      const failureEncoded = yield* M365ToolError.encodeEffect(failure)
      const failureWithoutReasonEncoded = yield* M365ToolError.encodeEffect(failureWithoutReason)
      const configEncoded = yield* M365McpServerConfig.encodeEffect(testConfig)

      assert.deepStrictEqual(failureEncoded, {
        message: "Microsoft 365 listDrives failed: Throttled",
        operation: "listDrives",
        reason: "Throttled",
        retryable: true,
        toolName: "m365_list_drives"
      })
      assert.deepStrictEqual(failureWithoutReasonEncoded, {
        message: "Microsoft 365 getSite failed",
        operation: "getSite",
        retryable: false,
        toolName: "m365_get_site"
      })
      assert.deepStrictEqual(configEncoded, {
        name: "beep-m365-test",
        version: "0.0.0"
      })
    })
  )

  it.effect.prop(
    "round-trips the tool failure and the server config through their encoded shape",
    [Arbitrary.schema(M365ToolError), Arbitrary.schema(M365McpServerConfig)],
    Effect.fnUntraced(function* ([failure, config]): Effect.fn.Return<void, S.SchemaError> {
      const failureEncoded = yield* M365ToolError.encodeEffect(failure)
      const failureDecoded = yield* M365ToolError.decodeEffect(failureEncoded)
      const configEncoded = yield* M365McpServerConfig.encodeEffect(config)
      const configDecoded = yield* M365McpServerConfig.decodeEffect(configEncoded)
      assert.isTrue(M365ToolError.equivalence(failureDecoded, failure))
      assert.isTrue(M365McpServerConfig.equivalence(configDecoded, config))
    }),
    { arbitrary: fcRuns(50) }
  )

  it("exposes the supported read-only Microsoft 365 tools", () => {
    assert.deepStrictEqual(pipe(R.keys(M365Toolkit.tools), A.sort(Order.String)), [
      "m365_delta_drive_items",
      "m365_download_drive_item_content",
      "m365_get_event",
      "m365_get_list_item",
      "m365_get_message",
      "m365_get_site",
      "m365_list_drive_item_versions",
      "m365_list_drives",
      "m365_list_events",
      "m365_list_messages",
      "m365_list_sites"
    ])
  })

  it.layer(M365ToolkitHandlersLive.pipe(Layer.provide(ReadOnlyM365Layer)))("via the mounted toolkit", (it) => {
    it.effect(
      "returns driver results through toolkit handlers",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Tool.HandlersFor<typeof M365Toolkit.tools>> {
        const toolkit = yield* M365Toolkit
        const stream = yield* toolkit.handle("m365_get_site", { siteId: SiteId })
        const collected = yield* Stream.runCollect(stream)
        const first = yield* Effect.fromOption(A.head(collected))

        assert.isFalse(first.isFailure)
        assert.deepStrictEqual(first.result, site)
      })
    )
  })

  it.effect("serves server/discover, tools/list and tools/call over stdio through the production layer", () =>
    withStdioServer(makeServerLayer(testConfig).pipe(Layer.provide(ReadOnlyM365Layer)))(
      Effect.fnUntraced(function* (io: StdioHost): Effect.fn.Return<void, never, Scope.Scope> {
        yield* io.sendMessage(
          JsonRpcMessage.make({ id: 1, method: "server/discover", params: withRequestMetadata({}, io.metadata) })
        )
        const discovered = yield* io.nextLine
        yield* io.sendMessage(
          JsonRpcMessage.make({ id: 2, method: "tools/list", params: withRequestMetadata({}, io.metadata) })
        )
        const listed = yield* io.nextLine
        yield* io.sendMessage(
          JsonRpcMessage.make({
            id: 3,
            method: "tools/call",
            params: withRequestMetadata({ name: "m365_list_drives", arguments: {} }, io.metadata)
          })
        )
        const called = yield* io.nextLine

        assert.isTrue(Str.includes(`"id":1`)(discovered), discovered)
        assert.isTrue(Str.includes(`"id":2`)(listed), listed)
        assert.isTrue(Str.includes("m365_list_drives")(listed), listed)
        assert.isTrue(Str.includes(`"id":3`)(called), called)
        assert.isTrue(Str.includes(DriveId)(called), called)
      })
    ).pipe(Effect.scoped)
  )
})

conformance2026({
  name: "beep-m365-test",
  version: "0.0.0",
  instructions: M365_MCP_INSTRUCTIONS,
  registrations: M365McpRegistrationsLive.pipe(Layer.provide(ReadOnlyM365Layer)),
  tool: {
    name: "m365_get_site",
    arguments: { siteId: SiteId },
    invalidArguments: { siteId: 1 }
  }
})
