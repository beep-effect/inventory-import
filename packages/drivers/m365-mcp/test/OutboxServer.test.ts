/**
 * The outbox server: its tool names and hints, its instructions, a client's initialize handshake on both servers,
 * and the conformance suite of the protocol version it pins.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import type * as Stdio from "effect/Stdio"
import * as Str from "effect/String"
import * as Tool from "effect/ai/Tool"

import { M365Toolkit } from "@beep/m365-mcp/M365Tools"
import {
  M365_OUTBOX_MCP_INSTRUCTIONS,
  makeOutboxRegistrations,
  makeOutboxServerLayer
} from "@beep/m365-mcp/OutboxServer"
import { OutboxToolkit } from "@beep/m365-mcp/OutboxTools"
import { M365McpServerConfig, M365_MCP_INSTRUCTIONS, makeServerLayer } from "@beep/m365-mcp/Server"
import { JsonRpcMessage } from "@beep/mcp-kit/client"
import type { StdioHost } from "@beep/mcp-kit/test/ConformanceTestKit"
import { conformance2026, withStdioServer } from "@beep/mcp-kit/test/ConformanceTestKit"

import { DRAFT_ID, OutboxWorldServices, SETTINGS } from "./support/OutboxWorld.ts"

const OUTBOX_TOOL_NAMES = [
  "m365_outbox_check_drafts",
  "m365_outbox_create_draft",
  "m365_outbox_create_event",
  "m365_outbox_delete_draft",
  "m365_outbox_get_draft",
  "m365_outbox_send_draft",
  "m365_outbox_update_event"
]

const READ_ONLY_TOOL_NAMES = [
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
]

const sortedNames = (tools: R.ReadonlyRecord<string, Tool.Any>): ReadonlyArray<string> =>
  pipe(R.keys(tools), A.sort(Order.String))

const hints = (tool: Tool.Any) => ({
  destructive: Context.get(tool.annotations, Tool.Destructive),
  openWorld: Context.get(tool.annotations, Tool.OpenWorld),
  readOnly: Context.get(tool.annotations, Tool.Readonly)
})

const namesMissingFrom = (output: string) => (names: ReadonlyArray<string>) =>
  A.filter(names, (name) => !Str.includes(`"name":"${name}"`)(output))

/** A client's initialize handshake, its initialized notification and a tools/list call; the two answers, joined. */
const handshake = Effect.fnUntraced(function* (io: StdioHost): Effect.fn.Return<string, never, Scope.Scope> {
  yield* io.sendMessage(
    JsonRpcMessage.make({
      id: 1,
      method: "initialize",
      params: {
        capabilities: {},
        clientInfo: { name: "handshake-client", version: "0.0.0" },
        protocolVersion: "2025-11-25"
      }
    })
  )
  const initialized = yield* io.nextLine
  yield* io.sendMessage(JsonRpcMessage.make({ method: "notifications/initialized" }))
  yield* io.sendMessage(JsonRpcMessage.make({ id: 2, method: "tools/list", params: {} }))
  const listed = yield* io.nextLine
  return `${initialized}\n${listed}`
})

const handshakeWith = <E>(server: Layer.Layer<never, E, Stdio.Stdio>): Effect.Effect<string> =>
  withStdioServer(server)(handshake).pipe(Effect.scoped)

describe("@beep/m365-mcp outbox server", () => {
  it("pins the outbox tool names", () => {
    assert.deepStrictEqual(sortedNames(OutboxToolkit.tools), OUTBOX_TOOL_NAMES)
  })

  it("keeps the read-only toolkit free of write tools", () => {
    assert.deepStrictEqual(sortedNames(M365Toolkit.tools), READ_ONLY_TOOL_NAMES)
    assert.deepStrictEqual(A.intersection(sortedNames(M365Toolkit.tools), OUTBOX_TOOL_NAMES), [])
    assert.deepStrictEqual(
      A.filter(R.values(M365Toolkit.tools), (tool) => {
        const { destructive, openWorld, readOnly } = hints(tool)
        return destructive || !openWorld || !readOnly
      }),
      []
    )
    assert.isTrue(Str.startsWith("Read-only Microsoft 365")(M365_MCP_INSTRUCTIONS))
  })

  it("marks send and delete destructive, the other writes non-read-only, and get_draft read-only", () => {
    const { tools } = OutboxToolkit

    assert.deepStrictEqual(hints(tools.m365_outbox_send_draft), {
      destructive: true,
      openWorld: true,
      readOnly: false
    })
    assert.deepStrictEqual(hints(tools.m365_outbox_delete_draft), {
      destructive: true,
      openWorld: true,
      readOnly: false
    })
    assert.deepStrictEqual(hints(tools.m365_outbox_get_draft), { destructive: false, openWorld: true, readOnly: true })
    assert.deepStrictEqual(
      A.map(
        [
          tools.m365_outbox_check_drafts,
          tools.m365_outbox_create_draft,
          tools.m365_outbox_create_event,
          tools.m365_outbox_update_event
        ],
        hints
      ),
      A.replicate({ destructive: false, openWorld: true, readOnly: false }, 4)
    )
  })

  it("says plainly that automated sending is disabled", () => {
    assert.isTrue(Str.startsWith("Microsoft 365 outbox")(M365_OUTBOX_MCP_INSTRUCTIONS))
    assert.include(M365_OUTBOX_MCP_INSTRUCTIONS, "Automated sending is disabled")
    assert.include(OutboxToolkit.tools.m365_outbox_send_draft.description, "VersionUnbound")
    assert.include(OutboxToolkit.tools.m365_outbox_create_draft.description, "does not send anything")
  })

  it.effect(
    "answers a Claude-style initialize handshake (2025-11-25) and then lists the seven outbox tools",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const output = yield* handshakeWith(
        makeOutboxServerLayer(
          M365McpServerConfig.make({ name: "beep-m365-outbox-test", version: "0.0.0" }),
          SETTINGS
        ).pipe(Layer.provide(OutboxWorldServices))
      )

      assert.include(output, `"protocolVersion":"2025-11-25"`)
      assert.notInclude(output, `"error"`)
      assert.deepStrictEqual(namesMissingFrom(output)(OUTBOX_TOOL_NAMES), [])
      assert.notInclude(output, `"name":"m365_list_drives"`)
    }),
    { timeout: 10_000 }
  )

  it.effect(
    "answers the same handshake on the read-only server and lists only its read-only tools",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const output = yield* handshakeWith(
        makeServerLayer(M365McpServerConfig.make({ name: "beep-m365-test", version: "0.0.0" })).pipe(
          Layer.provide(OutboxWorldServices)
        )
      )

      assert.include(output, `"protocolVersion":"2025-11-25"`)
      assert.notInclude(output, `"error"`)
      assert.deepStrictEqual(namesMissingFrom(output)(READ_ONLY_TOOL_NAMES), [])
      assert.notInclude(output, "m365_outbox_")
    }),
    { timeout: 10_000 }
  )
})

conformance2026({
  name: "beep-m365-outbox-test",
  version: "0.0.0",
  instructions: M365_OUTBOX_MCP_INSTRUCTIONS,
  registrations: makeOutboxRegistrations(SETTINGS).pipe(Layer.provide(OutboxWorldServices)),
  tool: {
    name: "m365_outbox_get_draft",
    arguments: { draftId: DRAFT_ID },
    invalidArguments: { draftId: 1 }
  }
})
