/**
 * The PDF tools' process boundary, failure by failure: a tool that cannot start, output that cannot be read, a non-zero
 * exit, a timeout, output past the kit's default bound and output past the driver's own bound each map to one reason,
 * message and cause.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertSome, strictEqual } from "@effect/vitest/utils"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"

import { DEFAULT_MAX_OUTPUT_BYTES } from "@beep/commands/Run"
import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { PdfTools } from "@beep/pdf-tools/PdfTools"
import type { PdfToolsError } from "@beep/pdf-tools/PdfToolsError"
import { PageTextRequest, PdfToolsConfig } from "@beep/pdf-tools/PdfToolsModels"

const PAGE_TEXT = "extracting the text of page 1"

const ExitStatus = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()

/** The read failure a broken stdout pipe reports. */
const readFailure = MemoryFileSystem.failure("Unknown", {
  method: "fromReadable(stdout)",
  path: "stdout",
  description: "stdout pipe broke"
})

/** A handle that exits 0 and whose stdout is the given stream. */
const handleWith = (stdout: Stream.Stream<Uint8Array, PlatformError.PlatformError>) =>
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

const readFailingHandle = readFailure.pipe(Stream.fail, handleWith)

/** The driver's own capture bound for each stream. */
const DRIVER_CAPTURE_CEILING_BYTES = 256 * 1024 * 1024
const oversizedHandle = handleWith(Stream.succeed(new Uint8Array(DRIVER_CAPTURE_CEILING_BYTES + 1)))
const pastKitDefaultInsideDriverCeiling = handleWith(
  Stream.succeed(new Uint8Array(DEFAULT_MAX_OUTPUT_BYTES + 1).fill(0x61))
)

/** A spawner layer whose every spawn runs the given effect. */
const spawnerOf = (spawn: () => Effect.Effect<ChildProcessSpawner.ChildProcessHandle, PlatformError.PlatformError>) =>
  Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, ChildProcessSpawner.make(spawn))

/** Page text reads no file, so the file system does nothing. */
const noFileAccessForPageText = Layer.merge(FileSystem.layerNoop({}), Path.layer)

/** The tools over a spawner, with a 50 ms timeout. */
const toolsOver = (spawner: Layer.Layer<ChildProcessSpawner.ChildProcessSpawner>) =>
  PdfTools.makeLayer(PdfToolsConfig.make({ timeoutMillis: 50 })).pipe(
    Layer.provide(spawner),
    Layer.provide(noFileAccessForPageText)
  )

/** The text of page 1 of a file. */
const pageText = Effect.gen(function* () {
  const tools = yield* PdfTools
  return yield* tools.pageText(PageTextRequest.make({ pdfPath: "sheets.pdf", page: 1 }))
})

describe("@beep/pdf-tools process reason map", () => {
  const spawnFailure = ScriptedSpawner.notFound("pdftotext")

  it.layer(toolsOver(spawnerOf(() => Effect.fail(spawnFailure))), { timeout: "30 seconds" })(
    "when the executable cannot start",
    (it) => {
      it.effect(
        "maps to ToolUnavailable with the platform message as its cause",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, string, PdfTools> {
          const error = yield* Effect.flip(pageText)
          strictEqual(error.reason, "ToolUnavailable")
          strictEqual(error.message, "Failed to run pdftotext; is it installed?")
          assertSome(error.cause, spawnFailure.message)
        })
      )
    }
  )

  it.layer(toolsOver(spawnerOf(() => Effect.succeed(readFailingHandle))), { timeout: "30 seconds" })(
    "when reading the output fails",
    (it) => {
      it.effect(
        "maps to ToolUnavailable with the read failure message as its cause",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, string, PdfTools> {
          const error = yield* Effect.flip(pageText)
          strictEqual(error.reason, "ToolUnavailable")
          strictEqual(error.message, "Failed to run pdftotext; is it installed?")
          assertSome(error.cause, readFailure.message)
        })
      )
    }
  )

  it.layer(toolsOver(ScriptedSpawner.make(() => ({ exit: 4, stderr: "  Syntax Error  \n" })).layer), {
    timeout: "30 seconds"
  })("when the process exits non-zero", (it) => {
    it.effect(
      "maps to ToolFailed with the trimmed stderr as its cause",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, string, PdfTools> {
        const error = yield* Effect.flip(pageText)
        strictEqual(error.reason, "ToolFailed")
        strictEqual(error.message, `pdftotext exited 4 while ${PAGE_TEXT}.`)
        assertSome(error.cause, "Syntax Error")
      })
    )
  })

  it.layer(toolsOver(ScriptedSpawner.make(() => ({ hang: true })).layer), { timeout: "30 seconds" })(
    "when the process outlives the timeout",
    (it) => {
      it.effect(
        "maps to ToolFailed with the timeout message and no cause",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, string, PdfTools> {
          const fiber = yield* Effect.flip(pageText).pipe(Effect.forkChild)
          yield* TestClock.adjust("50 millis")
          const error: PdfToolsError = yield* Fiber.join(fiber)
          strictEqual(error.reason, "ToolFailed")
          strictEqual(error.message, `pdftotext timed out after 50 ms while ${PAGE_TEXT}.`)
          assertNone(error.cause)
        })
      )
    }
  )

  it.layer(toolsOver(spawnerOf(() => Effect.succeed(pastKitDefaultInsideDriverCeiling))), { timeout: "30 seconds" })(
    "when the output is past the kit's default capture bound",
    (it) => {
      it.effect(
        "still returns the text, because the driver raises the bound",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, PdfToolsError, PdfTools> {
          const text = yield* pageText
          strictEqual(text.length, DEFAULT_MAX_OUTPUT_BYTES + 1)
        })
      )
    }
  )

  it.layer(toolsOver(spawnerOf(() => Effect.succeed(oversizedHandle))), { timeout: "30 seconds" })(
    "when the output exceeds the capture bound",
    (it) => {
      it.effect(
        "maps to ToolFailed",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, string, PdfTools> {
          const error = yield* Effect.flip(pageText)
          strictEqual(error.reason, "ToolFailed")
          strictEqual(error.message, `pdftotext produced more output than the capture limit while ${PAGE_TEXT}.`)
        })
      )
    }
  )
})
