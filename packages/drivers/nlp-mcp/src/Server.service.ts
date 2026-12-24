/**
 * The NLP MCP server: the NLP toolkit, answered by wink, and the streaming file toolkit, mounted on one stdio MCP
 * server with every tool's raw arguments kept off its spans.
 *
 * **Details**
 *
 * The server layer still needs the platform's stdio, file system, path and HTTP client; the entry point in
 * `bin` provides the Node ones.
 *
 * @packageDocumentation
 */

import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import type * as Path from "effect/Path"
import * as S from "effect/Schema"
import type * as Stdio from "effect/Stdio"
import * as McpProtocol from "effect/ai/McpProtocol"
import * as McpServer from "effect/ai/McpServer"
import type * as HttpClient from "effect/http/HttpClient"

import { sanitizedToolkit } from "@beep/mcp-kit/SanitizedSpan"
import { NlpToolkit } from "@beep/nlp-processing/Tools/NlpToolkit"
import { WinkNlpToolkitLive } from "@beep/wink/WinkTools"

import { StreamingToolkitHandlersLive } from "./StreamingHandlers.service.ts"
import { StreamingToolkit } from "./StreamingTools.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Configuration for the MCP server identity advertised to clients.
 *
 * @see {@link NlpMcpServerConfig.Encoded} for the `name` and `version` fields
 * @category models
 */
export class NlpMcpServerConfig extends S.Opaque<NlpMcpServerConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.annotateKey({
      description: "Human-readable MCP server name advertised during stdio initialization."
    }),
    version: S.NonEmptyString.annotateKey({
      description: "Semantic package or protocol-facing version advertised to MCP clients."
    })
  }).pipe(
    $I.annotate("NlpMcpServerConfig", {
      description: "Configuration for the MCP server identity advertised to clients."
    })
  )
) {}

export declare namespace NlpMcpServerConfig {
  /**
   * Encoded representation of {@link NlpMcpServerConfig}.
   *
   * @see {@link NlpMcpServerConfig} for the schema that checks the `name` and `version` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly version: string
  }
}

/**
 * The stdio MCP server with both toolkits mounted, advertising the configured name and version.
 *
 * **Details**
 *
 * Both toolkits are mounted through `sanitizedToolkit`, so a call's arguments never reach a span. The server speaks
 * the MCP protocol version of effect's `McpServer`. A failure to build the wink handlers or the server is a defect: the process cannot serve
 * without them.
 *
 * **Example** (A server layer for a named server)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 *
 * import { makeServerLayer, NlpMcpServerConfig } from "@beep/nlp-mcp/Server"
 *
 * Layer.isLayer(makeServerLayer(NlpMcpServerConfig.make({ name: "beep-nlp", version: "0.0.0" })))
 * // => true
 * ```
 *
 * @category layers
 */
export const makeServerLayer = (
  config: NlpMcpServerConfig
): Layer.Layer<never, never, FileSystem.FileSystem | HttpClient.HttpClient | Path.Path | Stdio.Stdio> =>
  Layer.mergeAll(
    sanitizedToolkit(NlpToolkit).pipe(Layer.provide(WinkNlpToolkitLive)),
    sanitizedToolkit(StreamingToolkit).pipe(Layer.provide(StreamingToolkitHandlersLive))
  ).pipe(
    Layer.provide(
      McpServer.layerStdio({ name: config.name, version: config.version, protocols: [McpProtocol.v2025_06_18] })
    ),
    Layer.orDie
  )
