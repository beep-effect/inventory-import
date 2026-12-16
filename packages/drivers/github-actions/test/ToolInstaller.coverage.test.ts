/**
 * Every failure boundary of the tool installer reports a typed error naming the step and its subject, and the test
 * double dies with the member it was not given.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertExitFailure, assertFailure, assertNone } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"

import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
import type { ToolInstallerErrorReason } from "@beep/github-actions/ToolInstaller"
import { ToolInstaller, ToolInstallerError } from "@beep/github-actions/ToolInstaller"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

import { UnstubbedMemberError } from "../src/internal/testDouble.ts"
import { settle } from "./support/results.ts"

const { Exited } = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()

const refused = PlatformError.badArgument({ module: "FileSystem", method: "test", description: "refused" })
const successHttp = HttpClient.make((request) =>
  Effect.succeed(HttpClientResponse.fromWeb(request, new Response("payload")))
)
const spawner = ChildProcessSpawner.make(() =>
  Effect.succeed(
    ChildProcessSpawner.makeHandle({
      pid: ChildProcessSpawner.ProcessId(42),
      exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(0)),
      exitStatus: Effect.succeed(Exited({ code: ChildProcessSpawner.ExitCode(0) })),
      isRunning: Effect.succeed(false),
      kill: () => Effect.void,
      stdin: Sink.drain,
      stdout: Stream.empty,
      stderr: Stream.empty,
      all: Stream.empty,
      getInputFd: () => Sink.drain,
      getOutputFd: () => Stream.empty,
      unref: Effect.succeed(Effect.void)
    })
  )
)

/** What a test installer runs over: a changed in-memory filesystem, an HTTP client and a process spawner. */
interface RuntimeParts {
  readonly mutate: (fs: FileSystem.FileSystem) => FileSystem.FileSystem
  readonly http: HttpClient.HttpClient
  readonly processes: ReturnType<typeof ChildProcessSpawner.make>
}

const runtimeWith = (parts: RuntimeParts): Layer.Layer<FileSystem.FileSystem | ToolInstaller> => {
  const fsLayer = Layer.effect(FileSystem.FileSystem, FileSystem.FileSystem.pipe(Effect.map(parts.mutate))).pipe(
    Layer.provide(MemoryFileSystem.layer)
  )
  const dependencies = Layer.mergeAll(
    fsLayer,
    Path.layer,
    ActionEnvironment.layerTest({ RUNNER_TOOL_CACHE: "/cache" }),
    Layer.succeed(HttpClient.HttpClient, parts.http),
    Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, parts.processes)
  )
  return Layer.merge(fsLayer, ToolInstaller.layer.pipe(Layer.provide(dependencies)))
}

const runtime = (mutate: (fs: FileSystem.FileSystem) => FileSystem.FileSystem) =>
  runtimeWith({ mutate, http: successHttp, processes: spawner })

const unchanged = (fs: FileSystem.FileSystem): FileSystem.FileSystem => fs

/** An installer operation that must fail, and the step and subject its error must name. */
interface ExpectedFailure {
  readonly operation: Effect.Effect<unknown, ToolInstallerError>
  readonly reason: ToolInstallerErrorReason
  readonly subject: string
}

const expectError = Effect.fn("expectError")(function* (expected: ExpectedFailure): Effect.fn.Return<void> {
  const result = yield* Effect.result(expected.operation)
  const error = Result.match(result, {
    onFailure: (error) => error,
    onSuccess: () => assert.fail("expected an installer failure")
  })
  assert.strictEqual(error.reason, expected.reason)
  assert.strictEqual(error.subject, expected.subject)
  assertFailure(result, error)
})

describe("ToolInstaller failure boundaries", () => {
  for (const { name, mutate, options, subject } of [
    {
      name: "temporary extraction directory",
      mutate: (fs: FileSystem.FileSystem) => Struct.assign(fs, { makeTempDirectory: () => Effect.fail(refused) }),
      options: {},
      subject: "a temporary extraction directory"
    },
    {
      name: "requested extraction directory",
      mutate: (fs: FileSystem.FileSystem) => Struct.assign(fs, { makeDirectory: () => Effect.fail(refused) }),
      options: { destination: "/extract" },
      subject: "/extract"
    }
  ] as const) {
    it.layer(runtime(mutate), { timeout: "30 seconds" })((it) => {
      it.effect(
        name,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ToolInstaller> {
          const tool = yield* ToolInstaller
          yield* expectError({ operation: tool.extractTar("/archive", options), reason: "ExtractFailed", subject })
        })
      )
    })
  }

  it.layer(
    runtimeWith({
      mutate: unchanged,
      http: successHttp,
      processes: ChildProcessSpawner.make(() => Effect.fail(refused))
    }),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "spawn failure carries its cause and archive",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ToolInstaller> {
        const tool = yield* ToolInstaller
        yield* expectError({
          operation: tool.extractZip("/archive", { destination: "/extract" }),
          reason: "ExtractFailed",
          subject: "/archive"
        })
      })
    )
  })

  for (const [name, mutate] of [
    [
      "staging creation",
      (fs: FileSystem.FileSystem) => Struct.assign(fs, { makeTempDirectory: () => Effect.fail(refused) })
    ],
    [
      "cache parent creation",
      (fs: FileSystem.FileSystem) =>
        Struct.assign(fs, {
          makeDirectory: (path: string, options?: Parameters<FileSystem.FileSystem["makeDirectory"]>[1]) =>
            path === "/cache" ? fs.makeDirectory(path, options) : Effect.fail(refused)
        })
    ],
    ["cache rename", (fs: FileSystem.FileSystem) => Struct.assign(fs, { rename: () => Effect.fail(refused) })],
    ["file copy", (fs: FileSystem.FileSystem) => Struct.assign(fs, { copyFile: () => Effect.fail(refused) })]
  ] as const) {
    it.layer(runtime(mutate), { timeout: "30 seconds" })((it) => {
      it.effect(
        name,
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          PlatformError.PlatformError,
          FileSystem.FileSystem | ToolInstaller
        > {
          const fs = yield* FileSystem.FileSystem
          yield* fs.writeFileString("/source", "payload")
          const tool = yield* ToolInstaller
          yield* expectError({
            operation: tool.cacheFile("/source", "bin", "tool", "1"),
            reason: "CacheFailed",
            subject: "tool"
          })
          const found = yield* tool.find("tool", "1")
          assertNone(found)
          const source = yield* fs.readFileString("/source")
          assert.strictEqual(source, "payload")
        })
      )
    })
  }

  for (const [name, mutate] of [
    [
      "download temp creation",
      (fs: FileSystem.FileSystem) => Struct.assign(fs, { makeTempDirectory: () => Effect.fail(refused) })
    ],
    ["download sink", (fs: FileSystem.FileSystem) => Struct.assign(fs, { sink: () => Sink.fail(refused) })]
  ] as const) {
    it.layer(runtime(mutate), { timeout: "30 seconds" })((it) => {
      it.effect(
        name,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ToolInstaller | Scope.Scope> {
          const tool = yield* ToolInstaller
          const freshRetryClock = yield* TestClock.make()
          const exit = yield* settle(
            tool
              .download("https://example/tool", {})
              .pipe(Effect.result, Effect.provideService(Clock.Clock, freshRetryClock)),
            freshRetryClock.adjust("10 seconds")
          )
          const result = yield* exit
          assertFailure(
            result,
            ToolInstallerError.make({ reason: "DownloadFailed", subject: "https://example/tool", cause: refused })
          )
        })
      )
    })
  }

  let transportAttempts = 0
  const brokenHttp = HttpClient.make((request) => {
    transportAttempts += 1
    return Effect.fail(
      new HttpClientError.HttpClientError({
        reason: new HttpClientError.TransportError({ request, cause: "offline" })
      })
    )
  })
  it.layer(runtimeWith({ mutate: unchanged, http: brokenHttp, processes: spawner }), { timeout: "30 seconds" })(
    (it) => {
      it.effect(
        "transport errors are typed and retried to the configured limit",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ToolInstaller | Scope.Scope> {
          const tool = yield* ToolInstaller
          const clock = yield* TestClock.make()
          const exit = yield* settle(
            tool.download("https://example/tool", {}).pipe(Effect.result, Effect.provideService(Clock.Clock, clock)),
            clock.adjust("10 seconds")
          )
          const completed = yield* exit
          const error = Result.match(completed, {
            onFailure: (error) => error,
            onSuccess: () => assert.fail("expected a transport failure")
          })
          assert.strictEqual(error.reason, "DownloadFailed")
          assert.strictEqual(error.subject, "https://example/tool")
          assert.strictEqual(error.retryable, true)
          assert.strictEqual(transportAttempts, 3)
        })
      )
    }
  )
})

it.effect(
  "every unstubbed installer member dies with its member-specific diagnostic",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const tool = ToolInstaller.makeTest()
    const operations: ReadonlyArray<readonly [string, Effect.Effect<unknown, ToolInstallerError>]> = [
      ["find", tool.find("tool", "1")],
      ["download", tool.download("url", {})],
      ["extractTar", tool.extractTar("archive", {})],
      ["extractZip", tool.extractZip("archive", {})],
      ["cacheDir", tool.cacheDir("source", "tool", "1")],
      ["cacheFile", tool.cacheFile("source", "bin", "tool", "1")],
      ["provisionFile", tool.provisionFile({ tool: "tool", version: "1", url: "url", binary: "bin" })]
    ]
    for (const [name, operation] of operations) {
      const exit = yield* Effect.exit(operation)
      assertExitFailure(
        exit,
        Cause.die(
          UnstubbedMemberError.make({
            message: `ToolInstaller.makeTest: ${name}() was called but not stubbed — pass a \`${name}\` override.`
          })
        )
      )
    }
  })
)

it.layer(ToolInstaller.layerTest({ find: dual(2, (_self: string, _version: string) => Effect.succeedNone) }), {
  timeout: "30 seconds"
})((it) => {
  it.effect(
    "layerTest provides the requested override",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ToolInstaller> {
      const found = yield* (yield* ToolInstaller).find("tool", "1")
      assertNone(found)
    })
  )
})

for (const mode of ["RootFault", "DestinationFault", "DanglingLink"] as const) {
  const binary = Str.endsWith("/bin")
  it.layer(
    runtime((fs) =>
      Struct.assign(fs, {
        realPath: Effect.fnUntraced(function* (file: string): Effect.fn.Return<string, PlatformError.PlatformError> {
          if (mode === "RootFault" || (mode === "DestinationFault" && binary(file))) {
            return yield* refused
          }
          return yield* fs.realPath(mode === "DanglingLink" && binary(file) ? "/missing-binary" : file)
        }),
        readLink: Effect.fnUntraced(function* (file: string): Effect.fn.Return<string, PlatformError.PlatformError> {
          return mode === "DanglingLink" && binary(file) ? "/missing-binary" : yield* fs.readLink(file)
        })
      })
    ),
    { timeout: "5 seconds" }
  )((it) => {
    it.effect(
      `cacheFile refuses ${mode} through the typed channel`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ToolInstaller> {
        yield* expectError({
          operation: (yield* ToolInstaller).cacheFile("/source", "bin", "tool", "1"),
          reason: "CacheFailed",
          subject: "tool"
        })
      })
    )
  })
}
