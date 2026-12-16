/**
 * Tesseract as a page OCR engine behind the `@beep/file-processing` contract: the engine probes the installed binary
 * once, then reads each page through a scoped temporary image file, so a failure on one page never ends the engine.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { CommandFailureKind, Run } from "@beep/commands/Run"
import type { PageOcrErrorReason } from "@beep/file-processing/PageOcr/PageOcr"
import { PageOcrError } from "@beep/file-processing/PageOcr/PageOcr"
import type { PageImage, PageOcrRequest } from "@beep/file-processing/PageOcr/PageOcrSchema"
import {
  PageImageMediaType,
  PageOcrEngineIdentity,
  PageOcrResult,
  PageOcrTiming,
  PageOcrWarning
} from "@beep/file-processing/PageOcr/PageOcrSchema"
import type { PageOcrEngineShape } from "@beep/file-processing/PageOcr/PageOcrService"
import { getSomesStruct } from "@beep/utils/Option"

import type { TesseractConfig, TesseractScript } from "./TesseractModels.schema.ts"
import { parseTesseractLanguages, parseTesseractScript, parseTesseractTsv } from "./TesseractOutput.rules.ts"

const forceKillAfterMillis = 5_000
const lowConfidenceLine = 0.7
const unknownVersion = "unknown"

/**
 * Stable engine id recorded with every page this driver reads.
 *
 * **Example** (Read the engine id)
 *
 * ```ts
 * import { TESSERACT_ENGINE_ID } from "@beep/tesseract/Tesseract"
 *
 * TESSERACT_ENGINE_ID // => "tesseract"
 * ```
 *
 * @category constants
 */
export const TESSERACT_ENGINE_ID = "tesseract"

/**
 * Page OCR engine plus the Tesseract-specific facts a caller routes on: installed language models and script detection.
 *
 * **Details**
 *
 * `detectScript` answers none when the `osd` model is missing, the page has too little text to decide, or detection
 * fails; it never fails the caller.
 *
 * **Example** (Check for a language model)
 *
 * ```ts
 * import * as A from "effect/Array"
 *
 * import type { TesseractEngineShape } from "@beep/tesseract/Tesseract"
 *
 * const hasEnglish = (engine: TesseractEngineShape): boolean => A.contains(engine.installedLanguages, "eng")
 * typeof hasEnglish // => "function"
 * ```
 *
 * @category services
 */
export interface TesseractEngineShape extends PageOcrEngineShape {
  readonly detectScript: (image: PageImage) => Effect.Effect<O.Option<TesseractScript>>
  readonly installedLanguages: ReadonlyArray<string>
}

/** The file ending Tesseract reads a staged page image by. */
const imageExtension: (mediaType: PageImageMediaType) => string = PageImageMediaType.match({
  "image/png": () => "png",
  "image/jpeg": () => "jpg",
  "image/tiff": () => "tif"
})

/** A page OCR failure of this engine, with its reason and the sentence a caller shows. */
const failure = (cause: { readonly message: string; readonly reason: PageOcrErrorReason }): PageOcrError =>
  PageOcrError.make({ engineId: TESSERACT_ENGINE_ID, message: cause.message, reason: cause.reason })

/** The first line of `tesseract --version`, its words single-spaced, or `unknown` when it printed nothing. */
const versionOf = (output: string): string =>
  A.match(A.filter(Str.split(A.headNonEmpty(Str.split(output, "\n")), /\s+/), Str.isNonEmpty), {
    onEmpty: () => unknownVersion,
    onNonEmpty: A.join(" ")
  })

/**
 * Create the Tesseract page OCR engine by probing the installed binary.
 *
 * **Details**
 *
 * Construction runs `tesseract --version` and `tesseract --list-langs` once and fails with `EngineUnavailable` when
 * the binary cannot run, so a caller learns at start-up, not per page. `recognizePage` writes the page image to a
 * scoped temporary file, runs `tesseract <image> - -l <languages> tsv` under the per-page timeout, and returns the text
 * with the mean word confidence; a crash is `RecognitionFailed` for that page only. `detectScript` runs orientation and
 * script detection and yields none when the `osd` model is missing or the page has too little text to decide.
 *
 * **Example** (Describe the engine's construction)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { makeTesseractPageOcrEngine } from "@beep/tesseract/Tesseract"
 * import { TesseractConfig } from "@beep/tesseract/TesseractModels"
 *
 * Effect.isEffect(makeTesseractPageOcrEngine(TesseractConfig.make({}))) // => true
 * ```
 *
 * @category constructors
 */
export const makeTesseractPageOcrEngine = Effect.fn("Tesseract.makePageOcrEngine")(function* (
  config: TesseractConfig
): Effect.fn.Return<
  TesseractEngineShape,
  PageOcrError,
  ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const services = yield* Effect.context<ChildProcessSpawner.ChildProcessSpawner>()

  const run = Effect.fn("Tesseract.run")(function* (
    args: ReadonlyArray<string>
  ): Effect.fn.Return<string, PageOcrError> {
    const output = yield* Run.collect(
      ChildProcess.make(config.tesseractPath, args, {
        forceKillAfter: `${forceKillAfterMillis} millis`,
        stdin: "ignore"
      }),
      { timeout: `${config.pageTimeoutMillis} millis` }
    ).pipe(
      Effect.provideContext(services),
      Effect.catchTags({
        CommandFailedError: (error) =>
          Effect.fail(
            CommandFailureKind.is.Timeout(error.kind)
              ? failure({
                  message: `Tesseract exceeded ${config.pageTimeoutMillis} ms on one page.`,
                  reason: "RecognitionTimedOut"
                })
              : failure({ message: "Tesseract could not be started.", reason: "EngineUnavailable" })
          ),
        CommandOutputError: () =>
          Effect.fail(failure({ message: "Tesseract printed more than it may.", reason: "RecognitionFailed" }))
      })
    )
    return output.exitCode === 0
      ? output.stdout
      : yield* failure({
          message: `Tesseract exited with status ${output.exitCode}.`,
          reason: "RecognitionFailed"
        })
  })

  const stageImage = Effect.fn("Tesseract.stageImage")(
    function* (image: PageImage): Effect.fn.Return<string, PlatformError.PlatformError, Scope.Scope> {
      const directory = yield* fs.makeTempDirectoryScoped({ prefix: "beep-tesseract-" })
      const imagePath = path.join(directory, `page.${imageExtension(image.mediaType)}`)
      yield* fs.writeFile(imagePath, image.bytes)
      return imagePath
    },
    Effect.mapError(() =>
      failure({ message: "The page image could not be staged for Tesseract.", reason: "RecognitionFailed" })
    )
  )

  const versionOutput = yield* run(["--version"]).pipe(
    Effect.mapError(() => failure({ message: "Tesseract is not available on this host.", reason: "EngineUnavailable" }))
  )
  const languagesOutput = yield* run(["--list-langs"]).pipe(
    Effect.mapError(() =>
      failure({ message: "Tesseract could not list its language models.", reason: "EngineUnavailable" })
    )
  )
  const installedLanguages = parseTesseractLanguages(languagesOutput)
  const identity = PageOcrEngineIdentity.make({
    engineId: TESSERACT_ENGINE_ID,
    family: "Tesseract",
    version: versionOf(versionOutput)
  })

  const detectScript: TesseractEngineShape["detectScript"] = Effect.fn("Tesseract.detectScript")(function* (
    image: PageImage
  ): Effect.fn.Return<O.Option<TesseractScript>> {
    return yield* Effect.scoped(
      stageImage(image).pipe(
        Effect.flatMap((imagePath) => run([imagePath, "-", "--psm", "0", "-l", "osd"])),
        Effect.map(parseTesseractScript)
      )
    ).pipe(Effect.orElseSucceed(O.none<TesseractScript>))
  })

  const recognizePage: TesseractEngineShape["recognizePage"] = Effect.fn("Tesseract.recognizePage")(function* (
    request: PageOcrRequest
  ): Effect.fn.Return<PageOcrResult, PageOcrError> {
    const started = yield* Clock.currentTimeMillis
    const languages = A.match(request.languages, {
      onEmpty: () => "eng",
      onNonEmpty: A.join("+")
    })
    const tsv = yield* Effect.scoped(
      stageImage(request.image).pipe(Effect.flatMap((imagePath) => run([imagePath, "-", "-l", languages, "tsv"])))
    )
    const reading = parseTesseractTsv(tsv)
    const overLimit = O.fromUndefinedOr(request.maxOutputChars).pipe(
      O.exists((limit) => Str.length(reading.text) > limit)
    )
    if (overLimit) {
      return yield* PageOcrError.make({
        engineId: TESSERACT_ENGINE_ID,
        message: "The page text exceeds the requested output limit.",
        operationId: request.operationId,
        pageNumber: request.pageNumber,
        reason: "OutputLimitExceeded",
        sourceArtifactId: request.sourceArtifactId
      })
    }
    const finished = yield* Clock.currentTimeMillis
    return PageOcrResult.make({
      engine: identity,
      imageDigest: request.image.digest,
      operationId: request.operationId,
      pageNumber: request.pageNumber,
      sourceArtifactId: request.sourceArtifactId,
      sourceDigest: request.sourceDigest,
      text: reading.text,
      textFormat: "PlainText",
      timing: PageOcrTiming.make({ recognizeMillis: finished - started }),
      warnings: A.getSomes([
        reading.wordCount === 0 ? O.some(PageOcrWarning.Enum.EmptyOutput) : O.none(),
        reading.meanConfidence.pipe(O.exists((value) => value < lowConfidenceLine))
          ? O.some(PageOcrWarning.Enum.LowConfidence)
          : O.none()
      ]),
      ...getSomesStruct({ confidence: reading.meanConfidence })
    })
  })

  return { detectScript, identity, installedLanguages, recognizePage }
})
