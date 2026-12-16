/**
 * Interrupting a probe stops the native child it started: every command the service spawns is replaced by a
 * long-running `sleep`, and the case skips when no `sleep` executable is installed.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import type * as Cause from "effect/Cause"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { TestContext } from "vitest"

import { FFmpeg } from "@beep/ffmpeg/FFmpeg"
import type { FFmpegError } from "@beep/ffmpeg/FFmpegError"
import type { VideoProbe } from "@beep/ffmpeg/FFmpegModels"
import { ProbeVideoRequest } from "@beep/ffmpeg/FFmpegModels"

import { isNotFound } from "../support/notFound.ts"

const SKIP_MESSAGE = "The sleep executable was not found."

type LifecycleRequirements =
  | ChildProcessSpawner.ChildProcessSpawner
  | FFmpeg
  | FileSystem.FileSystem
  | Path.Path
  | Scope.Scope

/** Whether a `sleep` executable runs here; only its absence answers false. */
const sleepAvailable = Effect.fnUntraced(function* (
  spawner: ChildProcessSpawner.ChildProcessSpawner["Service"]
): Effect.fn.Return<boolean, PlatformError.PlatformError, Scope.Scope> {
  return yield* spawner.spawn(ChildProcess.make("sleep", ["0"], { stdin: "ignore" })).pipe(
    Effect.flatMap((handle) => handle.exitCode),
    Effect.map((exitCode) => exitCode === 0),
    Effect.catchIf(isNotFound, () => Effect.succeed(false))
  )
})

/** A probe of one video through the service in context. */
const probeOf = Effect.fnUntraced(function* (videoPath: string): Effect.fn.Return<VideoProbe, FFmpegError, FFmpeg> {
  const driver = yield* FFmpeg
  return yield* driver.probeVideo(ProbeVideoRequest.make({ videoPath }))
})

/** The handle of the first child the sleeping spawner started. */
const started = Deferred.makeUnsafe<ChildProcessSpawner.ChildProcessHandle>()

/** A spawner that replaces every command with a long-running `sleep` and records the handle it started. */
const sleepingSpawner = Layer.effect(
  ChildProcessSpawner.ChildProcessSpawner,
  Effect.service(ChildProcessSpawner.ChildProcessSpawner).pipe(
    Effect.map((native) =>
      ChildProcessSpawner.make((command) =>
        native
          .spawn(
            ChildProcess.isStandardCommand(command) ? ChildProcess.make("sleep", ["30"], command.options) : command
          )
          .pipe(Effect.tap((handle) => Deferred.succeed(started, handle)))
      )
    )
  )
)

/** The service over the sleeping spawner, with the native platform services beside it. */
const lifecycleLayer = FFmpeg.makeLayer({ forceKillAfterMillis: 100 }).pipe(
  Layer.provide(sleepingSpawner),
  Layer.provideMerge(NodeServices.layer)
)

/** Interrupts a probe of a placeholder video and checks the child it started is no longer running. */
const interruptedProbe = Effect.fnUntraced(function* (
  context: TestContext
): Effect.fn.Return<void, PlatformError.PlatformError | Cause.TimeoutError, LifecycleRequirements> {
  const native = yield* ChildProcessSpawner.ChildProcessSpawner
  const available = yield* sleepAvailable(native)
  if (!available) {
    return yield* Effect.sync(() => context.skip(SKIP_MESSAGE))
  }
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = yield* fs.makeTempDirectoryScoped()
  const videoPath = path.join(directory, "input.mp4")
  yield* fs.writeFileString(videoPath, "lifecycle fixture")

  const probe = yield* probeOf(videoPath).pipe(Effect.forkChild)
  const handle = yield* Deferred.await(started).pipe(Effect.timeout("5 seconds"))
  yield* Effect.addFinalizer(() => handle.kill({ killSignal: "SIGKILL" }).pipe(Effect.ignore))
  const runningBefore = yield* handle.isRunning
  assertTrue(runningBefore)

  yield* Fiber.interrupt(probe).pipe(Effect.timeout("5 seconds"))
  const exit = yield* Fiber.await(probe)
  assertTrue(Exit.hasInterrupts(exit))
  const runningAfter = yield* handle.isRunning
  assertFalse(runningAfter)
})

describe("@beep/ffmpeg native process lifetime", () => {
  it.layer(lifecycleLayer, { excludeTestServices: true, timeout: "20 seconds" })("a probe", (it) => {
    it.effect("waits for its native child to stop when interrupted", (context) =>
      Effect.scoped(interruptedProbe(context))
    )
  })
})
