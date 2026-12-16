/**
 * The Poppler rasterizer over a scripted child-process layer and an in-memory file system: it probes both tools, reads
 * the page count from `pdfinfo`, tells a missing tool, a failed one and a timeout apart, renders one page with its
 * digest, and fails when `pdftoppm` writes no image.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertInclude, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as P from "effect/Predicate"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"

import type { SpawnScript } from "@beep/commands/ScriptedSpawner"
import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
import type { PageImage } from "@beep/file-processing/PageOcr/PageOcrSchema"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import type { PopplerRasterizerShape } from "@beep/poppler/Poppler"
import { makePopplerRasterizer } from "@beep/poppler/Poppler"
import { PopplerError } from "@beep/poppler/PopplerError"
import { PopplerConfig, PopplerPage } from "@beep/poppler/PopplerModels"

const pdfPath = "/work/synthetic.pdf"

/** What a scripted `pdfinfo` prints around the given `Pages:` line. */
const pdfinfoOutput = (pagesLine: string): string =>
  `Title:          Synthetic\n${pagesLine}\nPage size:      612 x 792 pts\n`

/** The in-memory file system and POSIX paths every rasterizer here runs over. */
const memoryFiles = Layer.merge(MemoryFileSystem.layer, Path.layer)

/** The rasterizer built over a scripted spawner and the in-memory files. */
const rasterizerOver = Effect.fnUntraced(function* (setup: {
  readonly script: SpawnScript
  readonly config: PopplerConfig
}): Effect.fn.Return<PopplerRasterizerShape, never, Scope.Scope> {
  const services = yield* Layer.build(ScriptedSpawner.make(setup.script).layer.pipe(Layer.merge(memoryFiles)))
  return yield* makePopplerRasterizer(setup.config).pipe(Effect.provideContext(services))
})

/** A scripted `pdfinfo` that prints the given `Pages:` line, and a silent `pdftoppm`. */
const pagesScript =
  (pagesLine: string): SpawnScript =>
  (spawn) =>
    spawn.command === "pdfinfo" ? { stdout: pdfinfoOutput(pagesLine) } : {}

/** A spawner that writes the page image where `pdftoppm` would, then answers as the scripted spawner below it. */
const pageWriting = Effect.fnUntraced(function* (
  pageText: string
): Effect.fn.Return<
  ChildProcessSpawner.ChildProcessSpawner["Service"],
  never,
  ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem
> {
  const scripted = yield* ChildProcessSpawner.ChildProcessSpawner
  const fs = yield* FileSystem.FileSystem
  return ChildProcessSpawner.make((command) =>
    (ChildProcess.isStandardCommand(command) ? A.last(command.args) : O.none()).pipe(
      O.filter(P.isString),
      O.match({
        onNone: () => Effect.void,
        onSome: (prefix) => fs.writeFileString(`${prefix}.png`, pageText).pipe(Effect.orDie)
      }),
      Effect.andThen(scripted.spawn(command))
    )
  )
})

describe("makePopplerRasterizer", () => {
  it.effect(
    "applies the documented configuration defaults",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const config = PopplerConfig.make({})
      const decoded = yield* PopplerConfig.decodeEffect({})

      deepStrictEqual(config, decoded)
      strictEqual(config.dpi, 300)
      strictEqual(config.pdfinfoPath, "pdfinfo")
      strictEqual(config.pdftoppmPath, "pdftoppm")
      strictEqual(config.timeoutMillis, 60_000)
    })
  )

  it.effect(
    "probes both tools once and fails when either is missing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PopplerError | void, Scope.Scope> {
      const both = yield* rasterizerOver({ script: () => ({}), config: PopplerConfig.make({}) })
      const onlyInfo = yield* rasterizerOver({
        script: (spawn) => (spawn.command === "pdftoppm" ? ScriptedSpawner.notFound("pdftoppm") : {}),
        config: PopplerConfig.make({})
      })

      yield* both.probe
      const missing = yield* onlyInfo.probe.pipe(Effect.flip)

      strictEqual(missing.reason, "EngineUnavailable")
      strictEqual(missing.message, "pdftoppm could not be started.")
    })
  )

  it.effect(
    "reads the page count from pdfinfo",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PopplerError, Scope.Scope> {
      const rasterizer = yield* rasterizerOver({
        script: pagesScript("Pages:          3"),
        config: PopplerConfig.make({})
      })

      const pages = yield* rasterizer.pageCount(pdfPath)
      strictEqual(pages, 3)
    })
  )

  it.effect(
    "rejects pdfinfo output without a usable page count",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, number, Scope.Scope> {
      const reasons = yield* Effect.forEach(
        ["Pages:          0", "Pages:          2.5", "Pages:          many", "Encrypted:      no"],
        Effect.fnUntraced(function* (pagesLine: string): Effect.fn.Return<string, number, Scope.Scope> {
          const rasterizer = yield* rasterizerOver({ script: pagesScript(pagesLine), config: PopplerConfig.make({}) })
          const error = yield* rasterizer.pageCount(pdfPath).pipe(Effect.flip)
          return error.reason
        }),
        { concurrency: 1 }
      )

      deepStrictEqual(reasons, A.replicate("OutputInvalid", 4))
    })
  )

  it.effect(
    "reports a missing binary and a failed process as distinct reasons",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, number, Scope.Scope> {
      const missing = yield* rasterizerOver({
        script: () => ScriptedSpawner.notFound("pdfinfo"),
        config: PopplerConfig.make({})
      })
      const failing = yield* rasterizerOver({ script: () => ({ exit: 1 }), config: PopplerConfig.make({}) })

      const unavailable = yield* missing.pageCount(pdfPath).pipe(Effect.flip)
      const failed = yield* failing.pageCount(pdfPath).pipe(Effect.flip)

      deepStrictEqual(
        unavailable,
        PopplerError.make({ message: "pdfinfo could not be started.", reason: "EngineUnavailable" })
      )
      strictEqual(failed.reason, "ProcessFailed")
      assertInclude(failed.message, "status 1")
    })
  )

  it.effect(
    "fails a call that outlives the timeout",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, number, Scope.Scope> {
      const hanging = yield* rasterizerOver({
        script: () => ({ hang: true }),
        config: PopplerConfig.make({ timeoutMillis: 300 })
      })

      const fiber = yield* hanging.pageCount(pdfPath).pipe(Effect.flip, Effect.forkChild)
      yield* TestClock.adjust("301 millis")
      const timedOut = yield* Fiber.join(fiber)

      strictEqual(timedOut.reason, "TimedOut")
    })
  )

  it.effect(
    "renders one page to a grayscale PNG with its digest",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PopplerError, Scope.Scope> {
      const scripted = ScriptedSpawner.make(() => ({}))
      const spawner = Layer.effect(ChildProcessSpawner.ChildProcessSpawner, pageWriting("synthetic-png-bytes")).pipe(
        Layer.provide(scripted.layer)
      )
      const services = yield* Layer.build(spawner.pipe(Layer.provideMerge(memoryFiles)))
      const rasterizer = yield* makePopplerRasterizer(PopplerConfig.make({ dpi: 150, pdftoppmPath: "pdftoppm" })).pipe(
        Effect.provideContext(services)
      )

      const image = yield* rasterizer.renderPage(PopplerPage.make({ pageNumber: 2, pdfPath }))

      strictEqual(new TextDecoder().decode(image.bytes), "synthetic-png-bytes")
      // The SHA-256 digest of the text synthetic-png-bytes.
      strictEqual(image.digest, "sha256:6b3d646cf8e5146959f655fdaef7e568c7b39e37662c1003bbfd4cb3bf181baa")
      strictEqual(image.dpi, 150)
      strictEqual(image.mediaType, "image/png")
      deepStrictEqual(
        A.map(scripted.spawns, (spawn) => A.take(spawn.args, 9)),
        [["-r", "150", "-gray", "-png", "-singlefile", "-f", "2", "-l", "2"]]
      )
    })
  )

  it.effect(
    "fails when pdftoppm writes no page image",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PageImage, Scope.Scope> {
      const rasterizer = yield* rasterizerOver({ script: () => ({}), config: PopplerConfig.make({}) })

      const error = yield* rasterizer.renderPage(PopplerPage.make({ pageNumber: 1, pdfPath })).pipe(Effect.flip)

      deepStrictEqual(
        error,
        PopplerError.make({ message: "pdftoppm produced no page image.", reason: "OutputInvalid" })
      )
    })
  )
})
