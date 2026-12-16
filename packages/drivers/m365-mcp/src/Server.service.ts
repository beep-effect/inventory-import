/**
 * The read-only Microsoft 365 MCP server: the read toolkit, answered by the `@beep/m365` driver, mounted on one stdio
 * MCP server with every tool's raw arguments kept off its spans.
 *
 * **Details**
 *
 * The server answers the stateless `2026-07-28` protocol first and the handshake-era versions after it, because
 * Claude Code and Claude Desktop open every MCP server with `initialize`; a host that lists only `2026-07-28` refuses
 * that handshake. The server layer still needs the driver and the platform's stdio; the entry point in `bin`
 * provides them.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import type * as Stdio from "effect/Stdio"
import * as McpServer from "effect/ai/McpServer"

import type { M365 } from "@beep/m365/M365"
import { sanitizedToolkit } from "@beep/mcp-kit/SanitizedSpan"
import { handshakeMcpProtocols } from "@beep/mcp-kit/Version"

import { M365ToolkitHandlersLive } from "./M365Handlers.service.ts"
import { M365Toolkit } from "./M365Tools.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Configuration for the MCP server identity advertised to clients.
 *
 * **Example** (A server's advertised name)
 *
 * ```ts
 * import { M365McpServerConfig } from "@beep/m365-mcp/Server"
 *
 * M365McpServerConfig.make({ name: "beep-m365", version: "0.0.0" }).name
 * // => "beep-m365"
 * ```
 *
 * @see {@link M365McpServerConfig.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365McpServerConfig extends S.Opaque<M365McpServerConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.annotateKey({
      description: "Human-readable MCP server name advertised during stdio initialization."
    }),
    version: S.NonEmptyString.annotateKey({
      description: "Protocol-facing version advertised to MCP clients."
    })
  }).pipe(
    $I.annotate("M365McpServerConfig", {
      description: "Configuration for the MCP server identity advertised to clients."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace M365McpServerConfig {
  /**
   * {@link M365McpServerConfig} as it is encoded.
   *
   * @see {@link M365McpServerConfig} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly version: string
  }
}

/**
 * The instructions the read-only server advertises on discovery.
 *
 * **Example** (The instructions say the server only reads)
 *
 * ```ts
 * import * as Str from "effect/String"
 *
 * import { M365_MCP_INSTRUCTIONS } from "@beep/m365-mcp/Server"
 *
 * Str.startsWith("Read-only Microsoft 365")(M365_MCP_INSTRUCTIONS)
 * // => true
 * ```
 *
 * @category constants
 */
export const M365_MCP_INSTRUCTIONS =
  "Read-only Microsoft 365 tools over Microsoft Graph: list sites, drives, drive items, messages and events, and read single items by id. Call tools directly; the host is stateless and needs no initialize handshake."

/**
 * The read-only toolkit and its handlers registered on an MCP server, with no transport attached.
 *
 * **Details**
 *
 * {@link makeServerLayer} puts this on stdio; a conformance test mounts it on its own HTTP and stdio harnesses. A
 * failure to build the handlers is a defect: the process cannot serve without them.
 *
 * @category layers
 */
export const M365McpRegistrationsLive: Layer.Layer<never, never, M365> = sanitizedToolkit(M365Toolkit).pipe(
  Layer.provide(M365ToolkitHandlersLive),
  Layer.orDie
)

/**
 * The stdio MCP server of the read-only toolkit, advertising the configured name and version.
 *
 * **Details**
 *
 * The server speaks every protocol version of `handshakeMcpProtocols`: `2026-07-28` first, then `2025-11-25`,
 * `2025-06-18`, `2025-03-26` and `2024-11-05`.
 *
 * **Example** (A server layer for a named server)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 *
 * import { M365McpServerConfig, makeServerLayer } from "@beep/m365-mcp/Server"
 *
 * Layer.isLayer(makeServerLayer(M365McpServerConfig.make({ name: "beep-m365", version: "0.0.0" })))
 * // => true
 * ```
 *
 * @category layers
 */
export const makeServerLayer = (config: M365McpServerConfig): Layer.Layer<never, never, M365 | Stdio.Stdio> =>
  M365McpRegistrationsLive.pipe(
    Layer.provide(
      McpServer.layerStdio({
        name: config.name,
        version: config.version,
        instructions: M365_MCP_INSTRUCTIONS,
        protocols: handshakeMcpProtocols
      })
    ),
    Layer.orDie
  )
