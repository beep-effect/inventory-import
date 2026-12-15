/**
 * The ExifTool service over a scripted child-process layer and an in-memory file system: it reports the version,
 * reads tags with `-config` first, writes through a staged copy, embeds provenance, refuses what exiftool cannot write
 * before spawning, and turns a failed exit into an `ExiftoolError`.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertInclude, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import type * as CommandLine from "effect/process/CommandLine"

import type { SpawnRecord, SpawnScript } from "@beep/commands/ScriptedSpawner"
import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
import { Exiftool } from "@beep/exiftool/Exiftool"
import { ExiftoolError } from "@beep/exiftool/ExiftoolError"
import type { WriteTagsResult } from "@beep/exiftool/ExiftoolModels"
import {
  BeepQaProvenance,
  ReadTagsRequest,
  TagAssignment,
  WriteTagsRequest,
  WriteXmpPacketRequest
} from "@beep/exiftool/ExiftoolModels"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

import { MemoryFiles } from "./support/memoryFiles.ts"

/** One `-j -G1` record as exiftool prints it for a small PNG carrying two beep QA tags. */
const exiftoolJson =
  '[{"SourceFile":"frame.png","System:FileName":"frame.png","System:FileSize":"2.9 kB","File:FileType":"PNG","File:MIMEType":"image/png","PNG:ImageWidth":8,"PNG:ImageHeight":8,"XMP-beepQA:SessionId":"sess-1","XMP-beepQA:CapturedAtEpochMs":1753900000000}]'

/** What the scripted exiftool answers: its version, its JSON, or the line a write prints, each with the exit code. */
const scriptFor =
  (exit: number): SpawnScript =>
  (spawn) => {
    if (A.contains(spawn.args, "-ver")) return { exit, stdout: "13.55\n" }
    if (A.contains(spawn.args, "-j")) return { exit, stdout: exiftoolJson }
    return { exit, stdout: "    1 image files created\n", stderr: "exiftool stderr" }
  }

/** An argument as the child receives it. */
const wordText = (word: CommandLine.Word): string => (Redacted.isRedacted(word) ? Redacted.value(word) : word)

/** The `-o` output path of a write command: the argument before the source path. */
const stagedOutputOf = (command: ChildProcess.Command): O.Option<string> =>
  ChildProcess.isStandardCommand(command) && A.contains(command.args, "-o")
    ? pipe(A.get(command.args, A.length(command.args) - 2), O.map(wordText))
    : O.none()

/** A spawner that writes the staged output a real exiftool would write, then answers through the scripted one. */
const makeStagingSpawner = Effect.fnUntraced(function* (): Effect.fn.Return<
  ChildProcessSpawner.ChildProcessSpawner["Service"],
  never,
  ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem
> {
  const fs = yield* FileSystem.FileSystem
  const scripted = yield* ChildProcessSpawner.ChildProcessSpawner
  return ChildProcessSpawner.make((command) =>
    stagedOutputOf(command).pipe(
      O.match({
        onNone: () => Effect.void,
        onSome: (outputPath) => fs.writeFileString(outputPath, "staged bytes")
      }),
      Effect.andThen(scripted.spawn(command))
    )
  )
})

/**
 * The service over a scripted exiftool that exits with the given code, and the scripted spawner, whose `spawns` is
 * read when a test asserts: it lists the spawns made so far, not those made before the fixture was built.
 */
const fixtureOf = (
  exit: number
): {
  readonly layer: Layer.Layer<Exiftool | FileSystem.FileSystem | MemoryFileSystem.Volume | Path.Path>
  readonly scripted: ScriptedSpawner
} => {
  const scripted = ScriptedSpawner.make(scriptFor(exit))
  const spawner = Layer.effect(ChildProcessSpawner.ChildProcessSpawner, makeStagingSpawner()).pipe(
    Layer.provide(scripted.layer)
  )
  const layer = Exiftool.makeLayer().pipe(Layer.provide(spawner), Layer.provideMerge(MemoryFiles))
  return { layer, scripted }
}

/** The arguments of the spawn at an index, none when there was no such spawn. */
const argsAt = (at: { readonly spawns: ReadonlyArray<SpawnRecord>; readonly index: number }): ReadonlyArray<string> =>
  A.match(A.take(A.drop(at.spawns, at.index), 1), {
    onEmpty: (): ReadonlyArray<string> => [],
    onNonEmpty: (spawns) => A.headNonEmpty(spawns).args
  })

/** A file of the given name and bytes in a fresh scoped directory, with the directory. */
const seedFile = Effect.fnUntraced(function* (seed: {
  readonly name: string
  readonly bytes: string
}): Effect.fn.Return<
  { readonly filePath: string; readonly tmpDir: string },
  never,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const tmpDir = yield* Effect.orDie(fs.makeTempDirectoryScoped())
  const filePath = path.join(tmpDir, seed.name)
  yield* Effect.orDie(fs.writeFileString(filePath, seed.bytes))
  return { filePath, tmpDir }
})

const sessionAssignment = TagAssignment.make({ tagName: "XMP-beepQA:sessionId", value: "sess-1" })

describe("@beep/exiftool service", () => {
  const versionFixture = fixtureOf(0)
  it.layer(versionFixture.layer, { timeout: "30 seconds" })("reports the version", (it) => {
    it.effect(
      "reports the exiftool version through the scripted child-process layer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ExiftoolError, Exiftool> {
        const exiftool = yield* Exiftool
        const version = yield* exiftool.version
        strictEqual(version, "13.55")
        assertSome(
          O.map(A.head(versionFixture.scripted.spawns), (spawn) => spawn.command),
          "exiftool"
        )
        deepStrictEqual(argsAt({ spawns: versionFixture.scripted.spawns, index: 0 }), ["-ver"])
      })
    )
  })

  const readFixture = fixtureOf(0)
  it.layer(readFixture.layer, { timeout: "30 seconds" })("reads tags", (it) => {
    it.effect(
      "reads tags into cleaned metadata with the -config file first",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ExiftoolError,
        Exiftool | FileSystem.FileSystem | Path.Path | Scope.Scope
      > {
        const { filePath } = yield* seedFile({ name: "frame.png", bytes: "png bytes" })
        const exiftool = yield* Exiftool
        const result = yield* exiftool.readTags(ReadTagsRequest.make({ filePath }))

        assertSome(result.metadata.fileType, "PNG")
        assertSome(result.metadata.fileName, "frame.png")
        assertSome(result.metadata.imageWidth, 8)
        assertSome(result.metadata.imageHeight, 8)
        strictEqual(result.metadata.raw["XMP-beepQA:SessionId"], "sess-1")

        const args = argsAt({ spawns: readFixture.scripted.spawns, index: 0 })
        assertSome(A.head(args), "-config")
        assertTrue(A.contains(args, "-j"))
        assertTrue(A.contains(args, "-G1"))
        assertFalse(A.contains(args, "-n"))
        assertSome(A.last(args), filePath)

        const numericResult = yield* exiftool.readTags(ReadTagsRequest.make({ filePath, numeric: true }))
        strictEqual(numericResult.filePath, filePath)
        assertTrue(A.contains(argsAt({ spawns: readFixture.scripted.spawns, index: 1 }), "-n"))
      })
    )
  })

  const writeFixture = fixtureOf(0)
  it.layer(writeFixture.layer, { timeout: "30 seconds" })("writes tags", (it) => {
    it.effect(
      "writes tags temp-then-commit without leaving staging behind",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ExiftoolError | PlatformError.PlatformError,
        Exiftool | FileSystem.FileSystem | Path.Path | Scope.Scope
      > {
        const fs = yield* FileSystem.FileSystem
        const { filePath, tmpDir } = yield* seedFile({ name: "frame.png", bytes: "original bytes" })
        const exiftool = yield* Exiftool
        const result = yield* exiftool.writeTags(WriteTagsRequest.make({ assignments: [sessionAssignment], filePath }))

        strictEqual(result.tagsWritten, 1)
        const written = yield* fs.readFileString(filePath)
        strictEqual(written, "staged bytes")
        const left = yield* fs.readDirectory(tmpDir)
        deepStrictEqual(left, ["frame.png"])

        const args = argsAt({ spawns: writeFixture.scripted.spawns, index: 0 })
        assertSome(A.head(args), "-config")
        assertTrue(A.contains(args, "-XMP-beepQA:sessionId=sess-1"))
        assertTrue(A.contains(args, "-o"))
        assertSome(A.last(args), filePath)
      })
    )
  })

  const packetFixture = fixtureOf(0)
  it.layer(packetFixture.layer, { timeout: "30 seconds" })("embeds provenance", (it) => {
    it.effect(
      "embeds provenance packets through the write-tags path",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ExiftoolError | PlatformError.PlatformError,
        Exiftool | FileSystem.FileSystem | Path.Path | Scope.Scope
      > {
        const fs = yield* FileSystem.FileSystem
        const { filePath } = yield* seedFile({ name: "frame.gif", bytes: "gif bytes" })
        const exiftool = yield* Exiftool
        const result = yield* exiftool.writeXmpPacket(
          WriteXmpPacketRequest.make({
            filePath,
            provenance: BeepQaProvenance.make({
              actionId: "act-9",
              capturedAtEpochMs: 1753900000000,
              scenarioName: "sash-drag",
              sessionId: "sess-1"
            })
          })
        )

        strictEqual(result.tagsWritten, 4)
        const written = yield* fs.readFileString(filePath)
        strictEqual(written, "staged bytes")

        const args = argsAt({ spawns: packetFixture.scripted.spawns, index: 0 })
        assertTrue(A.contains(args, "-XMP-beepQA:sessionId=sess-1"))
        assertTrue(A.contains(args, "-XMP-beepQA:capturedAtEpochMs=1753900000000"))
      })
    )
  })

  const refusalFixture = fixtureOf(0)
  it.layer(refusalFixture.layer, { timeout: "30 seconds" })("refuses what exiftool cannot write", (it) => {
    it.effect(
      "refuses unwritable extensions before spawning and points at FFmpeg",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ExiftoolError | PlatformError.PlatformError | WriteTagsResult,
        Exiftool | FileSystem.FileSystem | Path.Path | Scope.Scope
      > {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const { filePath, tmpDir } = yield* seedFile({ name: "capture.webm", bytes: "webm bytes" })
        const exiftool = yield* Exiftool
        const error = yield* Effect.flip(
          exiftool.writeTags(WriteTagsRequest.make({ assignments: [sessionAssignment], filePath }))
        )

        assertTrue(ExiftoolError.is(error))
        strictEqual(error.operation, "writeTags")
        assertInclude(error.message, "FFmpeg.writeContainerMetadata")
        const untouched = yield* fs.readFileString(filePath)
        strictEqual(untouched, "webm bytes")
        strictEqual(A.length(refusalFixture.scripted.spawns), 0)

        const emptyError = yield* Effect.flip(
          exiftool.writeTags(WriteTagsRequest.make({ assignments: [], filePath: path.join(tmpDir, "frame.png") }))
        )
        assertInclude(emptyError.message, "at least one tag assignment")
        strictEqual(A.length(refusalFixture.scripted.spawns), 0)
      })
    )
  })

  const failedFixture = fixtureOf(7)
  it.layer(failedFixture.layer, { timeout: "30 seconds" })("turns a failed exit into an error", (it) => {
    it.effect(
      "normalizes failed exiftool exits into ExiftoolError",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ExiftoolError | PlatformError.PlatformError | WriteTagsResult,
        Exiftool | FileSystem.FileSystem | Path.Path | Scope.Scope
      > {
        const fs = yield* FileSystem.FileSystem
        const { filePath, tmpDir } = yield* seedFile({ name: "frame.png", bytes: "original bytes" })
        const exiftool = yield* Exiftool
        const error = yield* Effect.flip(
          exiftool.writeTags(WriteTagsRequest.make({ assignments: [sessionAssignment], filePath }))
        )

        assertTrue(ExiftoolError.is(error))
        assertInclude(error.message, "could not write tags")
        assertSome(error.exitCode, 7)
        const untouched = yield* fs.readFileString(filePath)
        strictEqual(untouched, "original bytes")
        const left = yield* fs.readDirectory(tmpDir)
        deepStrictEqual(left, ["frame.png"])
      })
    )
  })
})
