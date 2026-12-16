/**
 * The real `pdfinfo` and `pdftoppm` count the pages of a one-page PDF and render its page to a PNG; every case skips
 * when either tool is not installed.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, it } from "@effect/vitest"
import { deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { TestContext } from "vitest"

import type { PopplerRasterizerShape } from "@beep/poppler/Poppler"
import { makePopplerRasterizer } from "@beep/poppler/Poppler"
import type { PopplerError } from "@beep/poppler/PopplerError"
import { PopplerErrorReason } from "@beep/poppler/PopplerError"
import { PopplerConfig, PopplerPage } from "@beep/poppler/PopplerModels"

const SKIP_MESSAGE = "pdfinfo or pdftoppm was not found."

/** A one-page PDF of one inch square; Poppler rebuilds its cross-reference table, which it leaves out. */
const onePagePdf = A.join(
  [
    "%PDF-1.4",
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 72 72] >> endobj",
    "trailer << /Root 1 0 R >>",
    "%%EOF",
    ""
  ],
  "\n"
)

/** The eight bytes every PNG file begins with. */
const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

type LiveRequirements = ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path | Scope.Scope

type LiveFailure = PopplerError | PlatformError.PlatformError

/** The rasterizer over the real Node platform, none when either tool cannot be started here. */
const installedRasterizer = Effect.fnUntraced(function* (): Effect.fn.Return<
  O.Option<PopplerRasterizerShape>,
  PopplerError,
  ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path
> {
  const rasterizer = yield* makePopplerRasterizer(PopplerConfig.make({ dpi: 72 }))
  return yield* rasterizer.probe.pipe(
    Effect.as(O.some(rasterizer)),
    Effect.catchIf(
      (error) => PopplerErrorReason.is.EngineUnavailable(error.reason),
      () => Effect.succeed(O.none<PopplerRasterizerShape>())
    )
  )
})

/** Runs a live case with the rasterizer when both tools are installed, and skips it otherwise. */
const whenInstalled = Effect.fnUntraced(function* (live: {
  readonly context: TestContext
  readonly body: (rasterizer: PopplerRasterizerShape) => Effect.Effect<void, LiveFailure, LiveRequirements>
}): Effect.fn.Return<void, LiveFailure, LiveRequirements> {
  const rasterizer = yield* installedRasterizer()
  yield* O.match(rasterizer, {
    onNone: () => Effect.sync(() => live.context.skip(SKIP_MESSAGE)),
    onSome: live.body
  })
})

/** Writes the one-page PDF to a scoped temporary folder and gives its path. */
const writePdf = Effect.fnUntraced(function* (): Effect.fn.Return<
  string,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = yield* fs.makeTempDirectoryScoped({ prefix: "poppler-live-" })
  const pdfPath = path.join(directory, "one-page.pdf")
  yield* fs.writeFileString(pdfPath, onePagePdf)
  return pdfPath
})

describe("Poppler (live)", () => {
  it.layer(NodeServices.layer)((it) => {
    it.effect(
      "counts the pages of a one-page PDF",
      Effect.fnUntraced(function* (context: TestContext): Effect.fn.Return<void, LiveFailure, LiveRequirements> {
        yield* whenInstalled({
          context,
          body: Effect.fnUntraced(function* (
            rasterizer: PopplerRasterizerShape
          ): Effect.fn.Return<void, LiveFailure, LiveRequirements> {
            const pdfPath = yield* writePdf()
            const pages = yield* rasterizer.pageCount(pdfPath)
            strictEqual(pages, 1)
          })
        })
      })
    )

    it.effect(
      "renders the page to a PNG",
      Effect.fnUntraced(function* (context: TestContext): Effect.fn.Return<void, LiveFailure, LiveRequirements> {
        yield* whenInstalled({
          context,
          body: Effect.fnUntraced(function* (
            rasterizer: PopplerRasterizerShape
          ): Effect.fn.Return<void, LiveFailure, LiveRequirements> {
            const pdfPath = yield* writePdf()
            const image = yield* rasterizer.renderPage(PopplerPage.make({ pageNumber: 1, pdfPath }))
            deepStrictEqual(A.take(A.fromIterable(image.bytes), 8), pngSignature)
            strictEqual(image.mediaType, "image/png")
          })
        })
      })
    )
  })
})
