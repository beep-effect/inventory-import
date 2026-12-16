/**
 * A real tesseract is probed for its version and language models, and its script detection on a page too small to
 * read answers none instead of failing; every case skips when no tesseract executable is installed.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, it } from "@effect/vitest"
import { assertNone, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as S from "effect/Schema"
import * as Base64 from "effect/encoding/Base64"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { TestContext } from "vitest"

import type { PageOcrError } from "@beep/file-processing/PageOcr/PageOcr"
import { PageImage } from "@beep/file-processing/PageOcr/PageOcrSchema"
import { decodeTestOperationIdentifiers } from "@beep/file-processing/test"
import type { TesseractEngineShape } from "@beep/tesseract/Tesseract"
import { TESSERACT_ENGINE_ID, makeTesseractPageOcrEngine } from "@beep/tesseract/Tesseract"
import { TesseractConfig } from "@beep/tesseract/TesseractModels"

const SKIP_MESSAGE = "The tesseract executable was not found."

/** The sentence the engine fails construction with when no tesseract runs here. */
const notAvailable = "Tesseract is not available on this host."

const RED_8X8_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAACXBIWXMAAAABAAAAAQBPJcTWAAAAEklEQVR4nGP8y4AdsOAQH6QSANErARssm0F5AAAAAElFTkSuQmCC"

/** The platform services a live engine runs over. */
type LiveServices = ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path

/** The engine over the real Node platform, none when tesseract cannot be started here; any other failure fails. */
const installedEngine = Effect.fnUntraced(function* (): Effect.fn.Return<
  O.Option<TesseractEngineShape>,
  PageOcrError,
  LiveServices
> {
  return yield* makeTesseractPageOcrEngine(TesseractConfig.make({})).pipe(
    Effect.asSome,
    Effect.catchIf(
      (error) => error.message === notAvailable,
      () => Effect.succeed(O.none<TesseractEngineShape>())
    )
  )
})

/** Runs a live case with the engine when tesseract is installed, and skips it otherwise. */
const whenInstalled = Effect.fnUntraced(function* (live: {
  readonly context: TestContext
  readonly body: (engine: TesseractEngineShape) => Effect.Effect<void, PageOcrError | S.SchemaError>
}): Effect.fn.Return<void, PageOcrError | S.SchemaError, LiveServices> {
  const engine = yield* installedEngine()
  yield* O.match(engine, {
    onNone: () => Effect.sync(() => live.context.skip(SKIP_MESSAGE)),
    onSome: live.body
  })
})

describe("Tesseract (live)", () => {
  it.layer(NodeServices.layer)((it) => {
    it.effect(
      "reports its identity and at least one installed language model",
      Effect.fnUntraced(function* (
        context: TestContext
      ): Effect.fn.Return<void, PageOcrError | S.SchemaError, LiveServices> {
        yield* whenInstalled({
          context,
          body: (engine) =>
            Effect.sync(() => {
              strictEqual(engine.identity.engineId, TESSERACT_ENGINE_ID)
              strictEqual(engine.identity.family, "Tesseract")
              assertTrue(A.isReadonlyArrayNonEmpty(engine.installedLanguages))
            })
        })
      })
    )

    it.effect(
      "answers none for the script of a page too small to read",
      Effect.fnUntraced(function* (
        context: TestContext
      ): Effect.fn.Return<void, PageOcrError | S.SchemaError, LiveServices> {
        yield* whenInstalled({
          context,
          body: Effect.fnUntraced(function* (engine: TesseractEngineShape): Effect.fn.Return<void, S.SchemaError> {
            const { digest } = yield* decodeTestOperationIdentifiers()
            const bytes = yield* Base64.decode(RED_8X8_PNG_BASE64).pipe(Effect.fromResult, Effect.orDie)
            const script = yield* engine.detectScript(
              PageImage.make({ bytes, digest, dpi: 72, mediaType: "image/png" })
            )
            assertNone(script)
          })
        })
      })
    )
  })
})
