/**
 * The read-only Microsoft 365 MCP server as a stdio program on Node: the server layer with Node's stdio and the
 * driver configured from the environment. Importing this module runs nothing.
 *
 * **Details**
 *
 * A command or an entry point runs {@link program} with the platform's runtime (`NodeRuntime.runMain`); the program
 * serves MCP over stdin and stdout until its input ends or it is interrupted. It fails before serving when the
 * driver's configuration cannot be read.
 *
 * @packageDocumentation
 */

import * as NodeStdio from "@effect/platform-node/NodeStdio"
import type * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { M365 } from "@beep/m365/M365"
import type { M365Error } from "@beep/m365/M365Error"
import { VERSION } from "@beep/mcp-kit/Version"

import { M365McpServerConfig, makeServerLayer } from "./Server.service.ts"

/**
 * The name and version the read-only stdio server advertises to MCP clients.
 *
 * @category constants
 */
export const serverConfig: M365McpServerConfig = M365McpServerConfig.make({ name: "beep-m365", version: VERSION })

/**
 * The read-only stdio server with Node's stdio and the driver configured from the environment.
 *
 * @category layers
 */
export const M365McpStdioLive: Layer.Layer<never, M365Error> = makeServerLayer(serverConfig).pipe(
  Layer.provide(Layer.mergeAll(NodeStdio.layer, M365.layer))
)

/**
 * The read-only stdio server as a program that serves until it is interrupted, for a runtime's `runMain`.
 *
 * **Example** (The program is an effect, not yet run)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { program } from "@beep/m365-mcp/bin"
 *
 * Effect.isEffect(program)
 * // => true
 * ```
 *
 * @category layers
 */
export const program: Effect.Effect<never, M365Error> = Layer.launch(M365McpStdioLive)
