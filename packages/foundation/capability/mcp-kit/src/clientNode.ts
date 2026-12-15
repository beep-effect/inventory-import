/**
 * The kit client over a spawned stdio host, and the Node entry of the client.
 *
 * **Details**
 *
 * It binds {@link layerProtocolNdjson} to a child process's stdin and stdout
 * through `effect/process`. The caller supplies the `ChildProcessSpawner`
 * (for example `NodeChildProcessSpawner.layer` from `@effect/platform-node`),
 * so this module adds no platform dependency to the kit.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as PlatformError from "effect/PlatformError"
import * as Queue from "effect/Queue"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import type * as ChildProcess from "effect/process/ChildProcess"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import type * as RpcClient from "effect/rpc/RpcClient"

import type { McpClientOptions } from "./client.ts"
import { decodeLines, layerProtocolNdjson } from "./client.ts"
import { $I } from "./internal/identity.ts"

const encoder = new TextEncoder()

/**
 * A stdio host whose pipes failed after it started: a defect of the protocol
 * layer.
 *
 * @category errors
 */
export class McpStdioHostFailed extends S.TaggedError<McpStdioHostFailed, { readonly brand: unique symbol }>(
  $I.id("McpStdioHostFailed")
)(
  "McpStdioHostFailed",
  {
    pipe: S.String,
    cause: S.Unknown
  },
  {
    description: "A stdio host whose pipes failed after it started."
  }
) {}

export declare namespace McpStdioHostFailed {
  /**
   * Encoded representation of {@link McpStdioHostFailed}.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "McpStdioHostFailed"
    readonly pipe: string
    readonly cause: unknown
  }
}

/**
 * Options of the stdio client protocol layer.
 *
 * **Example** (Describe a host command)
 *
 * ```ts
 * import * as ChildProcess from "effect/process/ChildProcess"
 *
 * import type { McpStdioCommandOptions } from "@beep/mcp-kit/clientNode"
 *
 * const options: McpStdioCommandOptions = { command: ChildProcess.make("bun", ["run", "./src/bin.ts"]) }
 * typeof options.command // => "object"
 * ```
 *
 * @category models
 */
export interface McpStdioCommandOptions {
  /**
   * Identity presented on every request; defaults to `McpClientOptions.make({})`.
   */
  readonly client?: McpClientOptions | undefined
  /**
   * Command that starts the stdio host.
   */
  readonly command: ChildProcess.Command
}

/**
 * `RpcClient.Protocol` over the stdio of a spawned host process: each request
 * is one newline-delimited JSON line on the child's stdin, responses are read
 * from its stdout. The child lives as long as the layer's scope.
 *
 * **Example** (Spawn a stdio host)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 * import * as ChildProcess from "effect/process/ChildProcess"
 *
 * import { layerProtocolStdioCommand } from "@beep/mcp-kit/clientNode"
 *
 * const protocol = layerProtocolStdioCommand({ command: ChildProcess.make("bun", ["run", "./src/bin.ts"]) })
 * Layer.isLayer(protocol) // => true
 * ```
 *
 * @category layers
 */
export const layerProtocolStdioCommand = (
  options: McpStdioCommandOptions
): Layer.Layer<RpcClient.Protocol, PlatformError.PlatformError, ChildProcessSpawner.ChildProcessSpawner> =>
  Layer.unwrap(
    Effect.fnUntraced(function* (): Effect.fn.Return<
      Layer.Layer<RpcClient.Protocol>,
      PlatformError.PlatformError,
      ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
    > {
      const handle = yield* options.command
      const outbound = yield* Queue.unbounded<Uint8Array>()
      yield* Stream.fromQueue(outbound).pipe(
        Stream.run(handle.stdin),
        Effect.catch((cause) => Effect.die(McpStdioHostFailed.make({ pipe: "stdin", cause }))),
        Effect.forkScoped
      )
      return layerProtocolNdjson({
        write: (line) => Queue.offer(outbound, encoder.encode(`${line}\n`)),
        lines: handle.stdout.pipe(
          decodeLines,
          Stream.catch((cause) => Stream.die(McpStdioHostFailed.make({ pipe: "stdout", cause })))
        ),
        client: options.client
      })
    })()
  )
