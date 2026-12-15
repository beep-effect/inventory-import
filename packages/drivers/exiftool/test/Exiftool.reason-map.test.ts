/**
 * The reason map of the exiftool process boundary: each way a run can fail reports its message, its operation, the
 * captured context and the cause it had, through the command kit's `Run.collect`.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertInstanceOf, assertNone, assertSome, assertTrue, fail, strictEqual } from "@effect/vitest/utils"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { CommandOutputError, CommandOutputKind, DEFAULT_MAX_OUTPUT_BYTES } from "@beep/commands/Run"
import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
import { Exiftool } from "@beep/exiftool/Exiftool"
import type { ExiftoolError } from "@beep/exiftool/ExiftoolError"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

const RUN_FAILURE_MESSAGE = "Failed to run exiftool. Install exiftool or configure exiftoolPath."

/** The capture bound the driver sets on each output stream. */
const EXIFTOOL_MAX_OUTPUT_BYTES = 128 * 1024 * 1024

/** The exit statuses a handle reports. */
const ExitStatus = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()

/** A pipe that broke while its output was read. */
const readFailure = MemoryFileSystem.failure("Unknown", {
  method: "fromReadable(stdout)",
  path: "stdout",
  description: "stdout pipe broke"
})

/** A process that exited 0, whose standard output is the given stream. */
const handleWith = (
  stdout: Stream.Stream<Uint8Array, PlatformError.PlatformError>
): ChildProcessSpawner.ChildProcessHandle =>
  ChildProcessSpawner.makeHandle({
    all: Stream.empty,
    exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(0)),
    exitStatus: Effect.succeed(ExitStatus.Exited({ code: ChildProcessSpawner.ExitCode(0) })),
    getInputFd: () => Sink.drain,
    getOutputFd: () => Stream.empty,
    isRunning: Effect.succeed(false),
    kill: () => Effect.void,
    pid: ChildProcessSpawner.ProcessId(1),
    stderr: Stream.empty,
    stdin: Sink.drain,
    stdout,
    unref: Effect.succeed(Effect.void)
  })

/** A spawner whose every spawn gives the same answer. */
const spawnerOf = (
  spawn: () => Effect.Effect<ChildProcessSpawner.ChildProcessHandle, PlatformError.PlatformError>
): Layer.Layer<ChildProcessSpawner.ChildProcessSpawner> =>
  Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, ChildProcessSpawner.make(spawn))

/** The service over a spawner and an in-memory file system. */
const exiftoolOver = (spawner: Layer.Layer<ChildProcessSpawner.ChildProcessSpawner>): Layer.Layer<Exiftool> =>
  Exiftool.makeLayer().pipe(Layer.provide(spawner), Layer.provide(Layer.merge(MemoryFileSystem.layer, Path.layer)))

/** The failure of a version probe. */
const versionFailure = Effect.fnUntraced(function* (): Effect.fn.Return<ExiftoolError, never, Exiftool> {
  const exiftool = yield* Exiftool
  return yield* Effect.flip(exiftool.version)
})

describe("@beep/exiftool process reason map", () => {
  const spawnFailure = ScriptedSpawner.notFound("exiftool")
  it.layer(exiftoolOver(spawnerOf(() => Effect.fail(spawnFailure))), { timeout: "30 seconds" })(
    "when the executable cannot start",
    (it) => {
      it.effect(
        "reports the run failure with the platform failure as its cause",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Exiftool> {
          const error = yield* versionFailure()
          strictEqual(error.operation, "version")
          strictEqual(error.message, RUN_FAILURE_MESSAGE)
          assertSome(error.cause, spawnFailure)
          assertNone(error.exitCode)
        })
      )
    }
  )

  it.layer(exiftoolOver(spawnerOf(() => Effect.succeed(handleWith(Stream.fail(readFailure))))), {
    timeout: "30 seconds"
  })("when reading the output fails", (it) => {
    it.effect(
      "reports the run failure with the read failure as its cause",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Exiftool> {
        const error = yield* versionFailure()
        strictEqual(error.operation, "version")
        strictEqual(error.message, RUN_FAILURE_MESSAGE)
        assertSome(error.cause, readFailure)
      })
    )
  })

  it.layer(
    exiftoolOver(ScriptedSpawner.make(() => ({ exit: 2, stdout: " partial \n", stderr: " bad flag \n" })).layer),
    { timeout: "30 seconds" }
  )("when the process exits non-zero", (it) => {
    it.effect(
      "reports the exit with trimmed captured streams",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Exiftool> {
        const error = yield* versionFailure()
        strictEqual(error.operation, "version")
        strictEqual(error.message, "exiftool could not report its version.")
        assertSome(error.command, "exiftool")
        assertSome(error.exitCode, 2)
        assertSome(error.stderr, "bad flag")
        assertSome(error.stdout, "partial")
        assertNone(error.cause)
      })
    )
  })

  const oversizedStdout = Stream.make(new Uint8Array(EXIFTOOL_MAX_OUTPUT_BYTES + 1))
  it.layer(exiftoolOver(spawnerOf(() => Effect.succeed(handleWith(oversizedStdout)))), { timeout: "30 seconds" })(
    "when the output exceeds the capture bound",
    (it) => {
      it.effect(
        "reports the run failure with the kit's TooLarge error as its cause",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Exiftool> {
          const error = yield* versionFailure()
          strictEqual(error.message, RUN_FAILURE_MESSAGE)
          O.match(error.cause, {
            onNone: () => fail("expected the run failure to keep the kit's error as its cause"),
            onSome: (cause) => {
              assertInstanceOf(cause, CommandOutputError)
              assertTrue(
                CommandOutputKind.is.TooLarge(cause.kind),
                "the kit counts bytes before decoding, so a zeroed buffer one byte past the budget suffices"
              )
              expect(cause.cause).toMatchObject({ limit: EXIFTOOL_MAX_OUTPUT_BYTES })
            }
          })
          assertTrue(EXIFTOOL_MAX_OUTPUT_BYTES > DEFAULT_MAX_OUTPUT_BYTES, "the driver raises the kit's budget")
        })
      )
    }
  )
})
