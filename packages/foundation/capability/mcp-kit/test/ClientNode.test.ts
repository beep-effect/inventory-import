/**
 * `@beep/mcp-kit/clientNode`: the NDJSON protocol bound to a spawned host.
 * The spawner is a fake whose handle is wired to an in-process stdio fixture
 * host, so the plumbing (stdin queue drain, stdout line split, scope) is
 * proven without a real child process.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import type * as McpSchema from "effect/ai/McpSchema"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import { connect } from "@beep/mcp-kit/client"
import { layerProtocolStdioCommand } from "@beep/mcp-kit/clientNode"
import type { StdioHost } from "@beep/mcp-kit/test/ConformanceTestKit"
import { withStdioHost } from "@beep/mcp-kit/test/ConformanceTestKit"

import { fixtureHost } from "./fixtures/FixtureHost.ts"

const fakeSpawner = (io: StdioHost) =>
  ChildProcessSpawner.make((_command) =>
    Effect.succeed(
      ChildProcessSpawner.makeHandle({
        pid: ChildProcessSpawner.ProcessId(1),
        exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(0)),
        exitStatus: Effect.never,
        isRunning: Effect.succeed(true),
        kill: () => Effect.void,
        stdin: Sink.forEach((bytes: Uint8Array) => io.sendChunk(bytes)),
        stdout: io.lines.pipe(
          Stream.map((line) => `${line}\n`),
          Stream.encodeText
        ),
        stderr: Stream.empty,
        all: Stream.empty,
        getInputFd: () => Sink.drain,
        getOutputFd: () => Stream.empty,
        unref: Effect.succeed(Effect.void)
      })
    )
  )

describe("layerProtocolStdioCommand", () => {
  it.effect("discovers and calls a tool through a spawned host's stdio", () =>
    withStdioHost(fixtureHost)(
      Effect.fnUntraced(function* (
        io: StdioHost
      ): Effect.fn.Return<
        void,
        PlatformError.PlatformError | McpSchema.McpError | RpcClientError.RpcClientError,
        Scope.Scope
      > {
        const protocol = yield* Layer.build(
          layerProtocolStdioCommand({ command: ChildProcess.make("fixture-host") }).pipe(
            Layer.provide(Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, fakeSpawner(io)))
          )
        )
        const { discovery, rpc } = yield* connect.pipe(Effect.provideContext(protocol))
        assert.deepStrictEqual(discovery.supportedVersions, ["2026-07-28"])
        const result = yield* rpc["tools/call"]({ name: "echo", arguments: { text: "spawned" } })
        assert.deepStrictEqual(result.structuredContent, { echoed: "spawned" })
      })
    )
  )
})
