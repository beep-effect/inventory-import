/**
 * The NLP MCP server as a stdio program on Node: the server layer with Node's stdio, file system and path and a
 * fetch HTTP client. Importing this module runs nothing.
 *
 * **Details**
 *
 * A command or an entry point runs {@link program} with the platform's runtime (`NodeRuntime.runMain`); the program
 * serves MCP over stdin and stdout until its input ends or it is interrupted.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import * as NodePath from "@effect/platform-node/NodePath"
import * as NodeStdio from "@effect/platform-node/NodeStdio"
import type * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { makeServerLayer, NlpMcpServerConfig } from "./Server.service.ts"

/**
 * The name and version the stdio server advertises to MCP clients.
 *
 * @category constants
 */
export const serverConfig: NlpMcpServerConfig = NlpMcpServerConfig.make({ name: "beep-nlp", version: "0.0.0" })

/**
 * The stdio server with every platform service it needs provided by Node and a fetch HTTP client.
 *
 * @category layers
 */
export const NlpMcpStdioLive: Layer.Layer<never> = makeServerLayer(serverConfig).pipe(
  Layer.provide(Layer.mergeAll(NodeStdio.layer, NodeFileSystem.layer, NodePath.layer, FetchHttpClient.layer))
)

/**
 * The stdio server as a program that serves until it is interrupted, for a runtime's `runMain`.
 *
 * **Example** (The program is an effect, not yet run)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { program } from "@beep/nlp-mcp/bin"
 *
 * Effect.isEffect(program)
 * // => true
 * ```
 *
 * @category programs
 */
export const program: Effect.Effect<never> = Layer.launch(NlpMcpStdioLive)
