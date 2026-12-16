/**
 * The Microsoft 365 outbox MCP server as a stdio program on Node: the outbox configuration read first, then the
 * outbox server layer with Node's stdio, file system, path and crypto. Importing this module runs nothing.
 *
 * **Details**
 *
 * A command or an entry point runs {@link program} with the platform's runtime (`NodeRuntime.runMain`). The program
 * fails before serving when the configuration cannot be read, an attachment root cannot be enforced or the audit
 * directory cannot be created; otherwise it serves MCP over stdin and stdout until it is interrupted.
 *
 * @packageDocumentation
 */

import * as NodeCrypto from "@effect/platform-node/NodeCrypto"
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import * as NodePath from "@effect/platform-node/NodePath"
import * as NodeStdio from "@effect/platform-node/NodeStdio"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { M365Error } from "@beep/m365/M365Error"
import { VERSION } from "@beep/mcp-kit/Version"

import type { OutboxAttachmentError } from "./OutboxAttachmentSource.service.ts"
import type { OutboxAuditError } from "./OutboxAuditLog.service.ts"
import type { OutboxConfigError } from "./OutboxConfig.config.ts"
import { loadOutboxConfig } from "./OutboxConfig.config.ts"
import { makeOutboxLiveServices, makeOutboxServerLayer, outboxHandlerSettings } from "./OutboxServer.service.ts"
import { M365McpServerConfig } from "./Server.service.ts"

/**
 * The name and version the outbox stdio server advertises to MCP clients.
 *
 * @category constants
 */
export const outboxServerConfig: M365McpServerConfig = M365McpServerConfig.make({
  name: "beep-m365-outbox",
  version: VERSION
})

/**
 * Why the outbox program could not start: its configuration, the driver, an attachment root or the audit directory.
 *
 * @category models
 */
export type OutboxStartFailure = M365Error | OutboxAttachmentError | OutboxAuditError | OutboxConfigError

/**
 * The outbox stdio server, built from the configuration read when it starts, with every platform service Node
 * provides.
 *
 * @category layers
 */
export const OutboxStdioLive: Layer.Layer<never, OutboxStartFailure> = Layer.unwrap(
  loadOutboxConfig().pipe(
    Effect.map((config) =>
      makeOutboxServerLayer(outboxServerConfig, outboxHandlerSettings(config)).pipe(
        Layer.provide(NodeStdio.layer),
        Layer.provide(makeOutboxLiveServices(config)),
        Layer.provide(Layer.mergeAll(NodeFileSystem.layer, NodePath.layer, NodeCrypto.layer))
      )
    )
  )
)

/**
 * The outbox stdio server as a program that serves until it is interrupted, for a runtime's `runMain`.
 *
 * **Example** (The program is an effect, not yet run)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { program } from "@beep/m365-mcp/binOutbox"
 *
 * Effect.isEffect(program)
 * // => true
 * ```
 *
 * @category layers
 */
export const program: Effect.Effect<never, OutboxStartFailure> = Layer.launch(OutboxStdioLive)
